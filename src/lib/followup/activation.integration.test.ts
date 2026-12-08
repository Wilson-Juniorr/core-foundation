/**
 * Entrada comum "Ativar acompanhamento" sobre os motores reais (clássico,
 * inteligente e pós-cotação) com PostgreSQL isolado e WhatsApp falso.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testDatabase } from "@/lib/smart/stage-a-db.fixture";
import { activateFollowup } from "./activation.server";
import { stopRunsForReply } from "./engine.server";

const state = vi.hoisted(() => ({
  db: null as unknown,
  send: vi.fn(),
  sendMedia: vi.fn(),
  ensureConversation: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return state.db;
  },
}));
vi.mock("@/lib/audit/log.server", () => ({ writeAudit: vi.fn() }));
vi.mock("@/lib/crm.server", () => ({ logEvent: vi.fn() }));
vi.mock("@/lib/whatsapp/service.server", () => ({
  sendText: state.send,
  sendMedia: state.sendMedia,
  ensureConnection: async () => ({ id: "fake" }),
}));
vi.mock("@/lib/whatsapp/link.server", () => ({
  ensureConversationForContact: state.ensureConversation,
}));
vi.mock("@/lib/ai/analysis.server", () => ({ enqueueAnalysis: vi.fn() }));

const user = "20000000-0000-4000-8000-000000000001",
  contact = "20000000-0000-4000-8000-000000000002",
  conv = "20000000-0000-4000-8000-000000000003",
  classicFlow = "20000000-0000-4000-8000-000000000004",
  smartFlow = "20000000-0000-4000-8000-000000000005",
  pqFlow = "20000000-0000-4000-8000-000000000006",
  opp = "20000000-0000-4000-8000-000000000007",
  otherClassic = "20000000-0000-4000-8000-000000000008";
const NOW = new Date("2026-03-11T15:00:00Z"); // quarta, 12h em São Paulo
let fixture: Awaited<ReturnType<typeof testDatabase>>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  fixture = await testDatabase();
  state.db = fixture.db;
  state.ensureConversation.mockResolvedValue({ conversationId: conv });
  await fixture.pg.exec(`
    CREATE UNIQUE INDEX test_one_live_per_conversation ON followup_runs(conversation_id) WHERE status IN ('active','paused');
    INSERT INTO contacts(id,user_id,name,phone,is_archived) VALUES('${contact}','${user}','Teste','+5511999999999',false);
    INSERT INTO conversations(id,user_id,contact_id,external_chat_id,whatsapp_connection_id) VALUES('${conv}','${user}','${contact}','5511999999999@s.whatsapp.net','${crypto.randomUUID()}');
    INSERT INTO conversation_control(conversation_id,user_id,owner,next_responsible,context_version) VALUES('${conv}','${user}','human','customer',1);
    INSERT INTO followup_flows(id,user_id,kind,is_active,name,stop_on_reply,window_start,window_end) VALUES
      ('${classicFlow}','${user}','classic',true,'Etapas',true,'09:00','19:00'),
      ('${otherClassic}','${user}','classic',true,'Outro',true,'09:00','19:00');
    INSERT INTO followup_flow_steps(id,user_id,flow_id,position,delay_value,delay_unit,action_type,content,content_mode) VALUES
      ('${crypto.randomUUID()}','${user}','${classicFlow}',1,1,'days','text_message','Oi, tudo bem?','fixed_content'),
      ('${crypto.randomUUID()}','${user}','${otherClassic}',1,2,'hours','text_message','Olá','fixed_content');
    INSERT INTO followup_flows(id,user_id,kind,policy_key,is_active,name,window_start,window_end) VALUES
      ('${smartFlow}','${user}','smart',NULL,true,'Pós-cotação · política v1','09:00','19:00'),
      ('${pqFlow}','${user}','smart','post_quote_v1',true,'Nome livre','09:00','19:00');
    INSERT INTO smart_flow_configs(flow_id,user_id,autonomy,max_duration_days,min_hours_between_actions,max_actions_per_week,max_pressure,confidence_min,goal,allowed_strategies) VALUES
      ('${smartFlow}','${user}','auto',30,24,2,100,0.6,'Acompanhar','{CHECK_IN}'),
      ('${pqFlow}','${user}','auto',180,36,2,70,0.6,'Pós-cotação','{CHECK_IN}');
  `);
});
afterEach(async () => {
  vi.useRealTimers();
  await fixture.pg.close();
  vi.clearAllMocks();
});

const db = () => fixture.db as never;
const activate = (
  flowId: string,
  extra: Partial<{
    conversationId: string | null;
    opportunityId: string | null;
    newOpportunityTitle: string | null;
    replaceClassic: boolean;
  }> = {},
) =>
  activateFollowup(db(), user, {
    flowId,
    contactId: contact,
    conversationId: conv,
    opportunityId: null,
    replaceClassic: false,
    contextNote: null,
    ...extra,
  });
async function inboundHoursAgo(hours: number) {
  await fixture.pg.query(
    "INSERT INTO messages(id,user_id,conversation_id,contact_id,direction,message_type,status,text_content,sent_at) VALUES ($1,$2,$3,$4,'inbound','text','received','Recebi, vou olhar',$5)",
    [crypto.randomUUID(), user, conv, contact, new Date(NOW.getTime() - hours * 3_600_000)],
  );
}
async function liveRuns() {
  return (
    await fixture.pg.query(
      "SELECT r.*, f.kind FROM followup_runs r JOIN followup_flows f ON f.id=r.flow_id WHERE r.status IN ('active','paused')",
    )
  ).rows as Record<string, unknown>[];
}
async function addOpportunity(id = opp) {
  await fixture.pg.query(
    "INSERT INTO opportunities(id,user_id,contact_id,status,title) VALUES ($1,$2,$3,'open','Cotação')",
    [id, user, contact],
  );
}

describe("Ativar acompanhamento: todos os tipos pela mesma entrada", () => {
  it.each([2, 24, 48])(
    "clássico com resposta do cliente há %ih persiste já, agenda no futuro e não envia",
    async (hours) => {
      await inboundHoursAgo(hours);
      const result = await activate(classicFlow);
      expect(result).toMatchObject({ route: "classic", existing: false, status: "active" });
      expect(new Date(result.nextAt ?? 0).getTime()).toBeGreaterThan(NOW.getTime());
      const [run] = await liveRuns();
      expect(run?.["flow_id"]).toBe(classicFlow);
      expect(state.send).not.toHaveBeenCalled();
      expect(state.sendMedia).not.toHaveBeenCalled();
    },
  );

  it("resposta anterior à ativação não encerra o clássico; resposta posterior encerra", async () => {
    await inboundHoursAgo(1);
    const { runId } = await activate(classicFlow);
    const before = new Date(NOW.getTime() - 3_600_000).toISOString();
    expect(
      (await stopRunsForReply({ userId: user, conversationId: conv, repliedAt: before }))
        .stoppedRuns,
    ).toBe(0);
    expect((await liveRuns())[0]?.["id"]).toBe(runId);
    const after = new Date(NOW.getTime() + 60_000).toISOString();
    expect(
      (await stopRunsForReply({ userId: user, conversationId: conv, repliedAt: after }))
        .stoppedRuns,
    ).toBe(1);
    expect(await liveRuns()).toHaveLength(0);
  });

  it("inteligente sem política ativa sem oportunidade, com análise registrada e sem envio", async () => {
    await inboundHoursAgo(3);
    const result = await activate(smartFlow);
    // O nome igual ao do pós-cotação não muda a rota: vale policy_key.
    expect(result).toMatchObject({ route: "smart", existing: false, status: "active" });
    expect(result.nextAt).not.toBeNull();
    const [run] = await liveRuns();
    expect(run?.["policy_key"]).toBeNull();
    expect(run?.["opportunity_id"]).toBeNull();
    expect(state.send).not.toHaveBeenCalled();
  });

  it("pós-cotação com conversa de hoje arma o ciclo com contador zero e data futura", async () => {
    await addOpportunity();
    await inboundHoursAgo(2);
    const result = await activate(pqFlow);
    expect(result).toMatchObject({ route: "post_quote", existing: false });
    const [run] = await liveRuns();
    expect(run?.["policy_key"]).toBe("post_quote_v1");
    expect(run?.["opportunity_id"]).toBe(opp);
    expect(run?.["contacts_done"]).toBe(0);
    expect(new Date(String(run?.["next_contact_at"])).getTime()).toBeGreaterThanOrEqual(
      NOW.getTime() + 24 * 3_600_000,
    );
    expect(state.send).not.toHaveBeenCalled();
  });

  it("pós-cotação sem cotação cadastrada cria a cotação junto e arma o ciclo, sem enviar", async () => {
    const stage = "20000000-0000-4000-8000-0000000000b1";
    await fixture.pg.query(
      "INSERT INTO pipeline_stages(id,user_id,name,position,is_active) VALUES ($1,$2,'Cotação enviada',1,true)",
      [stage, user],
    );
    await inboundHoursAgo(20);
    const result = await activate(pqFlow, { newOpportunityTitle: "Cotação — Teste" });
    expect(result).toMatchObject({ route: "post_quote", existing: false });
    const opps = (await fixture.pg.query("SELECT * FROM opportunities")).rows as Record<
      string,
      unknown
    >[];
    expect(opps).toHaveLength(1);
    expect(opps[0]).toMatchObject({
      title: "Cotação — Teste",
      status: "open",
      contact_id: contact,
    });
    const [run] = await liveRuns();
    expect(run?.["opportunity_id"]).toBe(opps[0]?.["id"]);
    expect(run?.["contacts_done"]).toBe(0);
    expect(new Date(String(run?.["next_contact_at"])).getTime()).toBeGreaterThanOrEqual(
      NOW.getTime() + 24 * 3_600_000,
    );
    // Repetir o clique não cria outra cotação nem outro ciclo.
    const retry = await activate(pqFlow, { newOpportunityTitle: "Cotação — Teste" });
    expect(retry).toMatchObject({ runId: result.runId, existing: true });
    expect((await fixture.pg.query("SELECT id FROM opportunities")).rows).toHaveLength(1);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("opt-out: nenhuma cotação é criada e nada é ativado", async () => {
    await fixture.pg.query(
      "INSERT INTO pipeline_stages(id,user_id,name,position,is_active) VALUES ($1,$2,'Etapa',1,true)",
      ["20000000-0000-4000-8000-0000000000b2", user],
    );
    await fixture.pg.query(
      "INSERT INTO contact_preferences(contact_id,user_id,do_not_contact) VALUES ($1,$2,true)",
      [contact, user],
    );
    await expect(activate(pqFlow, { newOpportunityTitle: "Cotação" })).rejects.toThrow(
      "pediu para não ser contatado",
    );
    expect((await fixture.pg.query("SELECT id FROM opportunities")).rows).toHaveLength(0);
    expect(await liveRuns()).toHaveLength(0);
  });

  it("etapas fixas em andamento: pós-cotação só entra com confirmação e encerra o anterior", async () => {
    await addOpportunity();
    const first = await activate(classicFlow);
    await expect(activate(pqFlow)).rejects.toThrow("“Etapas” (em andamento)");
    expect((await liveRuns()).map((run) => run["id"])).toEqual([first.runId]);
    const result = await activate(pqFlow, { replaceClassic: true });
    expect(result.route).toBe("post_quote");
    const runs = await liveRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0]?.["policy_key"]).toBe("post_quote_v1");
    expect(state.send).not.toHaveBeenCalled();
  });

  it("etapas fixas em andamento: inteligente só entra com confirmação", async () => {
    const first = await activate(classicFlow);
    await expect(activate(smartFlow)).rejects.toThrow("“Etapas” (em andamento)");
    expect((await liveRuns()).map((run) => run["id"])).toEqual([first.runId]);
    const result = await activate(smartFlow, { replaceClassic: true });
    expect(result.route).toBe("smart");
    const runs = await liveRuns();
    expect(runs.map((run) => run["flow_id"])).toEqual([smartFlow]);
  });

  it("pós-cotação exige oportunidade: nenhuma ou várias explicam a correção", async () => {
    await expect(activate(pqFlow)).rejects.toThrow("dê um nome à cotação");
    await addOpportunity();
    await addOpportunity("20000000-0000-4000-8000-000000000009");
    await expect(activate(pqFlow)).rejects.toThrow("Escolha qual cotação");
    expect(await liveRuns()).toHaveLength(0);
  });

  it("telefone sem conversa: a conversa é resolvida pelo telefone e o ciclo persiste", async () => {
    const result = await activate(smartFlow, { conversationId: null });
    expect(state.ensureConversation).toHaveBeenCalledWith(user, contact);
    expect(result.route).toBe("smart");
    expect(await liveRuns()).toHaveLength(1);
  });

  it("fluxo desativado é recusado com a ação corretiva", async () => {
    await fixture.pg.query("UPDATE followup_flows SET is_active=false WHERE id=$1", [classicFlow]);
    await expect(activate(classicFlow)).rejects.toThrow("Este fluxo está desativado");
    expect(await liveRuns()).toHaveLength(0);
  });

  it("duplo clique concorrente e retry deixam um único ciclo", async () => {
    const [a, b] = await Promise.all([activate(classicFlow), activate(classicFlow)]);
    expect(a.runId).toBe(b.runId);
    const retry = await activate(classicFlow);
    expect(retry).toMatchObject({ runId: a.runId, existing: true });
    expect(await liveRuns()).toHaveLength(1);
    const replaced = await activate(otherClassic, { replaceClassic: true });
    expect(replaced.runId).not.toBe(a.runId);
    expect(await liveRuns()).toHaveLength(1);
  });

  it("ciclo inteligente antigo é identificado e preservado, nunca substituído", async () => {
    await fixture.pg.query(
      "INSERT INTO followup_runs(id,user_id,flow_id,contact_id,conversation_id,status,smart_state,started_at) VALUES ($1,$2,$3,$4,$5,'paused','waiting_approval',now())",
      ["20000000-0000-4000-8000-00000000000a", user, smartFlow, contact, conv],
    );
    await fixture.pg.query("UPDATE followup_flows SET name='Smart antigo' WHERE id=$1", [
      smartFlow,
    ]);
    await expect(activate(classicFlow, { replaceClassic: true })).rejects.toThrow(
      "“Smart antigo” (pausado)",
    );
    const runs = await liveRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0]?.["status"]).toBe("paused");
  });

  it("outro clássico em andamento só é encerrado com confirmação explícita", async () => {
    const first = await activate(otherClassic);
    await expect(activate(classicFlow)).rejects.toThrow("“Outro” (em andamento)");
    expect((await liveRuns())[0]?.["id"]).toBe(first.runId);
    const replaced = await activate(classicFlow, { replaceClassic: true });
    const runs = await liveRuns();
    expect(runs.map((run) => run["id"])).toEqual([replaced.runId]);
  });

  it("rota explícita: inteligente nunca entra no motor clássico", async () => {
    const { startFlow } = await import("./engine.server");
    await expect(
      startFlow(user, { flowId: smartFlow, contactId: contact, conversationId: conv }),
    ).rejects.toThrow("Este fluxo é inteligente");
  });

  it("opt-out impede qualquer ativação", async () => {
    await fixture.pg.query(
      "INSERT INTO contact_preferences(contact_id,user_id,do_not_contact,automation_allowed,whatsapp_allowed) VALUES ($1,$2,true,true,true)",
      [contact, user],
    );
    await expect(activate(classicFlow)).rejects.toThrow("pediu para não ser contatado");
    await expect(activate(smartFlow)).rejects.toThrow("pediu para não receber");
    expect(await liveRuns()).toHaveLength(0);
  });
});
