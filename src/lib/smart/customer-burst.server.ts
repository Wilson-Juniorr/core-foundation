import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { customerBurstText } from "./handoff";
import { getMediaContext, messageMediaStatus } from "@/lib/whatsapp/message-context";

/** Respostas seguidas do cliente desde a última mensagem enviada, lidas em conjunto. */
export async function loadCustomerBurstText(
  db: SupabaseClient<Database>,
  conversationId: string,
): Promise<string | null> {
  const { data, error } = await db
    .from("messages")
    .select("direction,text_content,message_type,metadata,media_mime_type,media_filename")
    .eq("conversation_id", conversationId)
    .order("sent_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(12);
  if (error) throw new Error(error.message);
  return customerBurstText(
    (data ?? []).map((message) => {
      const status = messageMediaStatus(message);
      const caption = message.text_content?.trim() || null;
      const extracted = status === "ready" ? getMediaContext(message.metadata)?.text?.trim() : null;
      return {
        direction: message.direction,
        // Rótulos de leitura são apresentação, não palavras do cliente. A
        // transcrição integral é a evidência; legendas não substituem mídia ilegível.
        text_content:
          status === null || status === "ready"
            ? [caption, extracted && extracted !== caption ? extracted : null]
                .filter(Boolean)
                .join("\n") || null
            : null,
      };
    }),
  );
}
