import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { writeAudit } from "@/lib/audit/log.server";

type Admin = SupabaseClient<Database>;
type RecoverableStatus = "scheduled" | "processing" | "needs_approval" | "blocked";

const RECOVERY_AGE_MS = 24 * 60 * 60_000;

// Whitelist, not a blacklist: an unknown/accepted transport must be reconciled.
const UNSENT_TRANSPORT = "send_state.is.null,send_state.eq.rejected";

/**
 * Invalida textos antigos para que sejam gerados de novo com o contexto e a
 * política atuais. Não aprova, não reenvia e não reativa pausas manuais.
 */
export async function recoverStaleSmartActions(
  db: Admin,
  limit = 5,
  now = new Date(),
): Promise<{ recovered: number; skipped_uncertain: number }> {
  const cutoff = new Date(now.getTime() - RECOVERY_AGE_MS).toISOString();
  const { data, error } = await db
    .from("scheduled_actions")
    .select(
      "id,user_id,conversation_id,contact_id,opportunity_id,flow_run_id,status,send_state,send_started_at,message_id,executed_at,updated_at,followup_runs!inner(id,status,policy_key)",
    )
    .in("status", ["scheduled", "processing", "needs_approval", "blocked"])
    .not("smart_strategy", "is", null)
    .eq("followup_runs.status", "active")
    // Filter BEFORE LIMIT: unsafe attempts cannot starve eligible drafts.
    .or(UNSENT_TRANSPORT)
    .is("send_started_at", null)
    .is("message_id", null)
    .is("executed_at", null)
    .lt("updated_at", cutoff)
    .order("updated_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  let recovered = 0;
  let skippedUncertain = 0;
  for (const action of data ?? []) {
    // Qualquer indício de tentativa sem recibo exige reconciliação, nunca retry.
    if (!isProvenUnsent(action)) {
      skippedUncertain += 1;
      continue;
    }

    const previousStatus = action.status as RecoverableStatus;
    const { data: invalidated, error: staleError } = await db
      .from("scheduled_actions")
      .update({
        status: "stale",
        requires_approval: false,
        dispatch_approved_at: null,
        last_error: "recovery_reevaluate",
        decision_reason:
          "Pendência antiga invalidada; o contexto atual será reavaliado antes de uma nova mensagem.",
      })
      .eq("id", action.id)
      .eq("status", previousStatus)
      .eq("updated_at", action.updated_at)
      // Recheck transport under the action row lock used by dispatch. A
      // dispatcher that wins the race makes this UPDATE affect zero rows.
      .or(UNSENT_TRANSPORT)
      .is("send_started_at", null)
      .is("message_id", null)
      .is("executed_at", null)
      .select("id")
      .maybeSingle();
    if (staleError) throw new Error(staleError.message);
    if (!invalidated || !action.flow_run_id) continue;

    // Pequeno escalonamento evita uma rajada de avaliações atrasadas. A data
    // de compromisso do run não é alterada; o motor aplica as travas atuais.
    const evaluateAt = new Date(now.getTime() + recovered * 2 * 60_000).toISOString();
    const { error: runError } = await db
      .from("followup_runs")
      .update({
        smart_state: "evaluating",
        next_evaluation_at: evaluateAt,
        next_contact_reason: "Pendência antiga descartada; reavaliação com o contexto atual.",
        next_contact_responsible: "system",
      })
      .eq("id", action.flow_run_id)
      .eq("status", "active");
    if (runError) throw new Error(runError.message);

    await writeAudit(db, action.user_id, {
      action: "smart_action_stale",
      summary:
        "Pendência antiga invalidada para nova análise; nenhum texto antigo foi aprovado ou enviado.",
      entityType: "scheduled_action",
      entityId: action.id,
      actor: "system",
      metadata: { previous_status: previousStatus, flow_run_id: action.flow_run_id },
    });
    recovered += 1;
  }
  return { recovered, skipped_uncertain: skippedUncertain };
}

/** Repara estados órfãos ativos sem ação pendente, sem fabricar aprovação ou reativar pausa. */
export async function recoverOrphanSmartApprovals(
  db: Admin,
  limit = 5,
  now = new Date(),
): Promise<{ recovered: number }> {
  const { data: runs, error } = await db
    .from("followup_runs")
    .select("id,user_id,status,smart_state,next_evaluation_at,followup_flows!inner(kind)")
    .eq("status", "active")
    .or("smart_state.eq.waiting_approval,next_evaluation_at.is.null")
    .eq("followup_flows.kind", "smart")
    .order("updated_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  let recovered = 0;
  for (const [index, run] of (runs ?? []).entries()) {
    const { data: pending, error: pendingError } = await db
      .from("scheduled_actions")
      .select("id,status,send_state,send_started_at,message_id,executed_at")
      .eq("flow_run_id", run.id);
    if (pendingError) throw new Error(pendingError.message);
    // A failed/cancelled/stale row can still contain an unresolved send. Do
    // not turn that run into an orphan eligible for a fresh contact.
    if (
      (pending ?? []).some(
        (action) =>
          ["scheduled", "processing", "needs_approval", "blocked"].includes(action.status) ||
          (!isProvenUnsent(action) &&
            !(
              action.status === "sent" &&
              action.send_state === "accepted" &&
              action.message_id &&
              action.executed_at
            )),
      )
    )
      continue;

    const { data: updated, error: updateError } = await db
      .from("followup_runs")
      .update({
        smart_state: "evaluating",
        next_evaluation_at: new Date(now.getTime() + index * 2 * 60_000).toISOString(),
        next_contact_reason:
          run.smart_state === "waiting_approval"
            ? "Estado de aprovação sem mensagem pendente; o contexto será reavaliado antes de uma nova decisão."
            : "Ciclo ativo sem avaliação; o contexto será verificado antes de uma nova decisão.",
        next_contact_responsible: "system",
      })
      .eq("id", run.id)
      .eq("status", "active")
      .or("smart_state.eq.waiting_approval,next_evaluation_at.is.null")
      .select("id")
      .maybeSingle();
    if (updateError) throw new Error(updateError.message);
    if (!updated) continue;

    await writeAudit(db, run.user_id, {
      action: "smart_action_stale",
      summary: "Estado órfão reparado; nenhuma mensagem foi aprovada ou enviada.",
      entityType: "followup_run",
      entityId: run.id,
      actor: "system",
    });
    recovered += 1;
  }
  return { recovered };
}

function isProvenUnsent(action: {
  send_state: string | null;
  send_started_at: string | null;
  message_id: string | null;
  executed_at: string | null;
}) {
  return (
    (action.send_state === null || action.send_state === "rejected") &&
    action.send_started_at === null &&
    action.message_id === null &&
    action.executed_at === null
  );
}
