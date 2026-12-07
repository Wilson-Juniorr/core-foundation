import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { DEFAULT_TIMEZONE, makeWindow, mergeWindows } from "@/lib/followup/time";
import { pendingCommitments } from "./commitments.server";
import { planPostQuoteActivation, type PostQuoteActivationPlan } from "./post-quote-activation";

type Db = SupabaseClient<Database>;

/** Carrega o mesmo snapshot de evidências para a previsão da ficha e a gravação. */
export async function loadPostQuoteActivationPlan(
  db: Db,
  userId: string,
  conversationId: string,
  activatedAt = new Date(),
  flowId?: string,
  ignoreCommitmentIds: readonly string[] = [],
): Promise<PostQuoteActivationPlan> {
  const [settingsResult, controlResult, allCommitments, lastInboundResult] = await Promise.all([
    db
      .from("user_settings")
      .select("timezone,send_window_start,send_window_end")
      .eq("user_id", userId)
      .maybeSingle(),
    db
      .from("conversation_control")
      .select("owner,handoff_kind,sensitive_since_handoff,last_human_message_at,last_inbound_at")
      .eq("conversation_id", conversationId)
      .maybeSingle(),
    pendingCommitments(db, conversationId),
    db
      .from("messages")
      .select("text_content")
      .eq("conversation_id", conversationId)
      .eq("direction", "inbound")
      .order("sent_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const commitments = allCommitments.filter((item) => !ignoreCommitmentIds.includes(item.id));
  if (settingsResult.error) throw new Error(settingsResult.error.message);
  if (controlResult.error) throw new Error(controlResult.error.message);
  if (lastInboundResult.error) throw new Error(lastInboundResult.error.message);

  let flow: { window_start: string | null; window_end: string | null } | null = null;
  if (flowId) {
    const { data, error } = await db
      .from("followup_flows")
      .select("window_start,window_end")
      .eq("id", flowId)
      .eq("user_id", userId)
      .single();
    if (error) throw new Error(error.message);
    flow = data;
  }

  const timezone = settingsResult.data?.timezone ?? DEFAULT_TIMEZONE;
  const window = mergeWindows(
    makeWindow(
      settingsResult.data?.send_window_start ?? "09:00",
      settingsResult.data?.send_window_end ?? "20:00",
    ),
    makeWindow(flow?.window_start ?? "09:00", flow?.window_end ?? "19:00"),
  );
  return planPostQuoteActivation({
    activatedAt,
    control: controlResult.data,
    commitments,
    lastInboundText: lastInboundResult.data?.text_content ?? null,
    window,
    timezone,
  });
}
