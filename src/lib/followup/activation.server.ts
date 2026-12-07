import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { isSendablePhone } from "@/lib/domain/phone";
import {
  activationRoute,
  buildActivationOptions,
  onePerPolicy,
  type ActivatableFlow,
  type ActivationOption,
  type ActivationRoute,
  type LiveRunSummary,
} from "./activation";

type Db = SupabaseClient<Database>;

export class ActivationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActivationError";
  }
}

export type ActivationContext = {
  options: ActivationOption[];
  live: LiveRunSummary | null;
  canContact: boolean;
  hasConversation: boolean;
  contactBlockedReason: string | null;
  openOpportunities: { id: string; title: string }[];
  /** Pendência humana real: a inscrição persiste, mas o envio espera você. */
  pendingHumanItem: string | null;
};

export type ActivationResult = {
  route: ActivationRoute;
  runId: string;
  existing: boolean;
  status: string;
  nextAt: string | null;
  nextLabel: string;
  nextReason: string | null;
  responsible: string | null;
};

const PENDING = ["scheduled", "needs_approval", "blocked", "stale", "processing"] as const;

export async function listActivatableFlows(db: Db, userId: string): Promise<ActivatableFlow[]> {
  const { data, error } = await db
    .from("followup_flows")
    .select(
      "id, name, description, kind, policy_key, is_active, created_at, followup_flow_steps(id)",
    )
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return onePerPolicy(data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    kind: row.kind,
    policy_key: row.policy_key,
    is_active: row.is_active,
    step_count:
      (row as { followup_flow_steps?: { id: string }[] }).followup_flow_steps?.length ?? 0,
  }));
}

async function loadLiveRun(
  db: Db,
  userId: string,
  contactId: string,
  conversationId: string | null,
): Promise<LiveRunSummary | null> {
  const { data, error } = await db
    .from("followup_runs")
    .select("id, flow_id, conversation_id, policy_key, status, opportunity_id, started_at")
    .eq("user_id", userId)
    .eq("contact_id", contactId)
    .in("status", ["active", "paused"])
    .order("started_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const run =
    (conversationId ? rows.find((row) => row.conversation_id === conversationId) : null) ??
    rows[0] ??
    null;
  if (!run) return null;
  const { data: flow } = await db
    .from("followup_flows")
    .select("name, kind")
    .eq("id", run.flow_id)
    .maybeSingle();
  return {
    id: run.id,
    flow_id: run.flow_id,
    flow_name: flow?.name ?? "Acompanhamento",
    kind: flow?.kind ?? "smart",
    policy_key: run.policy_key,
    status: run.status,
    opportunity_id: run.opportunity_id,
  };
}

export async function loadActivationContext(
  db: Db,
  userId: string,
  input: { contactId: string; conversationId: string | null },
): Promise<ActivationContext> {
  const [contact, flows, live, opportunities, preferences, conversation, pending] =
    await Promise.all([
      db
        .from("contacts")
        .select("id, phone, is_archived")
        .eq("id", input.contactId)
        .eq("user_id", userId)
        .maybeSingle(),
      listActivatableFlows(db, userId),
      loadLiveRun(db, userId, input.contactId, input.conversationId),
      db
        .from("opportunities")
        .select("id, title")
        .eq("user_id", userId)
        .eq("contact_id", input.contactId)
        .eq("status", "open")
        .order("created_at", { ascending: false }),
      db
        .from("contact_preferences")
        .select("do_not_contact, automation_allowed, whatsapp_allowed")
        .eq("contact_id", input.contactId)
        .maybeSingle(),
      input.conversationId
        ? Promise.resolve({ data: [{ id: input.conversationId }] })
        : db
            .from("conversations")
            .select("id")
            .eq("user_id", userId)
            .eq("contact_id", input.contactId)
            .limit(1),
      db
        .from("attention_items")
        .select("title")
        .eq("user_id", userId)
        .eq("contact_id", input.contactId)
        .eq("status", "open")
        .eq("blocks_automation", true)
        .limit(1)
        .maybeSingle(),
    ]);
  if (!contact.data) throw new ActivationError("Cliente não encontrado.");
  const hasConversation = (conversation.data ?? []).length > 0;
  const canContact = hasConversation || isSendablePhone(contact.data.phone);
  const prefs = preferences.data;
  const contactBlockedReason = contact.data.is_archived
    ? "Cliente arquivado. Restaure o cadastro para ativar um acompanhamento."
    : prefs?.do_not_contact
      ? "Este cliente pediu para não ser contatado. Nenhum acompanhamento pode ser ativado."
      : prefs && !prefs.automation_allowed
        ? "A automação está desligada para este cliente. Religue nas preferências do cliente."
        : prefs && !prefs.whatsapp_allowed
          ? "O envio por WhatsApp está desligado para este cliente. Religue nas preferências do cliente."
          : null;
  const openOpportunities = (opportunities.data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
  }));
  return {
    options: buildActivationOptions({
      flows,
      live,
      openOpportunityCount: openOpportunities.length,
    }),
    live,
    canContact,
    hasConversation,
    contactBlockedReason,
    openOpportunities,
    pendingHumanItem: pending.data?.title ?? null,
  };
}

