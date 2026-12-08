import { describe, expect, it } from "vitest";
import {
  activationRoute,
  activationSubmitBlocker,
  buildActivationOptions,
  defaultActivationOption,
  defaultQuoteTitle,
  type ActivatableFlow,
  type LiveRunSummary,
} from "./activation";

const classic: ActivatableFlow = {
  id: "classic",
  name: "Cadência",
  description: null,
  kind: "classic",
  policy_key: null,
  is_active: true,
  step_count: 3,
};
const smart: ActivatableFlow = {
  ...classic,
  id: "smart",
  name: "IA",
  kind: "smart",
  step_count: 0,
};
// Nome enganoso de propósito: a rota vem só de kind/policy_key.
const postQuote: ActivatableFlow = {
  ...smart,
  id: "pq",
  name: "Cadência",
  policy_key: "post_quote_v1",
};
const liveLegacy: LiveRunSummary = {
  id: "run",
  flow_id: "old",
  flow_name: "Smart antigo",
  kind: "smart",
  policy_key: null,
  status: "paused",
  opportunity_id: null,
};

describe("rota explícita por kind/policy", () => {
  it("não usa o nome do fluxo", () => {
    expect(activationRoute(classic)).toBe("classic");
    expect(activationRoute(smart)).toBe("smart");
    expect(activationRoute(postQuote)).toBe("post_quote");
    expect(activationRoute({ kind: "smart", policy_key: "desconhecida" })).toBeNull();
    expect(activationRoute({ kind: "classic", policy_key: "post_quote_v1" })).toBeNull();
  });
});

describe("opções da entrada comum", () => {
  it("lista todos os tipos ativos; só o pós-cotação exige oportunidade", () => {
    const options = buildActivationOptions({
      flows: [classic, smart, postQuote, { ...classic, id: "off", is_active: false }],
      live: null,
      openOpportunityCount: 0,
    });
    expect(options.map((o) => o.id).sort()).toEqual(["classic", "pq", "smart"]);
    expect(options.find((o) => o.id === "classic")).toMatchObject({
      available: true,
      needsOpportunity: false,
    });
    expect(options.find((o) => o.id === "smart")).toMatchObject({
      available: true,
      needsOpportunity: false,
    });
    // Sem cotação cadastrada o pós-cotação continua disponível: a cotação nasce na ativação.
    expect(options.find((o) => o.id === "pq")).toMatchObject({
      available: true,
      blockedReason: null,
      needsOpportunity: true,
      createsOpportunity: true,
    });
  });

  it("cliente sem cotação: basta dar um nome à cotação para ativar o pós-cotação", () => {
    const [pq] = buildActivationOptions({
      flows: [postQuote],
      live: null,
      openOpportunityCount: 0,
    });
    const base = {
      option: pq ?? null,
      canContact: true,
      contactBlockedReason: null,
      opportunityId: null,
      confirmReplace: false,
      pending: false,
    };
    expect(activationSubmitBlocker({ ...base, newOpportunityTitle: " " })).toContain(
      "Dê um nome à cotação",
    );
    expect(
      activationSubmitBlocker({ ...base, newOpportunityTitle: defaultQuoteTitle("Maria") }),
    ).toBeNull();
    expect(defaultQuoteTitle("Maria")).toBe("Cotação — Maria");
    expect(defaultQuoteTitle(null)).toBe("Cotação");
    const [withQuote] = buildActivationOptions({
      flows: [postQuote],
      live: null,
      openOpportunityCount: 1,
    });
    expect(withQuote?.createsOpportunity).toBe(false);
  });

  it("etapas fixas em andamento dão lugar a qualquer fluxo, só com confirmação", () => {
    const live = { ...liveLegacy, kind: "classic", flow_name: "Novo lead", status: "active" };
    const options = buildActivationOptions({
      flows: [smart, postQuote],
      live,
      openOpportunityCount: 0,
    });
    for (const option of options) {
      expect(option.available).toBe(true);
      expect(option.replacesClassic?.id).toBe("run");
      const base = {
        option,
        canContact: true,
        contactBlockedReason: null,
        opportunityId: null,
        newOpportunityTitle: "Cotação — Maria",
        pending: false,
      };
      expect(activationSubmitBlocker({ ...base, confirmReplace: false })).toContain("Confirme");
      expect(activationSubmitBlocker({ ...base, confirmReplace: true })).toBeNull();
    }
  });

  it("a tela de origem pré-seleciona o acompanhamento pedido", () => {
    const options = buildActivationOptions({
      flows: [classic, smart, postQuote],
      live: null,
      openOpportunityCount: 0,
    });
    expect(defaultActivationOption(options)).toBeNull();
    expect(defaultActivationOption(options, "post_quote")?.id).toBe("pq");
  });

  it("ciclo antigo vira conflito nomeado, nunca substituição automática", () => {
    const options = buildActivationOptions({
      flows: [classic, smart],
      live: liveLegacy,
      openOpportunityCount: 1,
    });
    for (const option of options) {
      expect(option.available).toBe(false);
      expect(option.replacesClassic).toBeNull();
      expect(option.blockedReason).toContain("“Smart antigo” (pausado)");
    }
  });

  it("outro clássico só é substituído com confirmação explícita", () => {
    const live = { ...liveLegacy, kind: "classic", flow_name: "Antigo", status: "active" };
    const [option] = buildActivationOptions({ flows: [classic], live, openOpportunityCount: 0 });
    expect(option?.replacesClassic?.id).toBe("run");
    const base = {
      option: option ?? null,
      canContact: true,
      contactBlockedReason: null,
      opportunityId: null,
      pending: false,
    };
    expect(activationSubmitBlocker({ ...base, confirmReplace: false })).toContain("Confirme");
    expect(activationSubmitBlocker({ ...base, confirmReplace: true })).toBeNull();
  });

  it("o mesmo fluxo já vivo é idempotente: mostra a agenda existente", () => {
    const live = { ...liveLegacy, flow_id: "smart" };
    const [option] = buildActivationOptions({ flows: [smart], live, openOpportunityCount: 0 });
    expect(option).toMatchObject({ available: true, alreadyActive: true });
  });

  it("pré-seleciona só quando há uma única opção disponível", () => {
    const one = buildActivationOptions({
      flows: [classic],
      live: null,
      openOpportunityCount: 0,
    });
    expect(defaultActivationOption(one)?.id).toBe("classic");
    const many = buildActivationOptions({
      flows: [classic, smart],
      live: null,
      openOpportunityCount: 0,
    });
    expect(defaultActivationOption(many)).toBeNull();
  });

  it("recência não é condição; telefone, opt-out e oportunidade são", () => {
    const [pq] = buildActivationOptions({
      flows: [postQuote],
      live: null,
      openOpportunityCount: 2,
    });
    const base = {
      option: pq ?? null,
      canContact: true,
      contactBlockedReason: null,
      opportunityId: null,
      confirmReplace: false,
      pending: false,
    };
    expect(activationSubmitBlocker(base)).toContain("Escolha a oportunidade");
    expect(activationSubmitBlocker({ ...base, opportunityId: "opp" })).toBeNull();
    expect(activationSubmitBlocker({ ...base, opportunityId: "opp", canContact: false })).toContain(
      "telefone",
    );
    expect(
      activationSubmitBlocker({
        ...base,
        opportunityId: "opp",
        contactBlockedReason: "Pediu para não ser contatado.",
      }),
    ).toBe("Pediu para não ser contatado.");
  });
});
