import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { firstContactAt, nextSilenceContact, POST_QUOTE_POLICY } from "./post-quote-cadence";

type Db = SupabaseClient<Database>;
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

/** Adoção explícita de um run legado; nunca usa o nome do fluxo como evidência. */
export async function adoptLegacyPostQuoteRun(
  db: Db,
  input: {
    userId: string;
    contactId: string;
    opportunityId: string;
    run: LegacySmartRun;
    contextNote: string | null;
  },
) {
  const { run } = input;
  if (run.policy_key !== null || run.followup_flows.kind !== "smart")
    throw new Error("Este acompanhamento não é elegível para adoção da política atual.");
  if (run.opportunity_id !== input.opportunityId)
    throw new Error(
      "O acompanhamento existente pertence a outra oportunidade ou não permite vínculo seguro.",
    );
  if (!["active", "paused"].includes(run.status))
    throw new Error("Somente um acompanhamento ativo ou pausado pode ser adotado.");

  const { data: actions, error } = await db
    .from("scheduled_actions")
    .select("id,status,send_state,send_started_at")
    .eq("flow_run_id", run.id)
    .in("status", ["scheduled", "processing", "needs_approval", "blocked"]);
  if (error) throw new Error(error.message);
  if (
    (actions ?? []).some(
      (action) =>
        (action.send_state !== null && action.send_state !== "rejected") ||
        (action.status === "processing" && action.send_started_at),
    )
  )
    throw new Error(
      "Existe uma tentativa sem confirmação. Resolva-a antes de adotar a política atual.",
    );

  const now = new Date();
  const conservativeStart = firstContactAt(now);
  const cadence = nextSilenceContact({
    doneContacts: run.contacts_done,
    activatedAt: now,
    lastContactAt: run.last_contact_accepted_at ? new Date(run.last_contact_accepted_at) : null,
  });
  if (!cadence)
    throw new Error("Os oito contatos já foram concluídos; nenhum novo ciclo foi criado.");
  const nextAt = new Date(Math.max(conservativeStart.getTime(), cadence.at.getTime()));

  // Somente rascunhos sem tentativa são invalidados. Recibos e contatos aceitos
  // permanecem intactos; nada aqui chama o provedor ou aprova uma mensagem.
  const { error: staleError } = await db
    .from("scheduled_actions")
    .update({
      status: "stale",
      requires_approval: false,
      dispatch_approved_at: null,
      last_error: "post_quote_policy_adopted",
      decision_reason:
        "Texto legado invalidado na adoção; uma nova decisão usará o contexto atual.",
    })
    .eq("flow_run_id", run.id)
    .in("status", ["scheduled", "processing", "needs_approval", "blocked"])
    .or("send_state.is.null,send_state.eq.rejected");
  if (staleError) throw new Error(staleError.message);

  const active = run.status === "active";
  const { data: adopted, error: updateError } = await db
    .from("followup_runs")
    .update({
      policy_key: POST_QUOTE_POLICY,
      policy_version: 1,
      policy_activated_at: now.toISOString(),
      post_quote_context_note: input.contextNote ?? run.post_quote_context_note,
      smart_state: active ? "evaluating" : run.smart_state,
      next_evaluation_at: active ? now.toISOString() : null,
      next_contact_at: nextAt.toISOString(),
      next_contact_reason: active
        ? "Política atual adotada; próxima mensagem será reavaliada com o contexto disponível."
        : run.next_contact_reason,
      next_contact_responsible: active ? "system" : run.next_contact_responsible,
    })
    .eq("id", run.id)
    .eq("user_id", input.userId)
    .eq("status", run.status)
    .eq("updated_at", run.updated_at)
    .is("policy_key", null)
    .select("id")
    .maybeSingle();
  if (updateError) throw new Error(updateError.message);
  if (!adopted)
    throw new Error("O acompanhamento mudou. Atualize a ficha antes de adotar a política.");

  await db.from("automation_decisions").insert({
    user_id: input.userId,
    contact_id: input.contactId,
    conversation_id: run.conversation_id,
    opportunity_id: input.opportunityId,
    flow_run_id: run.id,
    decision: "allowed",
    reason: "Política pós-cotação adotada explicitamente sem reiniciar o acompanhamento.",
    rules: {
      explicit_activation: true,
      matching_open_opportunity: true,
      smart_flow: true,
      flow_name_used_as_evidence: false,
      conservative_next_contact_at: nextAt.toISOString(),
    },
    context: {
      previous_policy_key: null,
      run_status_preserved: run.status,
      contacts_done_preserved: run.contacts_done,
      force_approval_next_unchanged: true,
    },
  });

  return { runId: run.id, nextAt };
}
