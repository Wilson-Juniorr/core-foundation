import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testDatabase } from "./stage-a-db.fixture";
import {
  adoptLegacyRunToPostQuote,
  listLegacyAdoptionCandidates,
  loadCustomerWaitSource,
  releaseStaleVagueWaits,
  reviewCustomerWait,
} from "./post-quote-adoption.server";

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/whatsapp/uazapi.server", () => ({ sendText: send, sendMedia: send }));

const user = "20000000-0000-4000-8000-000000000001",
  contact = "20000000-0000-4000-8000-000000000002",
  conv = "20000000-0000-4000-8000-000000000003",
  flow = "20000000-0000-4000-8000-000000000004",
  run = "20000000-0000-4000-8000-000000000005",
  stage = "20000000-0000-4000-8000-000000000006",
  message = "20000000-0000-4000-8000-000000000007";
// Segunda-feira, 07/12/2026, 19h30 em São Paulo.
const now = new Date("2026-12-07T22:30:00.000Z");
const minStarted = new Date("2026-12-01T03:00:00.000Z");
let fixture: Awaited<ReturnType<typeof testDatabase>>;
const db = () => fixture.db as never;
const rows = async (sql: string, params: unknown[] = []) =>
  (await fixture.pg.query(sql, params)).rows as Record<string, unknown>[];
const options = { now, minStarted };

async function seedRun(patch = "") {
  await fixture.pg.exec(
    `INSERT INTO followup_runs(id,user_id,flow_id,contact_id,conversation_id,status,smart_state,started_at,updated_at,next_evaluation_at,contacts_done)
     VALUES('${run}','${user}','${flow}','${contact}','${conv}','active','waiting_customer','2026-12-06T02:28:00.000Z','2026-12-06T02:30:00.000Z','2026-12-24T13:00:00.000Z',0);${patch}`,
  );
}
async function action(status: string, extra: Record<string, string | null> = {}) {
  const cols = Object.keys(extra);
  await fixture.pg.query(
    `INSERT INTO scheduled_actions(user_id,flow_run_id,conversation_id,status${cols.map((c) => `,${c}`).join("")}) VALUES($1,$2,$3,$4${cols.map((_, i) => `,$${i + 5}`).join("")})`,
    [user, run, conv, status, ...Object.values(extra)],
  );
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  fixture = await testDatabase();
  await fixture.pg.exec(
    `INSERT INTO contacts(id,user_id,name,is_archived)VALUES('${contact}','${user}','Cliente Teste',false);
     INSERT INTO followup_flows(id,user_id,kind,is_active,name,window_start,window_end)VALUES('${flow}','${user}','smart',true,'Antigo','09:00','19:00');
     INSERT INTO pipeline_stages(id,user_id,name,position,is_active)VALUES('${stage}','${user}','Cotação enviada',4,true);
     INSERT INTO conversation_control(conversation_id,user_id,owner,next_responsible,context_version,sensitive_since_handoff)VALUES('${conv}','${user}','ai','customer',1,false);`,
  );
});
afterEach(async () => {
  vi.useRealTimers();
  await fixture.pg.close();
  vi.clearAllMocks();
});

