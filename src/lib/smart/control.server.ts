/**
 * Smart Flow — dono da conversa (ownership) e contexto de controle.
 *
 * Regra central: IA e humano nunca conduzem ao mesmo tempo. Qualquer mensagem
 * manual do consultor transfere o controle para ele e invalida ações
 * inteligentes preparadas antes disso.
 */

import { pressureCounts } from "./pressure";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/integrations/supabase/types";
import { logEvent } from "@/lib/crm.server";
import { writeAudit } from "@/lib/audit/log.server";
import {
  computePressure,
  detectClosingSignal,
  detectExplicitRefusal,
  detectIrritation,
  humanCooldownUntil,
} from "./rules";
import type { ControlOwner, ControlState, NextResponsible } from "./types";
import { isPostQuoteManuallyPaused, POST_QUOTE_POLICY } from "./post-quote-cadence";

type Admin = SupabaseClient<Database>;
type ControlRow = Database["public"]["Tables"]["conversation_control"]["Row"];

const DAY_MS = 24 * 60 * 60_000;

export async function ensureControl(
  db: Admin,
  userId: string,
  conversationId: string,
): Promise<ControlRow> {
  const { data: existing } = await db
    .from("conversation_control")
    .select("*")
    .eq("conversation_id", conversationId)
    .maybeSingle();
  if (existing) return existing;

  const { data, error } = await db
    .from("conversation_control")
    .insert({ conversation_id: conversationId, user_id: userId })
    .select("*")
    .single();

  if (error) {
    // Corrida: outro processo criou primeiro.
    const { data: retry } = await db
      .from("conversation_control")
      .select("*")
      .eq("conversation_id", conversationId)
      .maybeSingle();
    if (retry) return retry;
    throw new Error(error.message);
  }
  return data;
}

/**
 * Toda alteração de contexto incrementa `context_version`. Ações preparadas com
 * uma versão anterior são consideradas desatualizadas no pré-check.
 */
export async function patchControl(
  db: Admin,
  conversationId: string,
  patch: Database["public"]["Tables"]["conversation_control"]["Update"],
  options?: { bumpVersion?: boolean },
): Promise<void> {
  const bump = options?.bumpVersion !== false;
  const { error } = await db.rpc("patch_conversation_control", {
    p_conversation: conversationId,
    p_patch: patch as Json,
    p_bump: bump,
  });
  if (error) throw new Error(error.message);
}

export async function loadControl(db: Admin, conversationId: string): Promise<ControlRow | null> {
  const { data } = await db
    .from("conversation_control")
    .select("*")
    .eq("conversation_id", conversationId)
    .maybeSingle();
  return data ?? null;
}

/* ----------------------------- pressão acumulada --------------------------- */

export async function refreshPressure(
  db: Admin,
  userId: string,
  conversationId: string,
): Promise<{ score: number; factors: Record<string, number> }> {
  const since = new Date(Date.now() - 7 * DAY_MS).toISOString();

  const [{ data: outbound }, { data: inbound }, { data: commitments }] = await Promise.all([
    db
      .from("messages")
      .select("id, message_type, sent_at")
      .eq("conversation_id", conversationId)
      .eq("direction", "outbound")
      .gte("sent_at", since)
      .order("sent_at", { ascending: false }),
    db
      .from("messages")
      .select("id, text_content, sent_at")
      .eq("conversation_id", conversationId)
      .eq("direction", "inbound")
      .gte("sent_at", since)
      .order("sent_at", { ascending: false })
      .limit(10),
    db
      .from("commitments")
      .select("id")
      .eq("conversation_id", conversationId)
      .eq("responsible", "customer")
      .eq("status", "pending")
      .limit(1),
  ]);

  const outboundRows = outbound ?? [];
  const lastOutbound = outboundRows[0]?.sent_at ?? null;
  const lastInboundAt = inbound?.[0]?.sent_at ?? null;

  // Contatos (mensagens seguidas em até 10 min contam uma vez), não mensagens.
  const counts = pressureCounts(outboundRows, lastInboundAt);

  const negativeSignals = (inbound ?? []).filter((row) => {
    const text = row.text_content ?? "";
    return text.trim().length > 0 && (text.trim().length <= 6 || detectIrritation(text));
  }).length;

  const pressure = computePressure({
    outboundLast7d: counts.outboundTouches,
    unansweredAttempts: counts.unansweredTouches,
    audioLast7d: counts.audioTouches,
    hoursSinceLastOutbound: lastOutbound
      ? (Date.now() - new Date(lastOutbound).getTime()) / 3_600_000
      : null,
    hasPendingCustomerCommitment: (commitments ?? []).length > 0,
    negativeSignals,
  });

  await db
    .from("conversation_control")
    .update({
      pressure_score: pressure.score,
      pressure_factors: pressure.factors as unknown as NonNullable<Json>,
    })
    .eq("conversation_id", conversationId);

  void userId;
  return pressure;
}

