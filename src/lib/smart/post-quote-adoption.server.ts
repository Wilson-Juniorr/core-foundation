import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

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
