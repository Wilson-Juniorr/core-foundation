import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  isPostQuoteManuallyPaused,
  nextSilenceContact,
  POST_QUOTE_FLOW_NAME,
  POST_QUOTE_MANUAL_PAUSE,
  POST_QUOTE_MANUAL_PAUSE_LABEL,
  POST_QUOTE_POLICY,
} from "./post-quote-cadence";
import { loadControl, patchControl } from "./control.server";
import { pendingCommitments } from "./commitments.server";
import { applyCustomerOptOut } from "@/lib/automation/optout.server";
import { messageContextText } from "@/lib/whatsapp/message-context";
import {
  POST_QUOTE_HISTORY_REQUIRED,
  POST_QUOTE_NOTE_MIN,
  POST_QUOTE_NOTE_MAX,
} from "./post-quote-history";
import {
  hasPostQuoteHistory,
  loadPostQuoteMessages,
  optOutInHistory,
  recoverPostQuoteMessages,
} from "./post-quote-history.server";
type Db = SupabaseClient<Database>;
type Action = Database["public"]["Tables"]["scheduled_actions"]["Row"];

export async function recordPostQuoteAccepted(
  db: Db,
  action: Action,
  messageId: string,
  acceptedAt = new Date(),
) {
  if (!action.flow_run_id || !action.logical_contact) return;
  const { data: run, error } = await db
    .from("followup_runs")
    .select("*")
    .eq("id", action.flow_run_id)
    .single();
  if (error) throw new Error(error.message);
  if (run.policy_key !== POST_QUOTE_POLICY) return;
  const next = nextSilenceContact({
    doneContacts: action.logical_contact,
    activatedAt: new Date(run.policy_activated_at ?? run.started_at),
    lastContactAt: acceptedAt,
  });
  const { data: accepted, error: failure } = await db.rpc("accept_post_quote_contact", {
    p_action: action.id,
    p_message: messageId,
    p_at: acceptedAt.toISOString(),
    p_next: (next?.at.toISOString() ?? null) as unknown as string,
    p_reason: next?.goal ?? "Ciclo de oito contatos concluído; oportunidade preservada.",
  });
  if (failure) throw new Error(failure.message);
  if (accepted && action.context_version !== null) {
    // Só consome a aprovação da versão aceita, mesmo quando o recibo chega depois.
    await db
      .from("conversation_control")
      .update({ force_approval_next: false })
      .eq("conversation_id", action.conversation_id)
      .eq("context_version", action.context_version);
  }
}

