import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { POST_QUOTE_NOTE_MAX, POST_QUOTE_NOTE_MIN } from "./smart/post-quote-history";
const contactSchema = z.object({ contactId: z.string().uuid() });
type ActivationPlanDTO = {
  at: string;
  reason: string;
  responsible: "human" | "system";
  status: "active" | "paused";
  smartState: "evaluating" | "human_active" | "needs_human";
  returnMode: "auto" | "confirm" | "hold";
  returnReason: string;
  activationFloorAt: string;
  humanCooldownAt: string | null;
  customerCommitmentAt: string | null;
};
export const postQuoteViewFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(contactSchema.parse)
  .handler(async ({ context, data }) => {
    const { data: run, error } = await context.supabase
      .from("followup_runs")
      .select("*")
      .eq("user_id", context.userId)
      .eq("contact_id", data.contactId)
      .eq("policy_key", "post_quote_v1")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const { data: actions } = run
      ? await context.supabase
          .from("scheduled_actions")
          .select(
            "id,status,scheduled_for,content,last_error,send_state,decision_reason,send_started_at",
          )
          .eq("flow_run_id", run.id)
          .in("status", ["scheduled", "blocked", "needs_approval", "processing"])
          .order("scheduled_for")
          .limit(1)
      : { data: [] };
    const { data: reviews } = run
      ? await context.supabase
          .from("commitments")
          .select("id,description,created_at")
          .eq("conversation_id", run.conversation_id)
          .eq("commitment_type", "date_review")
          .eq("status", "pending")
      : { data: [] };
    const live = run && ["active", "paused"].includes(run.status);
    let activationPlan: ActivationPlanDTO | null = null;
    let activationPlanError: string | null = null;
    if (!live) {
      const conversationId =
        run?.conversation_id ??
        (
          await context.supabase
            .from("conversations")
            .select("id")
            .eq("contact_id", data.contactId)
            .eq("user_id", context.userId)
            .order("last_message_at", { ascending: false, nullsFirst: false })
            .limit(1)
            .maybeSingle()
        ).data?.id;
      if (conversationId) {
        try {
          const { loadPostQuoteActivationPlan } =
            await import("./smart/post-quote-activation.server");
          const plan = await loadPostQuoteActivationPlan(
            context.supabase,
            context.userId,
            conversationId,
          );
          activationPlan = {
            at: plan.at.toISOString(),
            reason: plan.reason,
            responsible: plan.responsible,
            status: plan.status,
            smartState: plan.smartState,
            returnMode: plan.returnMode,
            returnReason: plan.returnReason,
            activationFloorAt: plan.activationFloorAt.toISOString(),
            humanCooldownAt: plan.humanCooldownAt?.toISOString() ?? null,
            customerCommitmentAt: plan.customerCommitmentAt?.toISOString() ?? null,
          };
        } catch (error) {
          activationPlanError =
            error instanceof Error
              ? error.message
              : "Não foi possível calcular o primeiro retorno.";
        }
      }
    }
    let waitSource: import("./smart/post-quote-adoption.server").CustomerWaitSource | null = null;
    if (run && live) {
      const { loadCustomerWaitSource } = await import("./smart/post-quote-adoption.server");
      waitSource = await loadCustomerWaitSource(
        context.supabase,
        context.userId,
        run.conversation_id,
      );
    }
    return {
      run,
      waitSource,
      action: actions?.[0] ?? null,
      reviews: reviews ?? [],
      activationPlan,
      activationPlanError,
    };
  });
export const activatePostQuoteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    contactSchema.extend({
      opportunityId: z.string().uuid(),
      contextNote: z.string().trim().min(POST_QUOTE_NOTE_MIN).max(POST_QUOTE_NOTE_MAX).optional(),
      recoverRunId: z.string().uuid().optional(),
      lookupOnly: z.boolean().optional(),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    const { data: contact } = await context.supabase
      .from("contacts")
      .select("id")
      .eq("id", data.contactId)
      .eq("user_id", context.userId)
      .single();
    if (!contact) throw new Error("Cliente não encontrado.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { activatePostQuote } = await import("./smart/post-quote-runtime.server");
    return activatePostQuote(
      supabaseAdmin,
      context.userId,
      data.contactId,
      data.opportunityId,
      data,
    );
  });
export const controlPostQuoteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      runId: z.string().uuid(),
      command: z.enum(["pause", "resume", "reschedule", "end"]),
      at: z.string().datetime().optional(),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    const { data: run } = await context.supabase
      .from("followup_runs")
      .select("id")
      .eq("id", data.runId)
      .eq("user_id", context.userId)
      .single();
    if (!run) throw new Error("Acompanhamento não encontrado.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { controlPostQuote } = await import("./smart/post-quote-runtime.server");
    await controlPostQuote(supabaseAdmin, context.userId, data);
    return { ok: true };
  });
export const resolvePostQuoteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("uncertain"),
        actionId: z.string().uuid(),
        outcome: z.enum(["delivered", "not_delivered"]),
        evidence: z.string().max(500),
      }),
      z.object({
        kind: z.literal("date_review"),
        commitmentId: z.string().uuid(),
        note: z.string().max(500),
      }),
    ]).parse,
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const runtime = await import("./smart/post-quote-runtime.server");
    if (data.kind === "uncertain") {
      const { data: own } = await context.supabase
        .from("scheduled_actions")
        .select("id")
        .eq("id", data.actionId)
        .eq("user_id", context.userId)
        .single();
      if (!own) throw new Error("Tentativa não encontrada.");
      await runtime.resolveUncertainSend(supabaseAdmin, context.userId, data);
    } else {
      await runtime.resolveDateReview(supabaseAdmin, context.userId, data);
    }
    return { ok: true };
  });

/** Conferência dos acompanhamentos que ainda rodam no agente antigo (somente leitura). */
export const listLegacyAdoptionFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { listLegacyAdoptionCandidates } = await import("./smart/post-quote-adoption.server");
    const [candidates, stages] = await Promise.all([
      listLegacyAdoptionCandidates(supabaseAdmin, context.userId),
      context.supabase
        .from("pipeline_stages")
        .select("id, name")
        .eq("user_id", context.userId)
        .eq("is_active", true)
        .order("position", { ascending: true }),
    ]);
    if (stages.error) throw new Error(stages.error.message);
    return { candidates, stages: stages.data ?? [] };
  });

/** Troca um ciclo confirmado para o ritmo do pós-cotação. Nunca envia. */
export const adoptLegacyRunFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      runId: z.string().uuid(),
      opportunityId: z.string().uuid().nullable(),
      stageId: z.string().uuid().nullable(),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { adoptLegacyRunToPostQuote } = await import("./smart/post-quote-adoption.server");
    try {
      const result = await adoptLegacyRunToPostQuote(supabaseAdmin, context.userId, data);
      return { ok: true as const, ...result };
    } catch (error) {
      return {
        ok: false as const,
        error:
          error instanceof Error ? error.message : "Não foi possível trocar. Nada foi alterado.",
      };
    }
  });

/** O consultor confere se uma espera lida na conversa era mesmo um pedido de retorno. */
export const reviewCustomerWaitFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      commitmentId: z.string().uuid(),
      verdict: z.enum(["correct", "not_a_request"]),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { reviewCustomerWait } = await import("./smart/post-quote-adoption.server");
    return reviewCustomerWait(supabaseAdmin, context.userId, data);
  });
