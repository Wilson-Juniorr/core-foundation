import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { DEFAULT_TIMEZONE, makeWindow, mergeWindows } from "@/lib/followup/time";
import { writeAudit } from "@/lib/audit/log.server";
import { patchControl } from "./control.server";
import { loadPostQuoteActivationPlan } from "./post-quote-activation.server";
import {
  LEGACY_ADOPTION_MIN_STARTED,
  adoptionErrorMessage,
  adoptionTransportBlocked,
  countDeliveredContacts,
  planAdoptionSchedule,
  type AdoptionAction,
} from "./post-quote-adoption";
import { POST_QUOTE_MAX_CONTACTS } from "./post-quote-cadence";
import { vagueWindowStillHolds } from "./rules";

type RunStatus = Database["public"]["Enums"]["followup_run_status"];
export type LegacySmartRun = {
  id: string;
  flow_id: string;
  conversation_id: string;
  opportunity_id: string | null;
  status: RunStatus;
  smart_state: string | null;
  policy_key: string | null;
  started_at: string;
  contacts_done: number;
  last_contact_accepted_at: string | null;
  next_contact_reason: string | null;
  next_contact_responsible: string | null;
  post_quote_context_note: string | null;
  updated_at: string;
  followup_flows: { kind: string };
};

export const POST_QUOTE_ADOPTION_DISABLED =
  "A adoção de acompanhamentos antigos está temporariamente indisponível: precisa de uma transação coordenada com o envio. Nada foi alterado.";

/** Fail closed until adoption and dispatch share a transactional locking protocol. */
export function assertLegacyAdoptionAvailable(): never {
  throw new Error(POST_QUOTE_ADOPTION_DISABLED);
}

/** No reads, draft invalidation, run CAS or audit writes may precede this guard. */
export async function adoptLegacyPostQuoteRun(
  _db: SupabaseClient<Database>,
  _input: {
    userId: string;
    contactId: string;
    opportunityId: string;
    run: LegacySmartRun;
    contextNote: string | null;
  },
): Promise<{ runId: string; nextAt: Date }> {
  assertLegacyAdoptionAvailable();
}

/* ----------------- troca conferida, um cliente por vez (transacional) ----------------- */

type Db = SupabaseClient<Database>;

export type LegacyAdoptionCandidate = {
  runId: string;
  contactId: string;
  contactName: string;
  conversationId: string;
  startedAt: string;
  updatedAt: string;
  status: string;
  contactsDone: number;
  lastContactAt: string | null;
  currentNextAt: string | null;
  currentReason: string | null;
  nextAt: string | null;
  nextReason: string | null;
  responsible: "human" | "system" | null;
  discardedDrafts: number;
  /** Espera vaga antiga que deixa de valer, com a frase que a originou. */
  droppedWait: { excerpt: string; until: string | null } | null;
  opportunities: { id: string; title: string }[];
  opportunityId: string | null;
  blocker: string | null;
};

const PENDING_DRAFT = ["scheduled", "needs_approval", "blocked", "stale"];

/** Esperas vagas pendentes cuja mensagem de origem não era um pedido de retorno. */
export async function staleVagueCommitments(
  db: Db,
  conversationIds: string[],
): Promise<
  { id: string; conversation_id: string; due_window_end: string | null; excerpt: string }[]
> {
  if (conversationIds.length === 0) return [];
  const { data: rows, error } = await db
    .from("commitments")
    .select("id, conversation_id, due_window_end, source_message_id")
    .in("conversation_id", conversationIds)
    .eq("status", "pending")
    .eq("commitment_type", "vague_window");
  if (error) throw new Error(error.message);
  const withSource = (rows ?? []).filter((row) => row.source_message_id && row.conversation_id);
  if (withSource.length === 0) return [];
  const { data: messages, error: messageError } = await db
    .from("messages")
    .select("id, text_content")
    .in(
      "id",
      withSource.map((row) => row.source_message_id as string),
    );
  if (messageError) throw new Error(messageError.message);
  const text = new Map((messages ?? []).map((message) => [message.id, message.text_content]));
  return withSource.flatMap((row) => {
    const source = text.get(row.source_message_id as string) ?? null;
    if (!source || vagueWindowStillHolds(source)) return [];
    return [
      {
        id: row.id,
        conversation_id: row.conversation_id as string,
        due_window_end: row.due_window_end,
        excerpt: source.slice(0, 160),
      },
    ];
  });
}

