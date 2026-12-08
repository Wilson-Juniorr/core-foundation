import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizePhone, phoneVariants } from "@/lib/domain/phone";
import type { Database } from "@/integrations/supabase/types";
import type {
  AutomationPolicySettings,
  ContactPreferences,
  PolicyEvaluation,
  PolicyRuleResult,
} from "./types";
import { DEFAULT_POLICY } from "./policy.defaults";
import { POLICY_RULE_LABELS } from "./types";

type Admin = SupabaseClient<Database>;

export { DEFAULT_POLICY } from "./policy.defaults";

/** Reavaliação da parada de emergência: nada é perdido, apenas adiado. */
const EMERGENCY_RETRY_MINUTES = 30;

export async function loadPolicySettings(
  db: Admin,
  userId: string,
): Promise<AutomationPolicySettings> {
  const { data, error } = await db
    .from("user_settings")
    .select(
      "automation_paused, automation_paused_at, test_mode, test_mode_phone, test_mode_allowlist, require_approval_all, conversation_cooldown_minutes, manual_message_cooldown_minutes, active_conversation_minutes, max_automations_per_day, max_flow_automations_per_day, confidence_auto_min, confidence_approval_min",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new Error("Não foi possível verificar as regras de automação.");
  if (!data) return { ...DEFAULT_POLICY };

  return {
    automation_paused: data.automation_paused ?? DEFAULT_POLICY.automation_paused,
    automation_paused_at: data.automation_paused_at ?? null,
    test_mode: data.test_mode ?? DEFAULT_POLICY.test_mode,
    test_mode_phone: data.test_mode_phone ?? null,
    test_mode_allowlist: data.test_mode_allowlist ?? [],
    require_approval_all: data.require_approval_all ?? false,
    conversation_cooldown_minutes:
      data.conversation_cooldown_minutes ?? DEFAULT_POLICY.conversation_cooldown_minutes,
    manual_message_cooldown_minutes:
      data.manual_message_cooldown_minutes ?? DEFAULT_POLICY.manual_message_cooldown_minutes,
    active_conversation_minutes:
      data.active_conversation_minutes ?? DEFAULT_POLICY.active_conversation_minutes,
    max_automations_per_day: data.max_automations_per_day ?? DEFAULT_POLICY.max_automations_per_day,
    max_flow_automations_per_day:
      data.max_flow_automations_per_day ?? DEFAULT_POLICY.max_flow_automations_per_day,
    confidence_auto_min: Number(data.confidence_auto_min ?? DEFAULT_POLICY.confidence_auto_min),
    confidence_approval_min: Number(
      data.confidence_approval_min ?? DEFAULT_POLICY.confidence_approval_min,
    ),
  };
}

export async function loadContactPreferences(
  db: Admin,
  contactId: string,
): Promise<ContactPreferences | null> {
  const { data } = await db
    .from("contact_preferences")
    .select(
      "contact_id, automation_allowed, whatsapp_allowed, do_not_contact, do_not_contact_reason, do_not_contact_source, contact_not_before, max_automations_per_day",
    )
    .eq("contact_id", contactId)
    .maybeSingle();
  return data ?? null;
}

export interface PolicyRequest {
  userId: string;
  conversationId: string;
  contactId: string | null;
  flowId?: string | null;
  flowRunId?: string | null;
  /** Ignora as regras de silêncio (ex.: primeira etapa disparada manualmente). */
  ignoreCooldown?: boolean;
  now?: Date;
}

function pass(rule: string, detail?: string): PolicyRuleResult {
  return {
    rule,
    label: POLICY_RULE_LABELS[rule] ?? rule,
    passed: true,
    ...(detail ? { detail } : {}),
  };
}

function fail(rule: string, detail: string): PolicyRuleResult {
  return { rule, label: POLICY_RULE_LABELS[rule] ?? rule, passed: false, detail };
}

function minutesAgo(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

function inMinutes(now: Date, minutes: number): string {
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

/**
 * Adiamento ancorado no evento que causou o bloqueio (última mensagem, último
 * envio automático), e não em `now`. Sem essa âncora, cada passagem do executor
 * empurrava a ação por um novo período inteiro, adiando-a indefinidamente.
 */
function untilAfter(now: Date, anchorIso: string | null | undefined, minutes: number): string {
  const anchor = anchorIso ? new Date(anchorIso).getTime() : Number.NaN;
  const target = Number.isNaN(anchor)
    ? now.getTime() + minutes * 60_000
    : anchor + minutes * 60_000;
  // Nunca no passado: o executor precisa de um instante futuro para reagendar.
  return new Date(Math.max(target, now.getTime() + 60_000)).toISOString();
}

/**
 * Modo teste com lista de liberação: números marcados como teste recebem de
 * verdade (para validar ponta a ponta), qualquer outro número é apenas simulado.
 */
async function isTestAllowlisted(
  db: Admin,
  settings: AutomationPolicySettings,
  conversationId: string,
): Promise<boolean> {
  const allowlist = [
    ...(settings.test_mode_allowlist ?? []),
    ...(settings.test_mode_phone ? [settings.test_mode_phone] : []),
  ]
    .map((value) => normalizePhone(value))
    .filter((value) => value && /^\+\d{10,15}$/.test(value));
  if (allowlist.length === 0) return false;

  const { data } = await db
    .from("conversations")
    .select("phone_number")
    .eq("id", conversationId)
    .maybeSingle();
  // O número de teste pode estar salvo com o nono dígito e a conversa sem ele.
  return phoneVariants(data?.phone_number).some((target) => allowlist.includes(target));
}

/**
 * Orquestrador: decide se uma automação pode sair agora. Cada regra é
 * registrada, independentemente do resultado, para que a decisão seja
 * explicável depois.
 */
export async function evaluatePolicy(
  db: Admin,
  settings: AutomationPolicySettings,
  request: PolicyRequest,
): Promise<PolicyEvaluation> {
  const now = request.now ?? new Date();
  const rules: PolicyRuleResult[] = [];

  const block = (
    rule: string,
    detail: string,
    decision: PolicyEvaluation["decision"],
    deferUntil: string | null,
  ): PolicyEvaluation => {
    rules.push(fail(rule, detail));
    return { decision, blockedBy: rule, reason: detail, rules, deferUntil };
  };

  // 1. Parada de emergência global.
  if (settings.automation_paused) {
    return block(
      "emergency_stop",
      "Todas as automações estão pausadas pela parada de emergência.",
      "deferred",
      inMinutes(now, EMERGENCY_RETRY_MINUTES),
    );
  }
  rules.push(pass("emergency_stop"));

  // 2. Preferências do contato (opt-out tem prioridade sobre qualquer fluxo).
  const preferences = request.contactId
    ? await loadContactPreferences(db, request.contactId)
    : null;

  if (preferences?.do_not_contact) {
    return block(
      "contact_opt_out",
      preferences.do_not_contact_reason
        ? `Cliente pediu para não receber mensagens: ${preferences.do_not_contact_reason}`
        : "Cliente pediu para não receber mensagens.",
      "blocked",
      null,
    );
  }
  rules.push(pass("contact_opt_out"));

  if (preferences && !preferences.automation_allowed) {
    return block(
      "contact_automation_blocked",
      "As automações estão desligadas para este cliente.",
      "blocked",
      null,
    );
  }
  rules.push(pass("contact_automation_blocked"));

  if (preferences && !preferences.whatsapp_allowed) {
    return block(
      "contact_whatsapp_blocked",
      "O envio por WhatsApp está bloqueado para este cliente.",
      "blocked",
      null,
    );
  }
  rules.push(pass("contact_whatsapp_blocked"));

  if (preferences?.contact_not_before && preferences.contact_not_before > now.toISOString()) {
    return block(
      "contact_not_before",
      "O cliente pediu para ser contatado apenas mais adiante.",
      "deferred",
      preferences.contact_not_before,
    );
  }
  rules.push(pass("contact_not_before"));

  // 3. Item de atenção que exige intervenção humana.
  if (request.contactId) {
    const { data: handoff } = await db
      .from("attention_items")
      .select("id, title")
      .eq("user_id", request.userId)
      .eq("contact_id", request.contactId)
      .eq("status", "open")
      .eq("blocks_automation", true)
      .limit(1)
      .maybeSingle();
    if (handoff) {
      return block(
        "human_handoff",
        `Existe um item aguardando você: ${handoff.title}`,
        "handoff",
        null,
      );
    }
  }
  rules.push(pass("human_handoff"));

  if (request.ignoreCooldown) {
    rules.push(pass("active_conversation", "Silêncio inteligente ignorado nesta etapa"));
    return {
      decision: settings.test_mode ? "simulated" : "allowed",
      blockedBy: null,
      reason: settings.test_mode
        ? "Modo teste: envio simulado."
        : "Todas as políticas foram atendidas.",
      rules,
      deferUntil: null,
    };
  }

  // 4. Silêncio inteligente: conversa acontecendo agora.
  const activeSince = minutesAgo(now, settings.active_conversation_minutes);
  const { data: liveInbound } = await db
    .from("messages")
    .select("id, sent_at")
    .eq("conversation_id", request.conversationId)
    .eq("direction", "inbound")
    .gte("sent_at", activeSince)
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (liveInbound) {
    return block(
      "active_conversation",
      "O cliente está conversando agora; a automação não interrompe.",
      "deferred",
      // Ancorado na última mensagem do cliente: o adiamento não cresce a cada
      // verificação do executor.
      untilAfter(now, liveInbound.sent_at, settings.active_conversation_minutes),
    );
  }
  rules.push(pass("active_conversation"));

  // 5. Resposta manual recente do vendedor.
  const manualSince = minutesAgo(now, settings.manual_message_cooldown_minutes);
  const { data: manual } = await db
    .from("messages")
    .select("id, sent_at, status, metadata")
    .eq("conversation_id", request.conversationId)
    .eq("direction", "outbound")
    .gte("sent_at", manualSince)
    .order("sent_at", { ascending: false })
    .limit(20);
  const manualHuman = (manual ?? []).find((row) => {
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    // Mensagens da própria automação não são "conversa do vendedor", e uma
    // mensagem que falhou nunca chegou ao cliente.
    if (meta["source"] === "automation") return false;
    return row.status !== "failed";
  });
  if (manualHuman) {
    return block(
      "manual_reply_cooldown",
      "Você já falou com este cliente há pouco tempo.",
      "deferred",
      untilAfter(now, manualHuman.sent_at, settings.manual_message_cooldown_minutes),
    );
  }
  rules.push(pass("manual_reply_cooldown"));

  // 6. Intervalo mínimo entre automações na mesma conversa.
  const { continuesCurrentTouch, countTouches } = await import("@/lib/automation/touches");
  const dayStart = minutesAgo(now, 24 * 60);
  const { data: runSentRows } = request.flowRunId
    ? await db
        .from("scheduled_actions")
        .select("executed_at")
        .eq("flow_run_id", request.flowRunId)
        .eq("status", "sent")
        .gte("executed_at", dayStart)
    : { data: [] as { executed_at: string | null }[] };
  const runSentAt = (runSentRows ?? [])
    .map((row) => row.executed_at)
    .filter((value): value is string => Boolean(value));
  // Continuação de uma mensagem do mesmo fluxo (ex.: 1 minuto depois):
  // faz parte do mesmo toque e não espera o intervalo entre automações.
  const isContinuation = continuesCurrentTouch(runSentAt, now);

  const cooldownSince = minutesAgo(now, settings.conversation_cooldown_minutes);
  const { data: recentAutomation } = isContinuation
    ? { data: null }
    : await db
        .from("scheduled_actions")
        .select("id, executed_at")
        .eq("conversation_id", request.conversationId)
        .eq("status", "sent")
        .gte("executed_at", cooldownSince)
        .order("executed_at", { ascending: false })
        .limit(1)
        .maybeSingle();
  if (recentAutomation) {
    return block(
      "conversation_cooldown",
      "Uma automação já foi enviada nesta conversa há pouco tempo.",
      "deferred",
      untilAfter(now, recentAutomation.executed_at, settings.conversation_cooldown_minutes),
    );
  }
  rules.push(
    pass(
      "conversation_cooldown",
      isContinuation ? "Continuação da mensagem anterior (mesmo toque)" : undefined,
    ),
  );

  // 7. Limites diários (contato e fluxo), contados em toques: mensagem e sua
  // continuação contam como um só contato com o cliente.
  if (!isContinuation) {
    const contactCap = preferences?.max_automations_per_day ?? settings.max_automations_per_day;
    const { data: contactSentRows } = await db
      .from("scheduled_actions")
      .select("executed_at")
      .eq("conversation_id", request.conversationId)
      .eq("status", "sent")
      .gte("executed_at", dayStart)
      .limit(200);
    const contactTouches = countTouches(
      (contactSentRows ?? [])
        .map((row) => row.executed_at)
        .filter((value): value is string => Boolean(value)),
    );
    if (contactTouches >= contactCap) {
      return block(
        "daily_contact_cap",
        `Limite de ${contactCap} automações por dia para este cliente já foi atingido.`,
        "deferred",
        inMinutes(now, 12 * 60),
      );
    }
    rules.push(pass("daily_contact_cap", `${contactTouches}/${contactCap} hoje`));

    if (request.flowRunId) {
      const flowTouches = countTouches(runSentAt);
      if (flowTouches >= settings.max_flow_automations_per_day) {
        return block(
          "daily_flow_cap",
          `Limite de ${settings.max_flow_automations_per_day} etapas por dia neste fluxo já foi atingido.`,
          "deferred",
          inMinutes(now, 12 * 60),
        );
      }
      rules.push(
        pass("daily_flow_cap", `${flowTouches}/${settings.max_flow_automations_per_day} hoje`),
      );
    } else {
      rules.push(pass("daily_flow_cap"));
    }
  } else {
    rules.push(pass("daily_contact_cap", "Continuação do mesmo toque"));
    rules.push(pass("daily_flow_cap", "Continuação do mesmo toque"));
  }

  // 8. Modo teste: nada sai para o cliente, exceto números da lista de teste.
  if (settings.test_mode) {
    const allowed = await isTestAllowlisted(db, settings, request.conversationId);
    if (!allowed) {
      rules.push(fail("test_mode", "Modo teste ativo: a mensagem foi registrada, não enviada."));
      return {
        decision: "simulated",
        blockedBy: "test_mode",
        reason: "Modo teste ativo: a mensagem foi registrada, não enviada.",
        rules,
        deferUntil: null,
      };
    }
    rules.push(pass("test_mode", "Número liberado na lista de teste."));
  } else {
    rules.push(pass("test_mode"));
  }

  return {
    decision: "allowed",
    blockedBy: null,
    reason: "Todas as políticas foram atendidas.",
    rules,
    deferUntil: null,
  };
}
