import { describe, expect, it } from "vitest";
import { dailyOperation } from "./daily-operation";
import type { Contact, ContactSignal, OpportunityWithRelations } from "./crm.types";
import type { PostQuoteRunView } from "./smart/post-quote-view";

const now = new Date("2026-12-04T15:30:00Z");
const contact: Contact = {
  id: "test",
  name: "Sintético",
  phone: null,
  email: null,
  source: null,
  notes: null,
  is_archived: false,
  created_at: now.toISOString(),
  updated_at: now.toISOString(),
};
function signal(overrides: Partial<PostQuoteRunView> = {}): ContactSignal {
  return {
    contact_id: "test",
    followup_status: "active",
    blocked_actions: 0,
    other_followup: null,
    last_inbound_at: null,
    post_quote: {
      run: {
        status: "active",
        next_contact_at: "2026-12-07T13:00:00Z",
        next_contact_reason: "Próximo contato",
        next_contact_responsible: "ai",
        last_contact_accepted_at: null,
        ...overrides,
      },
      action: null,
      reviews: 0,
    },
  };
}
function project(
  s: ContactSignal = signal(),
  opportunities: OpportunityWithRelations[] = [],
  contacts = [contact],
) {
  return dailyOperation({
    contacts,
    signals: [s],
    opportunities,
    attention: [],
    conversations: [],
    now,
  });
}
describe("daily operation is a read-only, non-overlapping view", () => {
  it("keeps future automatic contact out of today's list", () => {
    const q = project();
    expect(q.automatic).toHaveLength(1);
    expect(q.today).toHaveLength(0);
    expect(q.needsYou).toHaveLength(0);
  });
  it("puts overdue automatic contact in today, never records acceptance", () => {
    const s = signal({ next_contact_at: "2026-12-04T13:00:00Z" });
    const before = structuredClone(s);
    const q = project(s);
    expect(q.today[0]?.overdue).toBe(true);
    expect(q.automatic).toHaveLength(0);
    expect(s).toEqual(before);
    expect(s.post_quote?.run.last_contact_accepted_at).toBeNull();
  });
  it("routes human responsibility to needs you", () => {
    expect(project(signal({ next_contact_responsible: "human" })).needsYou).toHaveLength(1);
  });
  it("does not call a missing date automatic", () => {
    expect(project(signal({ next_contact_at: null })).needsYou).toHaveLength(1);
  });
  it("keeps explicit pauses needing review", () => {
    const s = signal({ status: "paused" });
    s.followup_status = "paused";
    expect(project(s).needsYou).toHaveLength(1);
    expect(s.post_quote?.run.status).toBe("paused");
  });
  it("uncertain transport is always a blocking human action", () => {
    const s = signal();
    if (s.post_quote)
      s.post_quote.action = {
        status: "blocked",
        scheduled_for: now.toISOString(),
        decision_reason: null,
        send_state: "uncertain",
        last_error: null,
      };
    const q = project(s);
    expect(q.needsYou[0]?.action).toBe("Resolver bloqueio");
    expect(q.automatic).toHaveLength(0);
  });
  it("real approval is review, never generic continuation", () => {
    const s = signal();
    if (s.post_quote)
      s.post_quote.action = {
        status: "needs_approval",
        scheduled_for: now.toISOString(),
        decision_reason: null,
        send_state: null,
        last_error: null,
      };
    expect(project(s).needsYou[0]?.action).toBe("Revisar mensagem");
  });
  it("date review remains human even with a future date", () => {
    const s = signal();
    if (s.post_quote) s.post_quote.reviews = 1;
    expect(project(s).needsYou[0]?.action).toBe("Resolver bloqueio");
  });
  it("archived contacts never appear", () => {
    expect(project(signal(), [], [{ ...contact, is_archived: true }])).toEqual({
      needsYou: [],
      today: [],
      automatic: [],
    });
  });
  it("completed cycle is not automatic", () => {
    expect(project(signal({ status: "completed" })).automatic).toHaveLength(0);
  });
  it("manual task remains separate and unchanged", () => {
    const task: OpportunityWithRelations = {
      id: "task",
      contact_id: "test",
      title: "Cotação",
      status: "open",
      pipeline_stage_id: "stage",
      estimated_value: null,
      next_action_at: "2026-12-04T16:00:00Z",
      next_action_description: "Ligar",
      notes: null,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      contact_name: "Sintético",
      stage_name: "Cotação",
    };
    const before = structuredClone(task);
    const q = project(signal(), [task]);
    expect(q.today[0]?.id).toBe("task:task");
    expect(q.today[0]?.responsible).toBe("Você");
    expect(q.automatic).toHaveLength(1);
    expect(task).toEqual(before);
  });
  it("uses São Paulo day rather than UTC midnight", () => {
    const q = project(signal({ next_contact_at: "2026-12-05T01:00:00Z" }));
    expect(q.today).toHaveLength(1);
    expect(q.automatic).toHaveLength(0);
  });
  it("another flow running with a date is automatic work, not a pending item", () => {
    const s = signal();
    s.post_quote = null;
    s.other_followup = {
      flow_name: "Novo Lead",
      status: "active",
      next_at: "2026-12-09T13:00:00Z",
    };
    const queues = project(s);
    expect(queues.needsYou).toHaveLength(0);
    const [listed] = [...queues.today, ...queues.automatic];
    expect(listed?.situation).toBe("Em acompanhamento · Novo Lead");
    expect(listed?.responsible).toBe("Acompanhamento automático");
  });
  it("another flow running without a date still asks for a look", () => {
    const s = signal();
    s.post_quote = null;
    s.other_followup = { flow_name: "Novo Lead", status: "active", next_at: null };
    expect(project(s).needsYou).toHaveLength(1);
  });
});