describe("legacy smart run → post-quote rhythm (isolated PostgreSQL)", () => {
  it("adopts with zero contacts: creates the quote, schedules next business day 10h, sends nothing", async () => {
    await seedRun();
    await action("needs_approval", { content: "texto antigo" });
    const [candidate] = await listLegacyAdoptionCandidates(db(), user, options);
    expect(candidate?.blocker).toBeNull();
    expect(candidate?.contactsDone).toBe(0);
    expect(candidate?.nextAt).toBe("2026-12-08T13:00:00.000Z"); // terça 10h
    expect(candidate?.discardedDrafts).toBe(1);

    const result = await adoptLegacyRunToPostQuote(
      db(),
      user,
      { runId: run, opportunityId: null, stageId: stage },
      options,
    );
    expect(result.contactsDone).toBe(0);
    const [after] = await rows("SELECT * FROM followup_runs WHERE id=$1", [run]);
    expect(after?.["policy_key"]).toBe("post_quote_v1");
    expect(after?.["status"]).toBe("active");
    expect(after?.["contacts_done"]).toBe(0);
    expect(after?.["next_contact_at"]).toEqual(new Date("2026-12-08T13:00:00.000Z"));
    expect(after?.["next_contact_responsible"]).toBe("system");
    const opportunities = await rows("SELECT id,status,pipeline_stage_id FROM opportunities");
    expect(opportunities).toHaveLength(1);
    expect(after?.["opportunity_id"]).toBe(opportunities[0]?.["id"]);
    expect(await rows("SELECT status,last_error FROM scheduled_actions")).toEqual([
      { status: "cancelled", last_error: "post_quote_adoption" },
    ]);
    expect(send).not.toHaveBeenCalled();
    // Repetir não cria segundo ciclo nem segunda cotação.
    await expect(
      adoptLegacyRunToPostQuote(
        db(),
        user,
        { runId: run, opportunityId: null, stageId: stage },
        options,
      ),
    ).rejects.toThrow("Nada foi alterado");
    expect(await rows("SELECT id FROM opportunities")).toHaveLength(1);
  });

  it("moves the adopted cycle to the dedicated text-only flow", async () => {
    const dedicated = "20000000-0000-4000-8000-000000000009";
    await fixture.pg.exec(
      `INSERT INTO followup_flows(id,user_id,kind,policy_key,is_active,name,window_start,window_end,created_at)VALUES('${dedicated}','${user}','smart','post_quote_v1',true,'Dedicado','09:00','19:00','2026-11-06T00:00:00Z'); UPDATE followup_flows SET policy_key='post_quote_v1',created_at='2026-09-03T00:00:00Z' WHERE id='${flow}';`,
    );
    await seedRun();
    await adoptLegacyRunToPostQuote(
      db(),
      user,
      { runId: run, opportunityId: null, stageId: stage },
      options,
    );
    expect(await rows("SELECT flow_id FROM followup_runs")).toEqual([{ flow_id: dedicated }]);
  });

  it("keeps the real delivered count: message + continuation is one contact", async () => {
    await seedRun();
    await action("sent", { send_state: "accepted", executed_at: "2026-12-07T13:00:00.000Z" });
    await action("sent", { send_state: "accepted", executed_at: "2026-12-07T13:01:00.000Z" });
    const result = await adoptLegacyRunToPostQuote(
      db(),
      user,
      { runId: run, opportunityId: null, stageId: stage },
      options,
    );
    expect(result.contactsDone).toBe(1);
    // Contato 2: três dias depois do último, às 15h → quinta 10/12 15h.
    expect(result.nextAt).toBe("2026-12-10T18:00:00.000Z");
    const [after] = await rows("SELECT contacts_done,last_contact_accepted_at FROM followup_runs");
    expect(after).toEqual({
      contacts_done: 1,
      last_contact_accepted_at: new Date("2026-12-07T13:01:00.000Z"),
    });
  });

  it.each([
    ["processing", {}],
    ["failed", { send_state: "uncertain" }],
    ["blocked", { send_state: "started" }],
    ["scheduled", { send_started_at: "2026-12-07T13:00:00.000Z" }],
  ] as const)(
    "refuses an in-flight or unconfirmed send (%s) and changes nothing",
    async (status, extra) => {
      await seedRun();
      await action(status, extra);
      const before = await rows("SELECT * FROM followup_runs");
      const beforeActions = await rows("SELECT * FROM scheduled_actions");
      const [candidate] = await listLegacyAdoptionCandidates(db(), user, options);
      expect(candidate?.blocker).toContain("sem confirmação");
      await expect(
        adoptLegacyRunToPostQuote(
          db(),
          user,
          { runId: run, opportunityId: null, stageId: stage },
          options,
        ),
      ).rejects.toThrow("sem confirmação");
      // A função transacional recusa sozinha, mesmo se a checagem prévia for pulada.
      const direct = await fixture.db.rpc("adopt_legacy_post_quote_run", {
        p_run: run,
        p_user: user,
        p_expected_updated_at: "2026-12-06T02:30:00.000Z",
        p_expected_done: 0,
        p_min_started: minStarted.toISOString(),
        p_now: now.toISOString(),
        p_next: "2026-12-08T13:00:00.000Z",
        p_reason: "x",
        p_responsible: "system",
        p_status: "active",
        p_smart_state: "evaluating",
        p_opportunity: null,
        p_stage: stage,
        p_title: "Cotação",
      });
      expect(String(direct.error?.message)).toContain("adoption:uncertain_send");
      expect(await rows("SELECT * FROM followup_runs")).toEqual(before);
      expect(await rows("SELECT * FROM scheduled_actions")).toEqual(beforeActions);
      expect(await rows("SELECT id FROM opportunities")).toHaveLength(0);
    },
  );

  it("rolls back everything when the cycle changed during the review", async () => {
    await seedRun();
    await action("needs_approval");
    const direct = await fixture.db.rpc("adopt_legacy_post_quote_run", {
      p_run: run,
      p_user: user,
      p_expected_updated_at: "2026-12-06T02:29:00.000Z",
      p_expected_done: 0,
      p_min_started: minStarted.toISOString(),
      p_now: now.toISOString(),
      p_next: "2026-12-08T13:00:00.000Z",
      p_reason: "x",
      p_responsible: "system",
      p_status: "active",
      p_smart_state: "evaluating",
      p_opportunity: null,
      p_stage: stage,
      p_title: "Cotação",
    });
    expect(String(direct.error?.message)).toContain("adoption:changed");
    expect(await rows("SELECT policy_key FROM followup_runs")).toEqual([{ policy_key: null }]);
    expect(await rows("SELECT status FROM scheduled_actions")).toEqual([
      { status: "needs_approval" },
    ]);
    expect(await rows("SELECT id FROM opportunities")).toHaveLength(0);
  });

  it("two confirmations at once produce one cycle and one quote", async () => {
    await seedRun();
    const results = await Promise.allSettled([
      adoptLegacyRunToPostQuote(
        db(),
        user,
        { runId: run, opportunityId: null, stageId: stage },
        options,
      ),
      adoptLegacyRunToPostQuote(
        db(),
        user,
        { runId: run, opportunityId: null, stageId: stage },
        options,
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await rows("SELECT id FROM opportunities")).toHaveLength(1);
    expect(await rows("SELECT policy_key FROM followup_runs")).toEqual([
      { policy_key: "post_quote_v1" },
    ]);
  });

  it.each([
    ["older than December", "UPDATE followup_runs SET started_at='2026-09-03T12:00:00Z'"],
    ["paused by the consultant", "UPDATE followup_runs SET status='paused'"],
    [
      "manual post-quote pause",
      "UPDATE followup_runs SET status='paused',smart_state='needs_human',stop_reason='post_quote_manual_pause'",
    ],
  ])("leaves a cycle %s untouched and out of the list", async (_label, sql) => {
    await seedRun();
    await fixture.pg.exec(sql);
    const before = await rows("SELECT * FROM followup_runs");
    expect(await listLegacyAdoptionCandidates(db(), user, options)).toHaveLength(0);
    await expect(
      adoptLegacyRunToPostQuote(
        db(),
        user,
        { runId: run, opportunityId: null, stageId: stage },
        options,
      ),
    ).rejects.toThrow("Nada foi alterado");
    expect(await rows("SELECT * FROM followup_runs")).toEqual(before);
  });

  it("refuses opt-out and needs an explicit quote choice when several are open", async () => {
    await seedRun();
    await fixture.pg.exec(
      `INSERT INTO opportunities(user_id,contact_id,status,title)VALUES('${user}','${contact}','open','A'),('${user}','${contact}','open','B')`,
    );
    await expect(
      adoptLegacyRunToPostQuote(
        db(),
        user,
        { runId: run, opportunityId: null, stageId: stage },
        options,
      ),
    ).rejects.toThrow("Escolha a cotação");
    await fixture.pg.exec(
      `INSERT INTO contact_preferences(contact_id,user_id,do_not_contact,automation_allowed)VALUES('${contact}','${user}',true,true)`,
    );
    const [candidate] = await listLegacyAdoptionCandidates(db(), user, options);
    expect(candidate?.blocker).toContain("não receber mensagens");
    expect(await rows("SELECT policy_key FROM followup_runs")).toEqual([{ policy_key: null }]);
  });

  it("a paused 'no history' cycle gets a neutral contact scheduled", async () => {
    await seedRun(
      "UPDATE followup_runs SET status='paused',smart_state='needs_human',next_evaluation_at=NULL;",
    );
    const result = await adoptLegacyRunToPostQuote(
      db(),
      user,
      { runId: run, opportunityId: null, stageId: stage },
      options,
    );
    expect(result.responsible).toBe("system");
    const [after] = await rows("SELECT status,next_contact_at FROM followup_runs");
    expect(after).toEqual({
      status: "active",
      next_contact_at: new Date("2026-12-08T13:00:00.000Z"),
    });
  });

  describe("old vague wait that was never a return request", () => {
    beforeEach(async () => {
      await seedRun();
      await fixture.pg.query(
        "INSERT INTO messages(id,user_id,conversation_id,contact_id,direction,message_type,status,text_content,sent_at) VALUES($1,$2,$3,$4,'inbound','text','received',$5,'2026-12-03T16:27:00Z')",
        [
          message,
          user,
          conv,
          contact,
          "Não pode ser tão caro , pq mais pra frente quero colocar meus filhos",
        ],
      );
      await fixture.pg.query(
        "INSERT INTO commitments(user_id,contact_id,conversation_id,commitment_type,responsible,description,due_window_end,is_ambiguous,confidence,source_message_id,source,status) VALUES($1,$2,$3,'vague_window','customer','Cliente pediu para retomar mais para frente','2026-12-24T13:00:00Z',true,0.55,$4,'ai','pending')",
        [user, contact, conv, message],
      );
    });

    it("no longer holds the schedule in the review and is closed on adoption", async () => {
      const [candidate] = await listLegacyAdoptionCandidates(db(), user, options);
      expect(candidate?.nextAt).toBe("2026-12-08T13:00:00.000Z");
      expect(candidate?.droppedWait?.excerpt).toContain("mais pra frente");
      expect(await rows("SELECT status FROM commitments")).toEqual([{ status: "pending" }]);
      await adoptLegacyRunToPostQuote(
        db(),
        user,
        { runId: run, opportunityId: null, stageId: stage },
        options,
      );
      expect(await rows("SELECT status FROM commitments")).toEqual([{ status: "cancelled" }]);
    });

    it("the routine releases it once, re-queues only that cycle and sends nothing", async () => {
      expect(await releaseStaleVagueWaits(db(), 5)).toEqual({ released: 1, rescheduled: 1 });
      const [after] = await rows("SELECT status,policy_key,next_evaluation_at FROM followup_runs");
      expect(after?.["next_evaluation_at"]).toEqual(now);
      expect(after?.["policy_key"]).toBeNull();
      expect(await releaseStaleVagueWaits(db(), 5)).toEqual({ released: 0, rescheduled: 0 });
      expect(send).not.toHaveBeenCalled();
    });

    it("shows the sentence behind the wait; 'não foi isso' returns the client to the rhythm", async () => {
      await fixture.pg.exec(
        "UPDATE followup_runs SET policy_key='post_quote_v1',policy_activated_at=started_at,next_contact_at='2026-12-24T13:00:00Z',next_evaluation_at='2026-12-24T13:00:00Z'",
      );
      await action("needs_approval", { content: "texto para a data antiga" });
      const source = await loadCustomerWaitSource(db(), user, conv, now);
      expect(source?.excerpt).toContain("mais pra frente");
      expect(source?.confirmed).toBe(false);
      const result = await reviewCustomerWait(
        db(),
        user,
        { commitmentId: source?.commitmentId ?? "", verdict: "not_a_request" },
        now,
      );
      expect(result.nextAt).toBe("2026-12-08T13:00:00.000Z");
      const [after] = await rows("SELECT next_contact_at,contacts_done,status FROM followup_runs");
      expect(after).toEqual({
        next_contact_at: new Date("2026-12-08T13:00:00.000Z"),
        contacts_done: 0,
        status: "active",
      });
      expect(await rows("SELECT status FROM scheduled_actions")).toEqual([{ status: "cancelled" }]);
      expect(await loadCustomerWaitSource(db(), user, conv, now)).toBeNull();
      expect(send).not.toHaveBeenCalled();
    });

    it("'está certo' keeps the wait and the schedule", async () => {
      const source = await loadCustomerWaitSource(db(), user, conv, now);
      await reviewCustomerWait(
        db(),
        user,
        { commitmentId: source?.commitmentId ?? "", verdict: "correct" },
        now,
      );
      expect((await loadCustomerWaitSource(db(), user, conv, now))?.confirmed).toBe(true);
      expect(await rows("SELECT status FROM commitments")).toEqual([{ status: "pending" }]);
      expect(await rows("SELECT next_evaluation_at FROM followup_runs")).toEqual([
        { next_evaluation_at: new Date("2026-12-24T13:00:00Z") },
      ]);
    });

    it("keeps a real return request waiting", async () => {
      await fixture.pg.query("UPDATE messages SET text_content=$1", [
        "me chama mais pra frente, por favor",
      ]);
      expect(await releaseStaleVagueWaits(db(), 5)).toEqual({ released: 0, rescheduled: 0 });
      const [candidate] = await listLegacyAdoptionCandidates(db(), user, options);
      expect(candidate?.droppedWait).toBeNull();
      expect(candidate?.nextAt).toBe("2026-12-24T13:00:00.000Z");
    });
  });
});