export async function activatePostQuote(
  db: Db,
  userId: string,
  contactId: string,
  opportunityId: string,
  options: {
    contextNote?: string | undefined;
    recoverRunId?: string | undefined;
    lookupOnly?: boolean | undefined;
  } = {},
) {
  const { data: contact } = await db
    .from("contacts")
    .select("id,is_archived")
    .eq("id", contactId)
    .eq("user_id", userId)
    .single();
  const { data: opportunity } = await db
    .from("opportunities")
    .select("id")
    .eq("id", opportunityId)
    .eq("contact_id", contactId)
    .eq("user_id", userId)
    .eq("status", "open")
    .single();
  if (!contact || !opportunity) throw new Error("Selecione uma oportunidade ativa deste cliente.");
  if (contact.is_archived)
    throw new Error("Cliente arquivado. Restaure o cadastro antes de ativar.");
  const { data: liveRuns, error: liveError } = await db
    .from("followup_runs")
    .select(
      "id,flow_id,conversation_id,policy_key,opportunity_id,status,smart_state,started_at,contacts_done,last_contact_accepted_at,next_contact_at,next_evaluation_at,next_contact_reason,next_contact_responsible,post_quote_context_note,updated_at,followup_flows!inner(kind)",
    )
    .eq("contact_id", contactId)
    .eq("user_id", userId)
    .in("status", ["active", "paused"])
    .order("created_at", { ascending: false })
    .limit(2);
  if (liveError) throw new Error(liveError.message);
  if ((liveRuns ?? []).length > 1)
    throw new Error(
      "Há mais de um acompanhamento em andamento. Revise os ciclos antes de continuar.",
    );
  const live = liveRuns?.[0] ?? null;
  const legacyAdoption = live?.policy_key === null;
  if (
    live &&
    !options.recoverRunId &&
    live.policy_key === POST_QUOTE_POLICY &&
    live.opportunity_id === opportunityId
  ) {
    return {
      status: "existing" as const,
      runId: live.id,
      evaluateAt: live.next_evaluation_at ?? live.next_contact_at ?? live.started_at,
      nextAt: live.next_contact_at,
      nextReason: live.next_contact_reason,
      nextResponsible: live.next_contact_responsible,
      contactsDone: live.contacts_done,
      imported: false,
    };
  }
  if (
    options.recoverRunId &&
    (!live ||
      live.id !== options.recoverRunId ||
      live.policy_key !== POST_QUOTE_POLICY ||
      live.opportunity_id !== opportunityId ||
      live.status !== "active" ||
      live.next_contact_reason !== POST_QUOTE_HISTORY_REQUIRED)
  )
    throw new Error("Este ciclo não está aguardando a recuperação do histórico.");
  if (live && !options.recoverRunId && !legacyAdoption)
    throw new Error("Já existe um acompanhamento ativo ou pausado; nada foi alterado.");
  const contextNote = options.contextNote?.trim() || null;
  // Reject before history sync, opt-out writes or any other mutation. A client
  // cannot bypass this guard by calling the server function directly.
  if (legacyAdoption) {
    const { assertLegacyAdoptionAvailable } = await import("./post-quote-adoption.server");
    assertLegacyAdoptionAvailable();
  }
  if (
    contextNote &&
    (contextNote.length < POST_QUOTE_NOTE_MIN || contextNote.length > POST_QUOTE_NOTE_MAX)
  )
    throw new Error("Registre o que enviou na cotação e o que ficou combinado.");
  const { ensureConversationForContact } = await import("@/lib/whatsapp/link.server");
  const conversationId =
    live?.conversation_id ??
    (await ensureConversationForContact(userId, contactId, { importHistory: false }))
      .conversationId;
  const scope = { userId, contactId, conversationId };
  let messages = await loadPostQuoteMessages(db, scope);
  let imported = false;
  if (!contextNote && !hasPostQuoteHistory(messages)) {
    const sync = await recoverPostQuoteMessages(db, scope, !options.lookupOnly);
    imported = sync === "imported" || sync === "requested";
    messages = await loadPostQuoteMessages(db, scope);
  }
  const optOut = optOutInHistory(messages);
  if (optOut) {
    await applyCustomerOptOut(db, { ...scope, quote: messageContextText(optOut) ?? "" });
    throw new Error("O cliente pediu para parar no WhatsApp. Pós-cotação bloqueado.");
  }

  if (live && legacyAdoption) {
    const { adoptLegacyPostQuoteRun } = await import("./post-quote-adoption.server");
    const adopted = await adoptLegacyPostQuoteRun(db, {
      userId,
      contactId,
      opportunityId,
      run: live,
      contextNote,
    });
    await db.from("audit_logs").insert({
      user_id: userId,
      action: "post_quote_policy_adopted",
      severity: "info",
      entity_type: "followup_run",
      entity_id: adopted.runId,
      summary: "Política atual adotada com contagem e pausa preservadas.",
      metadata: { next_contact_at: adopted.nextAt.toISOString() },
      actor: "user",
    });
    return { status: "adopted" as const, contextNote: Boolean(contextNote), imported };
  }

  if (live) {
    const { data: updated, error } = await db
      .from("followup_runs")
      .update({
        ...(contextNote ? { post_quote_context_note: contextNote } : {}),
        smart_state: "evaluating",
        next_evaluation_at: new Date().toISOString(),
        next_contact_responsible: "system",
        next_contact_reason: contextNote
          ? "Resumo registrado. Reavaliando o próximo contato."
          : "Histórico disponível. Reavaliando o próximo contato.",
      })
      .eq("id", live.id)
      .eq("user_id", userId)
      .eq("status", "active")
      .eq("next_contact_reason", POST_QUOTE_HISTORY_REQUIRED)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) throw new Error("O ciclo mudou. Atualize a ficha antes de continuar.");
    await enqueuePostQuoteHistory(db, scope);
    return { status: "recovered" as const, contextNote: Boolean(contextNote), imported };
  }
  // A dedicated policy flow avoids borrowing unrelated strategies/settings.
  const { data: flows } = await db
    .from("followup_flows")
    .select("id")
    .eq("user_id", userId)
    .eq("policy_key", POST_QUOTE_POLICY)
    .eq("kind", "smart")
    .eq("is_active", true)
    // Vários fluxos marcados: o mais novo é o dedicado (só texto, ritmo próprio).
    .order("created_at", { ascending: false })
    .limit(1);
  let flowId = flows?.[0]?.id;
  if (!flowId) {
    const { saveSmartFlow } = await import("./flows.server");
    const saved = await saveSmartFlow(db, userId, {
      name: POST_QUOTE_FLOW_NAME,
      description: "Ciclo explícito de oito contatos",
      is_active: true,
      window_start: "09:00",
      window_end: "19:00",
      goal: "Acompanhar a análise da cotação de plano de saúde; qualquer preço, negociação ou dúvida técnica vai ao consultor.",
      max_duration_days: 180,
      autonomy: "auto",
      allowed_strategies: [
        "LIGHT_FOLLOWUP",
        "VALUE_REINFORCEMENT",
        "QUESTION_DISCOVERY",
        "DECISION_SIMPLIFICATION",
        "FUTURE_CALLBACK",
        "SOFT_CLOSE",
      ],
      allowed_media: ["text"],
      max_pressure: 70,
      min_hours_between_actions: 36,
      max_actions_per_week: 2,
      handoff_situations: ["Preço", "Dúvida técnica"],
      completion_criteria: "Oito contatos aceitos encerram somente o ciclo.",
      confidence_min: 0.6,
    });
    flowId = saved.flowId;
    // A rota é a política persistida, não o nome do fluxo.
    const { error: tagError } = await db
      .from("followup_flows")
      .update({ policy_key: POST_QUOTE_POLICY })
      .eq("id", flowId)
      .eq("user_id", userId);
    if (tagError) throw new Error(tagError.message);
  }
  // O fluxo dedicado é automático; "me mostrar antes" permanece na conversa
  // (force_approval_next) e não deve virar aprovação recorrente de toda mensagem.
  await db.from("smart_flow_configs").update({ autonomy: "auto" }).eq("flow_id", flowId);

  const proposalPattern =
    /\b(proposta|cota(ç|c)(ã|a)o|op(ç|c)(õ|o)es|plano)\b[\s\S]{0,80}\b(enviad[ao]s?|mandad[ao]s?|apresentad[ao]s?)\b|\b(enviei|mandei|apresentei)\b[\s\S]{0,80}\b(proposta|cota(ç|c)(ã|a)o|op(ç|c)(õ|o)es|plano)\b/i;
  const proposalSource =
    contextNote && proposalPattern.test(contextNote)
      ? ("consultant_declaration" as const)
      : messages.some(
            (message) =>
              message.direction === "outbound" &&
              proposalPattern.test(messageContextText(message) ?? ""),
          )
        ? ("conversation_history" as const)
        : null;

  const { startSmartFlow, SmartFlowError: FlowError } = await import("./engine.server");
  let result: { runId: string; evaluateAt: string };
  try {
    result = await startSmartFlow(db, userId, {
      flowId,
      contactId,
      conversationId,
      opportunityId,
      policyKey: POST_QUOTE_POLICY,
      postQuoteProposalSource: proposalSource,
      ...(contextNote ? { postQuoteContextNote: contextNote } : {}),
    });
  } catch (error) {
    if (error instanceof FlowError && error.code === "conflict") {
      const { data: existing } = await db
        .from("followup_runs")
        .select(
          "id,status,started_at,contacts_done,next_contact_at,next_evaluation_at,next_contact_reason,next_contact_responsible",
        )
        .eq("contact_id", contactId)
        .eq("user_id", userId)
        .eq("opportunity_id", opportunityId)
        .eq("policy_key", POST_QUOTE_POLICY)
        .in("status", ["active", "paused"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existing) {
        return {
          status: "existing" as const,
          runId: existing.id,
          evaluateAt:
            existing.next_evaluation_at ?? existing.next_contact_at ?? existing.started_at,
          nextAt: existing.next_contact_at,
          nextReason: existing.next_contact_reason,
          nextResponsible: existing.next_contact_responsible,
          contactsDone: existing.contacts_done,
          imported,
        };
      }
    }
    throw error;
  }
  const { data: activatedRun } = await db
    .from("followup_runs")
    .select("status,next_contact_at,next_contact_reason,next_contact_responsible")
    .eq("id", result.runId)
    .single();
  await db.from("automation_decisions").insert({
    user_id: userId,
    contact_id: contactId,
    conversation_id: conversationId,
    opportunity_id: opportunityId,
    flow_run_id: result.runId,
    decision: "allowed",
    reason: "Pós-cotação ativado; próxima data e responsável registrados.",
    rules: {
      first_contact_min_hours: 24,
      first_contact_hour: "10:00",
      timezone: "America/Sao_Paulo",
    },
    context: {
      run_status: activatedRun?.status,
      next_contact_at: activatedRun?.next_contact_at,
      next_contact_reason: activatedRun?.next_contact_reason,
      next_contact_responsible: activatedRun?.next_contact_responsible,
      history: contextNote
        ? "consultant_summary"
        : hasPostQuoteHistory(messages)
          ? "available"
          : "partial_or_absent",
      activation_requested_at: new Date().toISOString(),
      activation_source: "consultant",
      proposal_source: proposalSource,
    },
  });
  await enqueuePostQuoteHistory(db, scope);
  return { status: "activated" as const, contextNote: Boolean(contextNote), imported, ...result };
}