/* -------------------------- intervenção humana ---------------------------- */

/**
 * Mensagem manual do consultor (texto, áudio, imagem ou documento).
 * Chamado server-side pela camada de WhatsApp, tanto no envio pelo app quanto
 * na ingestão de mensagens outbound vindas do webhook (celular do consultor).
 */
export async function registerHumanIntervention(
  db: Admin,
  input: {
    userId: string;
    conversationId: string;
    contactId?: string | null;
    messageId?: string | null;
    text?: string | null;
    messageType?: string;
    at?: string;
  },
): Promise<void> {
  const at = input.at ?? new Date().toISOString();
  await ensureControl(db, input.userId, input.conversationId);

  await patchControl(db, input.conversationId, {
    owner: "human",
    state: "human_controlled",
    next_responsible: "customer",
    next_responsible_reason: "Você acabou de falar com o cliente.",
    last_human_message_at: at,
    decision_reason: "Intervenção humana: automação suspensa nesta conversa.",
  });

  /* Ações inteligentes preparadas antes desta mensagem ficam obsoletas.
     Fluxos clássicos não são tocados: o comportamento deles permanece igual. */
  const { data: stale } = await db
    .from("scheduled_actions")
    .update({
      status: "stale",
      decision_reason: "Cancelada porque você enviou uma mensagem manual.",
      last_error: "human_intervention",
    })
    .eq("conversation_id", input.conversationId)
    .in("status", ["scheduled", "needs_approval", "blocked"])
    .not("smart_strategy", "is", null)
    .or("send_state.is.null,send_state.neq.uncertain")
    .select("id");

  // Smart runs entram em modo observação; o clássico segue intacto.
  const { data: runs } = await db
    .from("followup_runs")
    .select("id, flow_id, followup_flows!inner(kind)")
    .eq("conversation_id", input.conversationId)
    .eq("status", "active")
    .eq("followup_flows.kind", "smart");

  const cooldown = humanCooldownUntil(new Date(at));
  for (const run of runs ?? []) {
    await db
      .from("followup_runs")
      .update({
        smart_state: "human_active",
        next_evaluation_at: cooldown.toISOString(),
      })
      .eq("id", run.id);
  }

  await refreshPressure(db, input.userId, input.conversationId);

  /* Saída do agente com motivo + promessas suas ("te mando amanhã").
     Só para conversas com acompanhamento inteligente que possa voltar. */
  try {
    const { RESUMABLE_SMART_STATES, markHandoff } = await import("./return.server");
    const { data: smartRuns } = await db
      .from("followup_runs")
      .select(
        "id, status, smart_state, policy_key, stop_reason, next_contact_reason, followup_flows!inner(kind)",
      )
      .eq("conversation_id", input.conversationId)
      .in("status", ["active", "paused"])
      .eq("followup_flows.kind", "smart");
    const resumable = (smartRuns ?? []).filter(
      (run) =>
        run.status === "active" ||
        isPostQuoteManuallyPaused(run) ||
        RESUMABLE_SMART_STATES.includes(run.smart_state ?? ""),
    );
    if (resumable.length > 0) {
      const { extractAndStoreCommitments } = await import("./commitments.server");
      const promises = await extractAndStoreCommitments(db, {
        userId: input.userId,
        conversationId: input.conversationId,
        contactId: input.contactId ?? null,
        messageId: input.messageId ?? null,
        text: input.text ?? null,
        direction: "outbound",
      });
      const promise = promises.find((item) => item.responsible === "human");
      await markHandoff(db, {
        conversationId: input.conversationId,
        kind: promise ? "human_promise" : "manual",
        reason: promise ? `Você prometeu: ${promise.description}` : "Você conversou com o cliente.",
        at,
      });
    }
  } catch (error) {
    console.error("smart_handoff_mark_failed", error);
  }

  await writeAudit(db, input.userId, {
    action: "smart_human_intervention",
    summary: "Mensagem manual detectada: automação inteligente suspensa nesta conversa.",
    entityType: "conversation",
    entityId: input.conversationId,
    actor: "system",
    severity: (stale ?? []).length > 0 ? "warning" : "info",
    metadata: {
      stale_actions: (stale ?? []).length,
      smart_runs_paused: (runs ?? []).length,
      message_type: input.messageType ?? "text",
    },
  });

  if ((stale ?? []).length > 0 && input.contactId) {
    await logEvent(db, input.userId, {
      event_type: "smart_action_stale",
      contact_id: input.contactId,
      metadata: {
        conversation_id: input.conversationId,
        reason: "human_intervention",
        actions: (stale ?? []).length,
      },
    });
  }
}