async function resolveOpportunity(
  db: Db,
  userId: string,
  contactId: string,
  requested: string | null,
): Promise<string> {
  if (requested) return requested;
  const { data, error } = await db
    .from("opportunities")
    .select("id")
    .eq("user_id", userId)
    .eq("contact_id", contactId)
    .eq("status", "open")
    .limit(2);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length === 1 && rows[0]) return rows[0].id;
  throw new ActivationError(
    rows.length === 0
      ? "O pós-cotação acompanha uma cotação: crie uma oportunidade aberta para este cliente."
      : "Este cliente tem mais de uma oportunidade aberta. Escolha qual cotação acompanhar.",
  );
}

/**
 * Entrada única: lê kind/policy_key persistidos e delega ao serviço dono da
 * regra. Nunca envia mensagem; cada serviço mantém suas próprias travas.
 */
export async function activateFollowup(
  db: Db,
  userId: string,
  input: {
    flowId: string;
    contactId: string;
    conversationId: string | null;
    opportunityId: string | null;
    replaceClassic: boolean;
    contextNote: string | null;
  },
): Promise<ActivationResult> {
  const { data: flow, error } = await db
    .from("followup_flows")
    .select("id, kind, policy_key, is_active, stop_on_reply")
    .eq("id", input.flowId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!flow) throw new ActivationError("Fluxo não encontrado. Atualize a lista e escolha de novo.");
  if (!flow.is_active)
    throw new ActivationError(
      "Este fluxo está desativado. Ative-o em Follow-ups ou escolha outro.",
    );
  const route = activationRoute(flow);
  if (!route) throw new ActivationError("Este tipo de fluxo não pode ser ativado por aqui.");

  let runId: string;
  let existing = false;
  if (route === "classic") {
    const { startFlow } = await import("./engine.server");
    const result = await startFlow(userId, {
      flowId: flow.id,
      contactId: input.contactId,
      conversationId: input.conversationId,
      opportunityId: input.opportunityId,
      replaceExisting: input.replaceClassic,
    });
    runId = result.runId;
    existing = result.existing;
  } else if (route === "smart") {
    let conversationId = input.conversationId;
    if (!conversationId) {
      const { ensureConversationForContact } = await import("@/lib/whatsapp/link.server");
      conversationId = (await ensureConversationForContact(userId, input.contactId)).conversationId;
    }
    const { startSmartFlow } = await import("@/lib/smart/engine.server");
    const result = await startSmartFlow(db, userId, {
      flowId: flow.id,
      contactId: input.contactId,
      conversationId,
      opportunityId: input.opportunityId,
    });
    runId = result.runId;
    existing = result.existing ?? false;
  } else {
    const opportunityId = await resolveOpportunity(
      db,
      userId,
      input.contactId,
      input.opportunityId,
    );
    const { activatePostQuote } = await import("@/lib/smart/post-quote-runtime.server");
    const result = await activatePostQuote(db, userId, input.contactId, opportunityId, {
      ...(input.contextNote ? { contextNote: input.contextNote } : {}),
    });
    if (result.status !== "activated" && result.status !== "existing")
      throw new ActivationError("O ciclo mudou durante a ativação. Atualize a ficha e confira.");
    runId = result.runId;
    existing = result.status === "existing";
  }
  return summarizeRun(db, route, runId, existing, flow.stop_on_reply);
}

async function summarizeRun(
  db: Db,
  route: ActivationRoute,
  runId: string,
  existing: boolean,
  stopOnReply: boolean,
): Promise<ActivationResult> {
  const [{ data: run }, { data: actions }] = await Promise.all([
    db
      .from("followup_runs")
      .select(
        "status, next_contact_at, next_contact_reason, next_contact_responsible, next_evaluation_at",
      )
      .eq("id", runId)
      .maybeSingle(),
    db
      .from("scheduled_actions")
      .select("scheduled_for")
      .eq("flow_run_id", runId)
      .in("status", [...PENDING])
      .order("scheduled_for", { ascending: true })
      .limit(1),
  ]);
  if (!run) throw new ActivationError("O acompanhamento não foi encontrado após a ativação.");
  const actionAt = actions?.[0]?.scheduled_for ?? null;
  if (route === "post_quote")
    return {
      route,
      runId,
      existing,
      status: run.status,
      nextAt: run.next_contact_at,
      nextLabel: "Próximo contato",
      nextReason: run.next_contact_reason,
      responsible: run.next_contact_responsible,
    };
  if (route === "smart")
    return {
      route,
      runId,
      existing,
      status: run.status,
      nextAt: actionAt ?? run.next_evaluation_at,
      nextLabel: actionAt ? "Próximo envio previsto" : "Próxima análise da IA",
      nextReason: actionAt
        ? null
        : "A mensagem só é escrita na análise, com o contexto do momento.",
      responsible: "system",
    };
  return {
    route,
    runId,
    existing,
    status: run.status,
    nextAt: actionAt,
    nextLabel: "Primeiro envio previsto",
    nextReason: stopOnReply
      ? "Respostas anteriores à ativação não interrompem; uma resposta nova do cliente encerra este fluxo."
      : "Respostas do cliente não encerram este fluxo.",
    responsible: "system",
  };
}
