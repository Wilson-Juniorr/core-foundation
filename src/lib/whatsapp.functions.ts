import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  contactIdSchema,
  conversationIdSchema,
  listConversationsSchema,
  provisionInstanceSchema,
  syncSchema,
  whatsappSettingsSchema,
} from "./whatsapp.schemas";
import type {
  ConversationDetail,
  ConversationListItem,
  SyncResult,
  WhatsAppConnection,
} from "./whatsapp/types";

export const getWhatsAppConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WhatsAppConnection | null> => {
    const { ensureConnection, presentConnection } = await import("./whatsapp/service.server");
    // Se o servidor já tem URL base e token no ambiente, a conexão é criada
    // na primeira visita — sem formulário.
    const connection = await ensureConnection(context.userId);
    if (!connection) return null;
    return presentConnection(connection);
  });

export const getWhatsAppOperationalStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadPrimaryConnection } = await import("./whatsapp/store.server");
    const connection = await loadPrimaryConnection(supabaseAdmin, context.userId);
    return connection?.status ?? null;
  });

export const saveWhatsAppSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => whatsappSettingsSchema.parse(input))
  .handler(async ({ data, context }): Promise<WhatsAppConnection> => {
    const { saveSettings } = await import("./whatsapp/service.server");
    return saveSettings(context.userId, data);
  });

export const provisionWhatsAppInstance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => provisionInstanceSchema.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<WhatsAppConnection> => {
    const { provisionInstance } = await import("./whatsapp/service.server");
    return provisionInstance(context.userId, data.instance_name);
  });

export const startWhatsAppSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<{ qrCode: string | null; connection: WhatsAppConnection }> => {
      const { startSession } = await import("./whatsapp/service.server");
      return startSession(context.userId);
    },
  );

export const refreshWhatsAppStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WhatsAppConnection> => {
    const { refreshStatus } = await import("./whatsapp/service.server");
    return refreshStatus(context.userId);
  });

export const disconnectWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WhatsAppConnection> => {
    const { disconnect } = await import("./whatsapp/service.server");
    return disconnect(context.userId);
  });

export const syncWhatsAppHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => syncSchema.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<SyncResult> => {
    const { syncHistory } = await import("./whatsapp/service.server");
    return syncHistory(context.userId, data);
  });

export const listConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listConversationsSchema.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<ConversationListItem[]> => {
    const { mapConversation } = await import("./whatsapp/service.server");

    let query = context.supabase
      .from("conversations")
      .select("*, contacts(name)")
      .eq("is_archived", false)
      // Só conversas de clientes cadastrados: as pessoais do mesmo número não entram na operação.
      .not("contact_id", "is", null)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(1000);

    if (data.search) {
      const term = `%${data.search}%`;
      const { phoneSearchDigits } = await import("./domain/phone");
      // Telefone digitado com parênteses, traço ou nono dígito acha a mesma conversa.
      const phones = /^[\d\s()+.\-/]+$/.test(data.search.trim())
        ? phoneSearchDigits(data.search).map((value) => `phone_number.ilike.%${value}%`)
        : [];
      query = query.or(
        [`display_name.ilike.${term}`, `phone_number.ilike.${term}`, ...phones].join(","),
      );
    }

    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return rows.map(mapConversation);
  });

export const getConversation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => conversationIdSchema.parse(input))
  .handler(async ({ data, context }): Promise<ConversationDetail> => {
    const { loadConversationDetail } = await import("./whatsapp/service.server");
    return loadConversationDetail(context.supabase, data.conversationId);
  });

export const getContactConversation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => contactIdSchema.parse(input))
  .handler(async ({ data, context }): Promise<ConversationListItem | null> => {
    const { mapConversation } = await import("./whatsapp/service.server");
    const { data: row, error } = await context.supabase
      .from("conversations")
      .select("*, contacts(name)")
      .eq("contact_id", data.contactId)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row ? mapConversation(row) : null;
  });
