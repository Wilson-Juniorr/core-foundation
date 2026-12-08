import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import {
  chatIdFromPhone,
  isSendablePhone,
  normalizePhone,
  phoneVariants,
} from "@/lib/domain/phone";
import { waLog } from "./log.server";
import { getWhatsAppProvider } from "./provider.server";
import { loadCredentials, upsertConversation } from "./store.server";

type Admin = SupabaseClient<Database>;

export type ConversationSource =
  /** Já existia uma conversa vinculada ao cliente. */
  | "linked"
  /** Existia conversa local com o mesmo telefone — vinculada automaticamente. */
  | "matched_local"
  /** Conversa encontrada (e importada) no provedor. */
  | "imported"
  /** Nenhum histórico: conversa criada localmente para o primeiro envio. */
  | "created";

export type ConversationResolution = {
  conversationId: string;
  phoneNumber: string;
  source: ConversationSource;
};

export class ConversationResolutionError extends Error {
  constructor(
    message: string,
    public code:
      "no_phone" | "invalid_phone" | "not_configured" | "disconnected" | "contact_conflict",
  ) {
    super(message);
    this.name = "ConversationResolutionError";
  }
}

async function adminClient(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Admin;
}

async function linkContact(db: Admin, conversationId: string, contactId: string): Promise<void> {
  await db.from("conversations").update({ contact_id: contactId }).eq("id", conversationId);
  await db.from("messages").update({ contact_id: contactId }).eq("conversation_id", conversationId);
}

/**
 * Garante que exista uma conversa de WhatsApp para um cliente, mesmo quando ele
 * foi cadastrado manualmente e nunca conversou.
 *
 * Ordem: conversa já vinculada → conversa local com o mesmo telefone → conversa
 * no provedor (importada) → conversa local nova, pronta para o primeiro envio.
 * A duplicidade é impedida pelo índice único (conexão + telefone) e pela
 * releitura em caso de corrida dentro de `upsertConversation`.
 */