async function enqueuePostQuoteHistory(
  db: Db,
  scope: { userId: string; contactId: string; conversationId: string },
) {
  try {
    const { enqueueAnalysis } = await import("@/lib/ai/analysis.server");
    await enqueueAnalysis(db, {
      ...scope,
      reason: "post_quote_history",
    });
  } catch (error) {
    console.error(
      "post_quote_history_enqueue_failed",
      error instanceof Error ? error.name : "unknown",
    );
  }
}

export async function controlPostQuote(
  db: Db,
  userId: string,
  input: {
    runId: string;
    command: "pause" | "resume" | "reschedule" | "end";
    at?: string | undefined;
  },
) {
  const { data: run } = await db
    .from("followup_runs")
    .select("*")
    .eq("id", input.runId)
    .eq("user_id", userId)
    .eq("policy_key", POST_QUOTE_POLICY)
    .single();
  if (!run || !["active", "paused"].includes(run.status))
    throw new Error("Ciclo não disponível para alteração.");
  const { data: uncertain } = await db
    .from("scheduled_actions")
    .select("id")
    .eq("flow_run_id", run.id)
    .eq("send_state", "uncertain")
    .limit(1);
  if (uncertain?.length && input.command !== "pause" && input.command !== "end")
    throw new Error(
      "Confirme a tentativa pendente antes de retomar; não haverá reenvio automático.",
    );
  if (input.command === "resume" || input.command === "reschedule") {
    const control = await loadControl(db, run.conversation_id);
    const commitments = await pendingCommitments(db, run.conversation_id);
    if (
      control?.owner === "human" ||
      control?.next_responsible === "human" ||
      commitments.some((c) => c.responsible === "human")
    )
      throw new Error("Você ainda tem uma resposta pendente; envio comercial suspenso.");
  }
  const at = input.at
    ? new Date(input.at)
    : new Date(Math.max(Date.now(), new Date(run.next_contact_at ?? new Date()).getTime()));
  if (!Number.isFinite(at.getTime()) || at.getTime() < Date.now() - 1000)
    throw new Error("Informe uma data futura válida.");
  if (input.command === "reschedule" || input.command === "resume") {
    const { isBusinessDay } = await import("./business-calendar");
    if (!isBusinessDay(at)) throw new Error("Escolha um dia útil.");
    const { makeWindow, mergeWindows, isWithinWindow } = await import("@/lib/followup/time");
    const { data: settings } = await db
      .from("user_settings")
      .select("send_window_start,send_window_end")
      .eq("user_id", userId)
      .maybeSingle();
    const { data: flow } = await db
      .from("followup_flows")
      .select("window_start,window_end")
      .eq("id", run.flow_id)
      .single();
    const window = mergeWindows(
      makeWindow(settings?.send_window_start ?? "09:00", settings?.send_window_end ?? "20:00"),
      makeWindow(flow?.window_start, flow?.window_end),
    );
    if (!isWithinWindow(at, window, "America/Sao_Paulo"))
      throw new Error("Horário fora das janelas permitidas ou janelas incompatíveis.");
    const commitments = await pendingCommitments(db, run.conversation_id);
    if (
      commitments.some((c) => new Date(c.due_at ?? c.due_window_end ?? 0).getTime() > at.getTime())
    )
      throw new Error("O cliente combinou um prazo posterior; preserve o compromisso.");
  }
  const paused = input.command === "pause",
    ended = input.command === "end";
  await db
    .from("scheduled_actions")
    .update({ status: "cancelled", last_error: `post_quote_${input.command}` })
    .eq("flow_run_id", run.id)
    .in("status", ["scheduled", "needs_approval", "stale", "blocked"])
    .or("send_state.is.null,send_state.neq.uncertain");
  const next = ended ? null : paused ? run.next_contact_at : at.toISOString();
  const reason = paused
    ? POST_QUOTE_MANUAL_PAUSE_LABEL
    : ended
      ? "Encerrado por você."
      : input.command === "reschedule"
        ? "Horário definido por você."
        : "Retomada preservando contatos e compromissos.";
  const { error } = await db
    .from("followup_runs")
    .update({
      status: ended ? "cancelled" : paused ? "paused" : "active",
      paused_at: paused ? new Date().toISOString() : null,
      next_evaluation_at: paused || ended ? null : next,
      next_contact_at: next,
      next_contact_reason: reason,
      next_contact_responsible: paused ? "human" : ended ? "none" : "system",
      stop_reason: ended ? "manually_cancelled" : paused ? POST_QUOTE_MANUAL_PAUSE : null,
      ...(ended
        ? { smart_state: "completed", stopped_at: new Date().toISOString() }
        : !paused && isPostQuoteManuallyPaused(run)
          ? { smart_state: "evaluating" }
          : {}),
    })
    .eq("id", run.id);
  if (error) throw new Error(error.message);
  await db
    .from("opportunities")
    .update({
      post_quote_run_id: run.id,
      post_quote_next_at: paused || ended ? null : next,
      post_quote_next_reason: reason,
    })
    .eq("id", run.opportunity_id ?? "")
    .eq("user_id", userId);
  await patchControl(
    db,
    run.conversation_id,
    { decision_reason: reason },
    { bumpVersion: input.command !== "resume" },
  );
}

