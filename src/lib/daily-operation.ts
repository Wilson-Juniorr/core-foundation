import type { Contact, ContactSignal, OpportunityWithRelations } from "./crm.types";
import type { AttentionItem } from "./attention/types";
import type { ConversationListItem } from "./whatsapp/types";
import { postQuoteOperationalView } from "./smart/post-quote-view";

export type DailyRow = {
  id: string;
  contactId: string;
  name: string;
  conversationId: string | null;
  situation: string;
  objective: string;
  at: string | null;
  responsible: string;
  reason: string;
  action: string;
  overdue: boolean;
};
export type DailyQueues = { needsYou: DailyRow[]; today: DailyRow[]; automatic: DailyRow[] };
const spDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(date);

/** Presentation only: never changes runs, approvals, tasks or transport state. */
export function dailyOperation(input: {
  contacts: Contact[];
  signals: ContactSignal[];
  opportunities: OpportunityWithRelations[];
  attention: AttentionItem[];
  conversations: ConversationListItem[];
  now: Date;
}): DailyQueues {
  const queues: DailyQueues = { needsYou: [], today: [], automatic: [] };
  const signals = new Map(input.signals.map((s) => [s.contact_id, s]));
  const conversations = new Map(input.conversations.map((c) => [c.contact_id, c.id]));
  for (const contact of input.contacts.filter((c) => !c.is_archived)) {
    const signal = signals.get(contact.id);
    const operational = postQuoteOperationalView(signal?.post_quote);
    const alerts = input.attention.filter(
      (a) => a.contact_id === contact.id && a.status === "open",
    );
    const alert = alerts.sort((a, b) => b.priority_score - a.priority_score)[0];
    const row = (values: Partial<DailyRow>): DailyRow => ({
      id: contact.id,
      contactId: contact.id,
      name: contact.name,
      conversationId: conversations.get(contact.id) ?? null,
      situation: "Sem próximo contato",
      objective: "Definir próximo contato",
      at: null,
      responsible: "Você",
      reason: "Confira a ficha para definir o acompanhamento.",
      action: "Abrir acompanhamento",
      overdue: false,
      ...values,
    });
    const date = operational?.nextAt ? new Date(operational.nextAt) : null;
    const validDate = date && Number.isFinite(date.getTime()) ? date : null;
    const overdue = Boolean(validDate && validDate < input.now);
    if (operational && operational.mode !== "closed") {
      const transport = signal?.post_quote?.action;
      const uncertain = transport?.send_state === "uncertain";
      const approval = transport?.status === "needs_approval";
      const paused = signal?.followup_status === "paused";
      const failed = Boolean(transport?.last_error);
      const needsYou = operational.mode === "needs_you" || !validDate || failed;
      const r = row({
        situation: uncertain
          ? "Envio sem confirmação"
          : paused
            ? "Acompanhamento pausado"
            : approval
              ? "Mensagem para revisão"
              : failed
                ? "Falha no acompanhamento"
                : needsYou
                  ? operational.responsible === "Você"
                    ? "Aguardando sua resposta"
                    : "Próximo contato não confirmado"
                  : overdue
                    ? "Contato atrasado · não enviado"
                    : "Acompanhamento automático",
        objective: needsYou
          ? uncertain
            ? "Verificar recebimento"
            : approval
              ? "Revisar mensagem"
              : operational.responsible === "Você" && !paused
                ? "Responder cliente"
                : operational.nextAction
          : "Próximo contato",
        at: validDate?.toISOString() ?? null,
        responsible: needsYou ? "Você" : operational.responsible,
        reason: operational.reason,
        action:
          uncertain || (signal?.post_quote?.reviews ?? 0) > 0 || failed
            ? "Resolver bloqueio"
            : approval
              ? "Revisar mensagem"
              : needsYou && !paused && operational.responsible === "Você"
                ? "Responder cliente"
                : "Abrir acompanhamento",
        overdue,
      });
      if (needsYou) queues.needsYou.push(r);
      else if (validDate && (overdue || spDay(validDate) === spDay(input.now)))
        queues.today.push(r);
      else queues.automatic.push(r);
    } else if (alert || signal?.blocked_actions || signal?.followup_status === "paused") {
      queues.needsYou.push(
        row({
          situation:
            signal?.followup_status === "paused" ? "Acompanhamento pausado" : "Precisa de você",
          reason: alert?.reason ?? "Confira o bloqueio na ficha.",
          objective: alert?.suggested_action ?? "Revisar acompanhamento",
          action:
            alert?.suggested_action_kind === "reply_now"
              ? "Responder cliente"
              : "Resolver bloqueio",
        }),
      );
    } else if (
      signal?.followup_status === "active" &&
      !operational &&
      signal.other_followup?.status === "active" &&
      signal.other_followup.next_at &&
      Number.isFinite(new Date(signal.other_followup.next_at).getTime())
    ) {
      // Etapas fixas ou inteligente rodando com data marcada: é automático, não pendência.
      const at = new Date(signal.other_followup.next_at);
      const late = at < input.now;
      const r = row({
        situation: `Em acompanhamento · ${signal.other_followup.flow_name}`,
        objective: "Próximo contato",
        at: at.toISOString(),
        responsible: "Acompanhamento automático",
        reason: "Segue as etapas e o horário permitido deste fluxo.",
        overdue: late,
      });
      if (late || spDay(at) === spDay(input.now)) queues.today.push(r);
      else queues.automatic.push(r);
    } else if (signal?.followup_status === "active" && !operational) {
      queues.needsYou.push(
        row({
          situation: "Próximo contato não confirmado",
          reason: "Este acompanhamento está ativo, mas sem data marcada. Confira a ficha.",
        }),
      );
    }
    // Manual tasks remain separate from commercial automation, including on closed cycles.
    for (const opportunity of input.opportunities.filter(
      (o) => o.contact_id === contact.id && o.status === "open" && o.next_action_at,
    )) {
      const at = new Date(opportunity.next_action_at ?? "");
      if (!Number.isFinite(at.getTime()) || (at > input.now && spDay(at) !== spDay(input.now)))
        continue;
      queues.today.push(
        row({
          id: `task:${opportunity.id}`,
          situation: at < input.now ? "Retorno manual atrasado" : "Retorno manual",
          objective: opportunity.next_action_description ?? "Conferir tarefa",
          at: at.toISOString(),
          responsible: "Você",
          reason: opportunity.title,
          action: "Abrir tarefa",
          overdue: at < input.now,
        }),
      );
    }
  }
  for (const list of Object.values(queues))
    list.sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        (a.at ?? "9999").localeCompare(b.at ?? "9999") ||
        a.name.localeCompare(b.name),
    );
  return queues;
}