export async function ensureConversationForContact(
  userId: string,
  contactId: string,
  options?: { importHistory: boolean },
): Promise<ConversationResolution> {
  const db = await adminClient();

  const { data: contact, error } = await db
    .from("contacts")
    .select("id, name, phone")
    .eq("id", contactId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!contact) throw new ConversationResolutionError("Cliente não encontrado.", "no_phone");

  const phone = normalizePhone(contact.phone);
  if (!phone) {
    throw new ConversationResolutionError(
      "Este cliente não tem telefone cadastrado. Adicione o número para iniciar pelo WhatsApp.",
      "no_phone",
    );
  }
  if (!isSendablePhone(phone)) {
    throw new ConversationResolutionError(
      `O telefone ${contact.phone} não é válido para WhatsApp. Corrija o número com DDD.`,
      "invalid_phone",
    );
  }

  const { ensureConnection } = await import("./service.server");
  const connection = await ensureConnection(userId);
  if (!connection) {
    throw new ConversationResolutionError(
      "WhatsApp ainda não configurado. Conclua a conexão em Configurações.",
      "not_configured",
    );
  }

  // 1) Conversa já vinculada ao cliente.
  const { data: linked, error: linkedError } = await db
    .from("conversations")
    .select("id, phone_number, last_message_at")
    .eq("whatsapp_connection_id", connection.id)
    .eq("contact_id", contactId)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (linkedError) throw new Error(linkedError.message);
  if (linked && !linked.last_message_at) {
    // Conversa vinculada vazia não pode esconder a conversa real do mesmo número
    // (o WhatsApp costuma identificá-la sem o nono dígito).
    const { data: real, error: realError } = await db
      .from("conversations")
      .select("id")
      .eq("whatsapp_connection_id", connection.id)
      .in("phone_number", phoneVariants(phone))
      .is("contact_id", null)
      .not("last_message_at", "is", null)
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (realError) throw new Error(realError.message);
    if (real) {
      await linkContact(db, real.id, contactId);
      return { conversationId: real.id, phoneNumber: phone, source: "matched_local" };
    }
  }
  if (linked) {
    if (!linked.phone_number) {
      await db.from("conversations").update({ phone_number: phone }).eq("id", linked.id);
    }
    return { conversationId: linked.id, phoneNumber: phone, source: "linked" };
  }

  // 2) Conversa local com o mesmo telefone normalizado.
  const { data: byPhone, error: byPhoneError } = await db
    .from("conversations")
    .select("id,contact_id")
    .eq("whatsapp_connection_id", connection.id)
    .in("phone_number", phoneVariants(phone))
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (byPhoneError) throw new Error(byPhoneError.message);
  if (byPhone) {
    if (byPhone.contact_id && byPhone.contact_id !== contactId)
      throw new ConversationResolutionError(
        "Este telefone está vinculado a outro cliente. Confira o cadastro.",
        "contact_conflict",
      );
    await linkContact(db, byPhone.id, contactId);
    return { conversationId: byPhone.id, phoneNumber: phone, source: "matched_local" };
  }

  if (connection.status !== "connected") {
    throw new ConversationResolutionError(
      "WhatsApp desconectado. Reconecte em Configurações para iniciar uma conversa nova.",
      "disconnected",
    );
  }

  // 3) Histórico no provedor: importa sem duplicar.
  const creds = await loadCredentials(db, connection);
  const provider = await getWhatsAppProvider(connection.provider);

  if (creds && provider.findChatByPhone) {
    try {
      const chat = await provider.findChatByPhone(creds, { phoneNumber: phone });
      if (chat) {
        const conversation = await upsertConversation(db, {
          userId,
          connectionId: connection.id,
          externalChatId: chat.externalChatId,
          phoneNumber: phone,
          displayName: chat.displayName ?? contact.name,
        });
        if (conversation.contact_id && conversation.contact_id !== contactId)
          throw new ConversationResolutionError(
            "Esta conversa está vinculada a outro cliente. Confira o cadastro.",
            "contact_conflict",
          );
        if (conversation.contact_id !== contactId) {
          await linkContact(db, conversation.id, contactId);
        }

        if (options?.importHistory !== false) {
          // Importação do histórico é melhor-esforço: não bloqueia o follow-up.
          try {
            const { ingestMessage } = await import("./store.server");
            const history = await provider.fetchChatHistory(creds, {
              externalChatId: chat.externalChatId,
              limit: 30,
            });
            for (const message of history) {
              await ingestMessage(db, {
                userId,
                connectionId: connection.id,
                message,
                countUnread: false,
              });
            }
          } catch (historyError) {
            waLog.warn("history_import_failed", {
              reason: historyError instanceof Error ? historyError.name : "unknown",
            });
          }
        }

        return { conversationId: conversation.id, phoneNumber: phone, source: "imported" };
      }
    } catch (lookupError) {
      if (lookupError instanceof ConversationResolutionError) throw lookupError;
      waLog.warn("chat_lookup_failed", {
        reason: lookupError instanceof Error ? lookupError.name : "unknown",
      });
    }
  }

  // 4) Nenhuma conversa: cria localmente (outbound-first).
  const created = await upsertConversation(db, {
    userId,
    connectionId: connection.id,
    externalChatId: chatIdFromPhone(phone)!,
    phoneNumber: phone,
    displayName: contact.name,
  });
  if (created.contact_id && created.contact_id !== contactId)
    throw new ConversationResolutionError(
      "Esta conversa está vinculada a outro cliente. Confira o cadastro.",
      "contact_conflict",
    );
  if (created.contact_id !== contactId) {
    await linkContact(db, created.id, contactId);
  }

  waLog.info("conversation_created_outbound_first", { connection_id: connection.id });
  return { conversationId: created.id, phoneNumber: phone, source: "created" };
}