/**
 * Rotina limitada e idempotente: encerra esperas vagas que não eram pedido de
 * retorno e devolve à análise os ciclos ativos que estavam presos nelas. Não
 * envia, não aprova e não toca ciclos pausados.
 */
export async function releaseStaleVagueWaits(
  db: Db,
  limit = 10,
): Promise<{ released: number; rescheduled: number }> {
  const { data: runs, error } = await db
    .from("followup_runs")
    .select("id, user_id, conversation_id, next_evaluation_at")
    .eq("status", "active")
    .not("smart_state", "is", null)
    .gt("next_evaluation_at", new Date().toISOString())
    .order("next_evaluation_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  const live = runs ?? [];
  const stale = (
    await staleVagueCommitments(
      db,
      live.map((run) => run.conversation_id),
    )
  ).slice(0, limit);
  let released = 0;
  let rescheduled = 0;
  for (const item of stale) {
    const { data: closed } = await db
      .from("commitments")
      .update({ status: "cancelled" })
      .eq("id", item.id)
      .eq("status", "pending")
      .select("id, user_id")
      .maybeSingle();
    if (!closed) continue;
    released += 1;
    await writeAudit(db, closed.user_id, {
      action: "smart_vague_wait_released",
      summary: "Espera vaga encerrada: a mensagem não pedia retorno.",
      entityType: "commitment",
      entityId: item.id,
      actor: "system",
      metadata: { conversation_id: item.conversation_id, until: item.due_window_end },
    });
    // Só reagenda o ciclo cuja data veio exatamente desta espera.
    if (!item.due_window_end) continue;
    const { data: moved } = await db
      .from("followup_runs")
      .update({ next_evaluation_at: new Date().toISOString() })
      .eq("conversation_id", item.conversation_id)
      .eq("status", "active")
      .eq("next_evaluation_at", item.due_window_end)
      .select("id");
    rescheduled += (moved ?? []).length;
  }
  return { released, rescheduled };
}

type CandidateRun = {
  id: string;
  user_id: string;
  flow_id: string;
  contact_id: string;
  conversation_id: string;
  opportunity_id: string | null;
  status: string;
  smart_state: string | null;
  stop_reason: string | null;
  started_at: string;
  updated_at: string;
  next_evaluation_at: string | null;
  next_contact_reason: string | null;
};

async function loadCandidateRuns(
  db: Db,
  userId: string,
  minStarted: Date,
  runId?: string,
): Promise<CandidateRun[]> {
  let query = db
    .from("followup_runs")
    .select(
      "id, user_id, flow_id, contact_id, conversation_id, opportunity_id, status, smart_state, stop_reason, started_at, updated_at, next_evaluation_at, next_contact_reason",
    )
    .eq("user_id", userId)
    .is("policy_key", null)
    .in("status", ["active", "paused"])
    .gte("started_at", minStarted.toISOString())
    .order("started_at", { ascending: true })
    .limit(30);
  if (runId) query = query.eq("id", runId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length === 0) return [];
  // Só ciclos de fluxo inteligente; os de etapas fixas têm regras próprias.
  const { data: flows, error: flowError } = await db
    .from("followup_flows")
    .select("id, kind")
    .in("id", [...new Set(rows.map((run) => run.flow_id))]);
  if (flowError) throw new Error(flowError.message);
  const smart = new Set((flows ?? []).filter((flow) => flow.kind === "smart").map((f) => f.id));
  return rows.filter(
    (run) =>
      smart.has(run.flow_id) &&
      (run.status === "active" ||
        (run.smart_state === "needs_human" && run.stop_reason !== "post_quote_manual_pause")),
  );
}

async function buildCandidates(
  db: Db,
  userId: string,
  runs: CandidateRun[],
  now: Date,
): Promise<LegacyAdoptionCandidate[]> {
  if (runs.length === 0) return [];
  const runIds = runs.map((run) => run.id);
  const contactIds = [...new Set(runs.map((run) => run.contact_id))];
  const conversationIds = runs.map((run) => run.conversation_id);
  const [contacts, actions, opportunities, preferences, settings, flows, stale] = await Promise.all(
    [
      db.from("contacts").select("id, name, is_archived").in("id", contactIds),
      db
        .from("scheduled_actions")
        .select("flow_run_id, status, send_state, send_started_at, executed_at")
        .in("flow_run_id", runIds),
      db
        .from("opportunities")
        .select("id, title, contact_id")
        .eq("user_id", userId)
        .eq("status", "open")
        .in("contact_id", contactIds),
      db
        .from("contact_preferences")
        .select("contact_id, do_not_contact, automation_allowed")
        .in("contact_id", contactIds),
      db
        .from("user_settings")
        .select("timezone, send_window_start, send_window_end")
        .eq("user_id", userId)
        .maybeSingle(),
      db
        .from("followup_flows")
        .select("id, window_start, window_end")
        .in("id", [...new Set(runs.map((run) => run.flow_id))]),
      staleVagueCommitments(db, conversationIds),
    ],
  );
  for (const result of [contacts, actions, opportunities, preferences, settings, flows])
    if (result.error) throw new Error(result.error.message);
  const timezone = settings.data?.timezone ?? DEFAULT_TIMEZONE;

  return Promise.all(
    runs.map(async (run): Promise<LegacyAdoptionCandidate> => {
      const contact = (contacts.data ?? []).find((row) => row.id === run.contact_id);
      const runActions: AdoptionAction[] = (actions.data ?? []).filter(
        (row) => row.flow_run_id === run.id,
      );
      const preference = (preferences.data ?? []).find((row) => row.contact_id === run.contact_id);
      const open = (opportunities.data ?? [])
        .filter((row) => row.contact_id === run.contact_id)
        .map((row) => ({ id: row.id, title: row.title }));
      const dropped = stale.filter((item) => item.conversation_id === run.conversation_id);
      const { done, lastAt } = countDeliveredContacts(runActions);
      const flow = (flows.data ?? []).find((row) => row.id === run.flow_id);
      const window = mergeWindows(
        makeWindow(
          settings.data?.send_window_start ?? "09:00",
          settings.data?.send_window_end ?? "20:00",
        ),
        makeWindow(flow?.window_start ?? "09:00", flow?.window_end ?? "19:00"),
      );
      let blocker: string | null = null;
      if (preference?.do_not_contact || preference?.automation_allowed === false)
        blocker = adoptionErrorMessage("adoption:opt_out");
      else if (contact?.is_archived) blocker = adoptionErrorMessage("adoption:archived");
      else if (adoptionTransportBlocked(runActions))
        blocker = adoptionErrorMessage("adoption:uncertain_send");
      else if (done >= POST_QUOTE_MAX_CONTACTS)
        blocker = adoptionErrorMessage("adoption:cycle_full");

      const startedAt = new Date(run.started_at);
      const activation = await loadPostQuoteActivationPlan(
        db,
        userId,
        run.conversation_id,
        startedAt,
        run.flow_id,
        dropped.map((item) => item.id),
      );
      const schedule = blocker
        ? null
        : planAdoptionSchedule({
            now,
            startedAt,
            done,
            lastContactAt: lastAt,
            activation,
            window,
            timezone,
          });
      const preselected =
        run.opportunity_id && open.some((item) => item.id === run.opportunity_id)
          ? run.opportunity_id
          : open.length === 1
            ? (open[0]?.id ?? null)
            : null;
      const firstDropped = dropped[0];
      return {
        runId: run.id,
        contactId: run.contact_id,
        contactName: contact?.name ?? "Cliente",
        conversationId: run.conversation_id,
        startedAt: run.started_at,
        updatedAt: run.updated_at,
        status: run.status,
        contactsDone: done,
        lastContactAt: lastAt?.toISOString() ?? null,
        currentNextAt: run.status === "active" ? run.next_evaluation_at : null,
        currentReason: run.next_contact_reason,
        nextAt: schedule?.at.toISOString() ?? null,
        nextReason: schedule?.reason ?? null,
        responsible: schedule?.responsible ?? null,
        discardedDrafts: runActions.filter((action) => PENDING_DRAFT.includes(action.status))
          .length,
        droppedWait: firstDropped
          ? { excerpt: firstDropped.excerpt, until: firstDropped.due_window_end }
          : null,
        opportunities: open,
        opportunityId: preselected,
        blocker,
      };
    }),
  );
}

/** Leitura pura para a conferência: nada é alterado. */
export async function listLegacyAdoptionCandidates(
  db: Db,
  userId: string,
  options: { now?: Date; minStarted?: Date } = {},
): Promise<LegacyAdoptionCandidate[]> {
  const runs = await loadCandidateRuns(
    db,
    userId,
    options.minStarted ?? LEGACY_ADOPTION_MIN_STARTED,
  );
  return buildCandidates(db, userId, runs, options.now ?? new Date());
}

/**
 * Troca confirmada pelo consultor para UM ciclo. A decisão e todas as escritas do
 * ciclo acontecem na função transacional; nada é enviado.
 */
export async function adoptLegacyRunToPostQuote(
  db: Db,
  userId: string,
  input: { runId: string; opportunityId: string | null; stageId: string | null },
  options: { now?: Date; minStarted?: Date } = {},
): Promise<{ runId: string; nextAt: string; contactsDone: number; responsible: string }> {
  const now = options.now ?? new Date();
  const minStarted = options.minStarted ?? LEGACY_ADOPTION_MIN_STARTED;
  const runs = await loadCandidateRuns(db, userId, minStarted, input.runId);
  const run = runs[0];
  if (!run) throw new Error(adoptionErrorMessage("adoption:not_eligible"));
  const [candidate] = await buildCandidates(db, userId, [run], now);
  if (!candidate) throw new Error(adoptionErrorMessage("adoption:not_found"));
  if (candidate.blocker) throw new Error(candidate.blocker);
  if (!candidate.nextAt || !candidate.nextReason || !candidate.responsible)
    throw new Error(adoptionErrorMessage("adoption:cycle_full"));
  const opportunityId = input.opportunityId ?? candidate.opportunityId;
  if (!opportunityId && (candidate.opportunities.length > 0 || !input.stageId))
    throw new Error(adoptionErrorMessage("adoption:opportunity"));
  const human = candidate.responsible === "human";

  const { data, error } = await db.rpc("adopt_legacy_post_quote_run", {
    p_run: run.id,
    p_user: userId,
    // Texto original do banco (microssegundos) para a comparação exata.
    p_expected_updated_at:
      typeof run.updated_at === "string" ? run.updated_at : new Date(run.updated_at).toISOString(),
    p_expected_done: candidate.contactsDone,
    p_min_started: minStarted.toISOString(),
    p_now: now.toISOString(),
    p_next: candidate.nextAt,
    p_reason: candidate.nextReason,
    p_responsible: candidate.responsible,
    p_status: human ? "paused" : "active",
    p_smart_state: human
      ? "needs_human"
      : run.smart_state === "human_active"
        ? "human_active"
        : "evaluating",
    p_opportunity: opportunityId as string,
    p_stage: input.stageId as string,
    p_title: "Cotação",
  });
  if (error) throw new Error(adoptionErrorMessage(error.message));
  const result = data as { contacts_done?: number; cancelled?: number } | null;

  // Mesmo fluxo dedicado das ativações novas (só texto); o ciclo já vale sem isto.
  const { data: dedicated } = await db
    .from("followup_flows")
    .select("id")
    .eq("user_id", userId)
    .eq("policy_key", "post_quote_v1")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1);
  const dedicatedId = dedicated?.[0]?.id;
  if (dedicatedId && dedicatedId !== run.flow_id)
    await db
      .from("followup_runs")
      .update({ flow_id: dedicatedId })
      .eq("id", run.id)
      .eq("user_id", userId)
      .eq("policy_key", "post_quote_v1");

  // A espera vaga que não era pedido de retorno deixa de segurar a agenda.
  const stale = await staleVagueCommitments(db, [run.conversation_id]);
  if (stale.length > 0)
    await db
      .from("commitments")
      .update({ status: "cancelled" })
      .in(
        "id",
        stale.map((item) => item.id),
      )
      .eq("status", "pending");
  if (!human)
    await patchControl(
      db,
      run.conversation_id,
      { return_check_at: now.toISOString(), decision_reason: candidate.nextReason },
      { bumpVersion: false },
    );
  // A troca lê a conversa inteira (textos e arquivos) antes do primeiro contato.
  try {
    const { enqueueAnalysis } = await import("@/lib/ai/analysis.server");
    await enqueueAnalysis(db, {
      userId,
      contactId: run.contact_id,
      conversationId: run.conversation_id,
      reason: "post_quote_history",
    });
  } catch (error) {
    console.error("post_quote_adoption_history_enqueue_failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
  }
  await writeAudit(db, userId, {
    action: "post_quote_policy_adopted",
    summary: "Acompanhamento antigo passou ao ritmo do pós-cotação, com a contagem real.",
    entityType: "followup_run",
    entityId: run.id,
    metadata: {
      next_contact_at: candidate.nextAt,
      contacts_done: result?.contacts_done ?? candidate.contactsDone,
      discarded_drafts: result?.cancelled ?? 0,
      released_vague_waits: stale.length,
    },
  });
  return {
    runId: run.id,
    nextAt: candidate.nextAt,
    contactsDone: result?.contacts_done ?? candidate.contactsDone,
    responsible: candidate.responsible,
  };
}

/* ----------------------- de onde veio a espera do cliente ----------------------- */

export type CustomerWaitSource = {
  commitmentId: string;
  description: string;
  until: string;
  excerpt: string | null;
  saidAt: string | null;
  /** O consultor já confirmou que a leitura está certa. */
  confirmed: boolean;
};

/** A espera mais distante que segura o próximo contato, com a frase que a originou. */
export async function loadCustomerWaitSource(
  db: Db,
  userId: string,
  conversationId: string,
  now = new Date(),
): Promise<CustomerWaitSource | null> {
  const { data, error } = await db
    .from("commitments")
    .select(
      "id, description, due_at, due_window_end, responsible, commitment_type, source, source_message_id",
    )
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  const waits = (data ?? [])
    .filter((item) => item.responsible !== "human" && item.commitment_type !== "date_review")
    .flatMap((item) => {
      const until = item.due_at ?? item.due_window_end;
      return until && new Date(until).getTime() > now.getTime() ? [{ item, until }] : [];
    })
    .sort((a, b) => new Date(b.until).getTime() - new Date(a.until).getTime());
  const wait = waits[0];
  if (!wait) return null;
  let excerpt: string | null = null;
  let saidAt: string | null = null;
  if (wait.item.source_message_id) {
    const { data: message } = await db
      .from("messages")
      .select("text_content, sent_at")
      .eq("id", wait.item.source_message_id)
      .eq("user_id", userId)
      .maybeSingle();
    excerpt = message?.text_content?.slice(0, 200) ?? null;
    saidAt = message?.sent_at ?? null;
  }
  return {
    commitmentId: wait.item.id,
    description: wait.item.description,
    until: wait.until,
    excerpt,
    saidAt,
    confirmed: wait.item.source === "human",
  };
}

/**
 * O consultor confere a leitura de uma espera: "está certo" só registra; "não foi
 * isso" encerra a espera e devolve o ciclo ativo ao ritmo, sem enviar nada.
 */
export async function reviewCustomerWait(
  db: Db,
  userId: string,
  input: { commitmentId: string; verdict: "correct" | "not_a_request" },
  now = new Date(),
): Promise<{ nextAt: string | null }> {
  const { data: item } = await db
    .from("commitments")
    .update(input.verdict === "correct" ? { source: "human" } : { status: "cancelled" })
    .eq("id", input.commitmentId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .neq("responsible", "human")
    .neq("commitment_type", "date_review")
    .select("id, conversation_id, description")
    .maybeSingle();
  if (!item) throw new Error("Esta espera já foi resolvida. Atualize a ficha.");
  await writeAudit(db, userId, {
    action: "post_quote_wait_reviewed",
    summary:
      input.verdict === "correct"
        ? `Espera confirmada por você: ${item.description}`
        : `Espera descartada por você (não era pedido de retorno): ${item.description}`,
    entityType: "commitment",
    entityId: item.id,
    metadata: { verdict: input.verdict },
  });
  if (input.verdict === "correct" || !item.conversation_id) return { nextAt: null };

  const { data: runs } = await db
    .from("followup_runs")
    .select(
      "id, flow_id, status, policy_key, policy_activated_at, started_at, contacts_done, last_contact_accepted_at",
    )
    .eq("user_id", userId)
    .eq("conversation_id", item.conversation_id)
    .eq("status", "active");
  const run = (runs ?? [])[0];
  if (!run) return { nextAt: null };
  if (run.policy_key !== "post_quote_v1") {
    // Agente antigo: só volta para a análise; a data é dele.
    await db
      .from("followup_runs")
      .update({ next_evaluation_at: now.toISOString() })
      .eq("id", run.id)
      .eq("status", "active");
    return { nextAt: null };
  }
  const [settings, flow] = await Promise.all([
    db
      .from("user_settings")
      .select("timezone, send_window_start, send_window_end")
      .eq("user_id", userId)
      .maybeSingle(),
    db
      .from("followup_flows")
      .select("window_start, window_end")
      .eq("id", run.flow_id)
      .maybeSingle(),
  ]);
  const startedAt = new Date(run.policy_activated_at ?? run.started_at);
  const activation = await loadPostQuoteActivationPlan(
    db,
    userId,
    item.conversation_id,
    startedAt,
    run.flow_id,
  );
  const schedule = planAdoptionSchedule({
    now,
    startedAt,
    done: run.contacts_done,
    lastContactAt: run.last_contact_accepted_at ? new Date(run.last_contact_accepted_at) : null,
    activation,
    window: mergeWindows(
      makeWindow(
        settings.data?.send_window_start ?? "09:00",
        settings.data?.send_window_end ?? "20:00",
      ),
      makeWindow(flow.data?.window_start ?? "09:00", flow.data?.window_end ?? "19:00"),
    ),
    timezone: settings.data?.timezone ?? DEFAULT_TIMEZONE,
  });
  // Pendência sua continua mandando: a agenda não muda por este clique.
  if (!schedule || schedule.responsible === "human") return { nextAt: null };
  const { data: moved } = await db
    .from("followup_runs")
    .update({
      next_contact_at: schedule.at.toISOString(),
      next_contact_reason: schedule.reason,
      next_contact_responsible: "system",
      next_evaluation_at: now.toISOString(),
    })
    .eq("id", run.id)
    .eq("status", "active")
    .eq("policy_key", "post_quote_v1")
    .select("id")
    .maybeSingle();
  if (!moved) return { nextAt: null };
  // Rascunho preparado para a data antiga não vale mais; nada em envio é tocado.
  await db
    .from("scheduled_actions")
    .update({ status: "cancelled", last_error: "post_quote_wait_dismissed" })
    .eq("flow_run_id", run.id)
    .in("status", ["scheduled", "needs_approval"])
    .is("send_state", null)
    .is("send_started_at", null);
  return { nextAt: schedule.at.toISOString() };
}