/* ------------------------------ mensagem do cliente ----------------------- */

/**
 * Mensagem real recebida do cliente. Atualiza quem está com a bola, marca
 * áudio sem transcrição e agenda a reavaliação do Smart Flow (debounce curto
 * para agrupar mensagens em sequência).
 */
export async function registerCustomerMessage(
  db: Admin,
  input: {
    userId: string;
    conversationId: string;
    contactId?: string | null;
    messageId?: string | null;
    text?: string | null;
    messageType: string;
    at: string;
  },
): Promise<void> {
  const previous = await ensureControl(db, input.userId, input.conversationId);
  if (previous.last_inbound_at && Date.parse(input.at) < Date.parse(previous.last_inbound_at))
    return;

  const closing = detectClosingSignal(input.text ?? null);
  const irritated = detectIrritation(input.text ?? null);
  const refused = detectExplicitRefusal(input.text ?? null);
  const audioWithoutText = input.messageType === "audio" && !(input.text ?? "").trim();

  const state: ControlState = "waiting_human";
  const nextResponsible: NextResponsible = "human";

  await patchControl(db, input.conversationId, {
    state,
    next_responsible: nextResponsible,
    next_responsible_reason: closing
      ? "Cliente demonstrou intenção de fechar."
      : irritated
        ? "Cliente demonstrou incômodo: atenda pessoalmente."
        : "Cliente respondeu e espera retorno.",
    last_inbound_at: input.at,
    ...(audioWithoutText ? { audio_context_unknown: true } : {}),
    ...(closing ? { buying_stage: "closing" as const } : {}),
    ...(input.messageId ? { last_analyzed_message_id: input.messageId } : {}),
  });

  await db
    .from("scheduled_actions")
    .update({
      status: "stale",
      last_error: "new_customer_reply",
      decision_reason: "Cliente respondeu. A mensagem preparada perdeu o contexto.",
    })
    .eq("conversation_id", input.conversationId)
    .in("status", ["scheduled", "needs_approval", "blocked"])
    .not("smart_strategy", "is", null)
    .or("send_state.is.null,send_state.neq.uncertain");

  await refreshPressure(db, input.userId, input.conversationId);

  // Compromissos declarados pelo cliente.
  const { extractAndStoreCommitments } = await import("./commitments.server");
  const newCommitments = await extractAndStoreCommitments(db, {
    userId: input.userId,
    conversationId: input.conversationId,
    contactId: input.contactId ?? null,
    messageId: input.messageId ?? null,
    text: input.text ?? null,
    direction: "inbound",
  });

  // Debounce: mensagens em sequência levam a uma única reavaliação.
  const { data: smartRuns } = await db
    .from("followup_runs")
    .select(
      "id, status, smart_state, policy_key, stop_reason, next_contact_reason, followup_flows!inner(kind)",
    )
    .eq("conversation_id", input.conversationId)
    .in("status", ["active", "paused"])
    .eq("followup_flows.kind", "smart");
  const refusesPostQuote =
    (refused || /^\s*agora\s+n[ãa]o\b/i.test(input.text ?? "")) &&
    !closing &&
    !newCommitments.some(
      (item) => item.due_at || item.due_window_end || item.commitment_type === "date_review",
    );
  const runs = [];
  for (const run of smartRuns ?? []) {
    if (run.policy_key === POST_QUOTE_POLICY && refusesPostQuote) {
      const { error } = await db
        .from("followup_runs")
        .update({
          status: "stopped",
          smart_state: "completed",
          stopped_at: input.at,
          stop_reason: "post_quote_customer_declined",
          next_evaluation_at: null,
          next_contact_at: null,
          next_contact_reason: "Cliente preferiu encerrar o acompanhamento.",
          next_contact_responsible: "none",
        })
        .eq("id", run.id)
        .in("status", ["active", "paused"]);
      if (error) throw new Error(error.message);
      await db
        .from("scheduled_actions")
        .update({ status: "cancelled", last_error: "customer_declined" })
        .eq("flow_run_id", run.id)
        .in("status", ["scheduled", "needs_approval", "stale", "blocked"])
        .or("send_state.is.null,send_state.neq.uncertain");
      await writeAudit(db, input.userId, {
        action: "smart_refusal_detected",
        summary: "Cliente recusou e o pós-cotação foi encerrado.",
        entityType: "followup_run",
        entityId: run.id,
        actor: "system",
        metadata: { message_id: input.messageId ?? null },
      });
    } else if (!isPostQuoteManuallyPaused(run)) {
      runs.push(run);
    }
  }

  /* Saída do agente: preço, pergunta técnica, fechamento e incômodo são seus.
     Se a conversa já está com você, o agente segura até você responder. */
  try {
    const { detectPriceTalk, detectTechnicalQuestion } = await import("./handoff");
    const { holdForCustomer, markHandoff, pauseSmartRuns } = await import("./return.server");
    const price = detectPriceTalk(input.text ?? null);
    const technical = detectTechnicalQuestion(input.text ?? null);
    const kind = irritated
      ? "irritation"
      : closing
        ? "closing"
        : price
          ? "price"
          : technical
            ? "technical"
            : null;

    const current = await loadControl(db, input.conversationId);
    const hasSmart = (runs ?? []).length > 0;

    if (current?.owner === "human" && current.handoff_at) {
      if (kind) {
        await db
          .from("conversation_control")
          .update({ sensitive_since_handoff: true })
          .eq("conversation_id", input.conversationId);
      }
      await holdForCustomer(db, input.conversationId);
    } else if (kind && hasSmart && (price || technical) && !refused) {
      await pauseSmartRuns(
        db,
        input.conversationId,
        price ? "Cliente falou de preço: com você." : "Pergunta técnica do cliente: com você.",
      );
      await markHandoff(db, {
        conversationId: input.conversationId,
        kind,
        reason: price ? "Cliente falou de preço." : "Cliente fez uma pergunta técnica.",
        at: input.at,
      });
      await holdForCustomer(db, input.conversationId);
      await writeAudit(db, input.userId, {
        action: "smart_handoff",
        summary: price
          ? "Cliente falou de preço: o agente saiu e a conversa é sua."
          : "Pergunta técnica do cliente: o agente saiu e a conversa é sua.",
        entityType: "conversation",
        entityId: input.conversationId,
        actor: "system",
        severity: "warning",
        metadata: { kind },
      });
      return;
    } else if ((closing || irritated) && hasSmart) {
      await markHandoff(db, {
        conversationId: input.conversationId,
        kind: closing ? "closing" : "irritation",
        reason: closing ? "Cliente quer fechar." : "Cliente demonstrou incômodo.",
        at: input.at,
      });
      await holdForCustomer(db, input.conversationId);
    }
  } catch (error) {
    console.error("smart_customer_handoff_failed", error);
  }

  const criticalNow = closing || irritated || refused;
  const nextEval = new Date(Date.now() + (criticalNow ? 0 : 3 * 60_000)).toISOString();

  for (const run of runs ?? []) {
    await db
      .from("followup_runs")
      .update({
        // Recusa explícita não encerra o acompanhamento: entra na fase de
        // recuperação de objeção, que sempre passa pela sua aprovação.
        smart_state: closing
          ? "closing"
          : irritated
            ? "needs_human"
            : refused && run.policy_key !== POST_QUOTE_POLICY
              ? run.smart_state === "refusal_recovery" || run.smart_state === "declining"
                ? "declining"
                : "refusal_recovery"
              : "waiting_decision",
        next_evaluation_at: nextEval,
        ...(irritated || closing ? { status: "paused", paused_at: new Date().toISOString() } : {}),
      })
      .eq("id", run.id);
  }

  if (audioWithoutText) {
    await writeAudit(db, input.userId, {
      action: "smart_audio_context_unknown",
      summary: "Áudio recebido sem transcrição: decisões automáticas de risco ficam suspensas.",
      entityType: "conversation",
      entityId: input.conversationId,
      actor: "system",
      severity: "warning",
      metadata: { message_id: input.messageId ?? null },
    });
  }

  if (refused && !irritated && runs.some((run) => run.policy_key !== POST_QUOTE_POLICY)) {
    await writeAudit(db, input.userId, {
      action: "smart_refusal_detected",
      summary:
        "Cliente sinalizou desinteresse: o sistema vai propor uma pergunta para entender o motivo, com sua aprovação.",
      entityType: "conversation",
      entityId: input.conversationId,
      actor: "system",
      severity: "warning",
      metadata: { message_id: input.messageId ?? null },
    });
    await logEvent(db, input.userId, {
      event_type: "smart_refusal_detected",
      contact_id: input.contactId ?? null,
      metadata: { conversation_id: input.conversationId },
    });
  }

  if (closing || irritated) {
    await writeAudit(db, input.userId, {
      action: closing ? "smart_closing_detected" : "smart_irritation_detected",
      summary: closing
        ? "Sinal de fechamento detectado: acompanhamento genérico interrompido."
        : "Incômodo detectado: Smart Flow suspenso e entregue a você.",
      entityType: "conversation",
      entityId: input.conversationId,
      actor: "system",
      severity: closing ? "info" : "warning",
      metadata: {},
    });
  }
}

/* ------------------------------ transferências ---------------------------- */

export async function setOwner(
  db: Admin,
  userId: string,
  conversationId: string,
  owner: ControlOwner,
  reason: string,
): Promise<void> {
  await ensureControl(db, userId, conversationId);
  await patchControl(db, conversationId, {
    owner,
    state:
      owner === "human"
        ? "human_controlled"
        : owner === "ai"
          ? "ai_controlled"
          : "waiting_customer",
    decision_reason: reason,
  });
  await writeAudit(db, userId, {
    action: "smart_owner_changed",
    summary: `Controle da conversa alterado para ${owner === "human" ? "você" : owner === "ai" ? "automação" : "ninguém"}.`,
    entityType: "conversation",
    entityId: conversationId,
    metadata: { owner, reason },
  });
}