/** What the consultant must check before resolving an uncertain attempt. */
export const UNCERTAIN_CHECKLIST =
  "Abra o WhatsApp do número conectado, entre na conversa deste cliente e confira se a mensagem abaixo aparece como enviada (um ou dois tiques) no horário da tentativa.";

/**
 * Auditable manual resolution of an uncertain send. Requires a written note of
 * what was checked; without it the action stays blocked. "not_delivered" never
 * resends by itself — it only frees the cycle so you can reschedule explicitly.
 */
export async function resolveUncertainSend(
  db: Db,
  userId: string,
  input: { actionId: string; outcome: "delivered" | "not_delivered"; evidence: string },
) {
  const evidence = input.evidence.trim();
  if (evidence.length < 15)
    throw new Error(
      `Confirmação insuficiente; a tentativa segue bloqueada. ${UNCERTAIN_CHECKLIST}`,
    );
  const { data: action } = await db
    .from("scheduled_actions")
    .select("*")
    .eq("id", input.actionId)
    .eq("user_id", userId)
    .single();
  if (!action || action.send_state !== "uncertain")
    throw new Error("Não há tentativa incerta para resolver.");
  const { writeAudit } = await import("@/lib/audit/log.server");
  if (input.outcome === "delivered") {
    await recordPostQuoteAccepted(
      db,
      action,
      action.message_id as string,
      new Date(action.send_started_at ?? Date.now()),
    );
  } else {
    await db
      .from("scheduled_actions")
      .update({
        status: "failed",
        send_state: "rejected",
        last_error: "uncertain_resolved_not_delivered",
        decision_reason: `Você confirmou que não chegou: ${evidence}`,
      })
      .eq("id", action.id)
      .eq("send_state", "uncertain");
    await db
      .from("followup_runs")
      .update({
        status: "paused",
        paused_at: new Date().toISOString(),
        next_evaluation_at: null,
        next_contact_responsible: "human",
        next_contact_reason: `Contato ${action.logical_contact} não chegou; reagende para tentar de novo.`,
      })
      .eq("id", action.flow_run_id ?? "");
  }
  await writeAudit(db, userId, {
    action: "post_quote_uncertain_resolved",
    summary:
      input.outcome === "delivered"
        ? "Tentativa incerta confirmada como entregue pelo consultor."
        : "Tentativa incerta confirmada como não entregue pelo consultor.",
    entityType: "scheduled_action",
    entityId: action.id,
    actor: "user",
    metadata: { outcome: input.outcome, evidence, logical_contact: action.logical_contact },
  });
}

/** Consultant reviewed an unreadable date: clears the barrier, run stays paused for an explicit reschedule. */
export async function resolveDateReview(
  db: Db,
  userId: string,
  input: { commitmentId: string; note: string },
) {
  const { data: item } = await db
    .from("commitments")
    .update({ status: "cancelled" })
    .eq("id", input.commitmentId)
    .eq("user_id", userId)
    .eq("commitment_type", "date_review")
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (!item) throw new Error("Revisão não encontrada ou já resolvida.");
  if (item.conversation_id) {
    const rest = await pendingCommitments(db, item.conversation_id);
    if (!rest.some((c) => c.responsible === "human"))
      await patchControl(db, item.conversation_id, {
        owner: "ai",
        next_responsible: "customer",
        next_responsible_reason: "Data revisada por você; defina o próximo contato.",
      });
  }
  const { writeAudit } = await import("@/lib/audit/log.server");
  await writeAudit(db, userId, {
    action: "post_quote_date_reviewed",
    summary: `Data revisada: ${item.description}`,
    entityType: "commitment",
    entityId: item.id,
    actor: "user",
    metadata: { note: input.note },
  });
}
