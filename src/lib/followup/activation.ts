/**
 * Entrada comum "Ativar acompanhamento" (funções puras, testadas).
 *
 * A rota de cada fluxo vem só de `kind` e `policy_key` persistidos — nunca do
 * nome. Recência de conversa não entra aqui: ela só ajusta o primeiro envio,
 * conforme as regras de cada fluxo, no agendamento e no pré-envio.
 */
export const POST_QUOTE_POLICY_KEY = "post_quote_v1";

export type ActivationRoute = "classic" | "smart" | "post_quote";

export const ACTIVATION_ROUTE_LABELS: Record<ActivationRoute, string> = {
  classic: "Etapas fixas",
  smart: "Inteligente",
  post_quote: "Pós-cotação",
};

export type ActivatableFlow = {
  id: string;
  name: string;
  description: string | null;
  kind: string;
  policy_key: string | null;
  is_active: boolean;
  step_count: number;
};

export type LiveRunSummary = {
  id: string;
  flow_id: string;
  flow_name: string;
  kind: string;
  policy_key: string | null;
  status: string;
  opportunity_id: string | null;
};

export type ActivationOption = {
  id: string;
  name: string;
  description: string | null;
  route: ActivationRoute;
  detail: string;
  available: boolean;
  /** Condição concreta que impede, com a ação corretiva. */
  blockedReason: string | null;
  /** O mesmo fluxo já está em andamento: ativar de novo só mostra a agenda existente. */
  alreadyActive: boolean;
  /** Bloqueado pelo ciclo vivo deste cliente (mensagem completa em liveRunConflictMessage). */
  blockedByLive: boolean;
  /** Só um fluxo de etapas fixas em andamento pode ser encerrado, e só com confirmação explícita. */
  replacesClassic: LiveRunSummary | null;
  needsOpportunity: boolean;
  /** Pós-cotação sem cotação cadastrada: ela é criada junto com a ativação. */
  createsOpportunity: boolean;
};

export const QUOTE_TITLE_MIN = 2;
export const QUOTE_TITLE_MAX = 120;

export function defaultQuoteTitle(contactName: string | null | undefined): string {
  const name = (contactName ?? "").trim();
  return (name ? `Cotação — ${name}` : "Cotação").slice(0, QUOTE_TITLE_MAX);
}

export function activationRoute(flow: {
  kind: string;
  policy_key: string | null;
}): ActivationRoute | null {
  if (flow.kind === "classic") return flow.policy_key === null ? "classic" : null;
  if (flow.kind === "smart") {
    if (flow.policy_key === null) return "smart";
    if (flow.policy_key === POST_QUOTE_POLICY_KEY) return "post_quote";
  }
  return null;
}

/**
 * Fluxos com a mesma política são o mesmo acompanhamento para quem ativa: fica só
 * o mais novo (o dedicado), para ninguém escolher um duplicado por engano.
 */
export function onePerPolicy<T extends { policy_key: string | null; created_at: string }>(
  flows: T[],
): T[] {
  const newest = new Map<string, T>();
  for (const flow of flows) {
    if (flow.policy_key === null) continue;
    const current = newest.get(flow.policy_key);
    if (!current || flow.created_at > current.created_at) newest.set(flow.policy_key, flow);
  }
  return flows.filter((flow) => flow.policy_key === null || newest.get(flow.policy_key) === flow);
}

const STATUS_WORDS: Record<string, string> = { active: "em andamento", paused: "pausado" };

export function liveRunLabel(run: Pick<LiveRunSummary, "flow_name" | "status">): string {
  return `“${run.flow_name}” (${STATUS_WORDS[run.status] ?? run.status})`;
}

/** Mensagem única de conflito: nomeia o ciclo existente e diz o que fazer. Nada é cancelado. */
export function liveRunConflictMessage(
  run: Pick<LiveRunSummary, "flow_name" | "status" | "kind" | "policy_key">,
): string {
  const legacySmart = run.kind === "smart" && run.policy_key === null;
  return (
    `Já existe ${liveRunLabel(run)} nesta conversa. ` +
    (legacySmart
      ? "É um acompanhamento do agente antigo; para trazê-lo ao ritmo do pós-cotação, use “Conferir acompanhamentos antigos” em Hoje. "
      : "") +
    "Para ativar outro, encerre o atual em Acompanhamento. Nada foi alterado."
  );
}

function isSameCycle(flow: ActivatableFlow, route: ActivationRoute, live: LiveRunSummary) {
  if (live.flow_id !== flow.id) return false;
  // Pós-cotação: o mesmo fluxo com outra oportunidade é outro ciclo.
  return route !== "post_quote" || live.policy_key === POST_QUOTE_POLICY_KEY;
}

export function buildActivationOptions(input: {
  flows: ActivatableFlow[];
  live: LiveRunSummary | null;
  openOpportunityCount: number;
}): ActivationOption[] {
  const options: ActivationOption[] = [];
  for (const flow of input.flows) {
    if (!flow.is_active) continue;
    const route = activationRoute(flow);
    if (!route) continue;
    const detail =
      route === "classic"
        ? `${ACTIVATION_ROUTE_LABELS.classic} · ${flow.step_count} etapa(s)`
        : ACTIVATION_ROUTE_LABELS[route];
    let blockedReason: string | null = null;
    let blockedByLive = false;
    let alreadyActive = false;
    let replacesClassic: LiveRunSummary | null = null;

    if (route === "classic" && flow.step_count === 0) {
      blockedReason = "Este fluxo ainda não tem etapas. Adicione etapas em Follow-ups.";
    } else if (input.live && isSameCycle(flow, route, input.live)) {
      alreadyActive = true;
    } else if (input.live) {
      const liveIsClassic = input.live.kind === "classic" && input.live.policy_key === null;
      // Etapas fixas não guardam contagem nem compromisso: podem dar lugar a qualquer
      // fluxo, sempre com confirmação. Ciclos inteligentes nunca são trocados por aqui.
      if (liveIsClassic) replacesClassic = input.live;
      else {
        blockedReason = liveRunConflictMessage(input.live);
        blockedByLive = true;
      }
    }

    options.push({
      id: flow.id,
      name: flow.name,
      description: flow.description,
      route,
      detail,
      available: blockedReason === null,
      blockedReason,
      blockedByLive,
      alreadyActive,
      replacesClassic,
      needsOpportunity: route === "post_quote",
      createsOpportunity:
        route === "post_quote" &&
        blockedReason === null &&
        !alreadyActive &&
        input.openOpportunityCount === 0,
    });
  }
  const order: Record<ActivationRoute, number> = { post_quote: 0, smart: 1, classic: 2 };
  return options.sort(
    (a, b) =>
      Number(b.available) - Number(a.available) ||
      order[a.route] - order[b.route] ||
      a.name.localeCompare(b.name, "pt-BR"),
  );
}

/**
 * Uma única opção disponível é pré-selecionada; várias exigem escolha — exceto
 * quando a tela de origem já diz qual acompanhamento a pessoa pediu.
 */
export function defaultActivationOption(
  options: ActivationOption[],
  preferRoute: ActivationRoute | null = null,
): ActivationOption | null {
  const available = options.filter((option) => option.available);
  if (preferRoute) {
    const preferred = available.filter((option) => option.route === preferRoute);
    if (preferred.length === 1) return preferred[0] ?? null;
  }
  return available.length === 1 ? (available[0] ?? null) : null;
}

export function activationSubmitBlocker(input: {
  option: ActivationOption | null;
  canContact: boolean;
  contactBlockedReason: string | null;
  opportunityId: string | null;
  newOpportunityTitle?: string;
  confirmReplace: boolean;
  pending: boolean;
}): string | null {
  if (input.contactBlockedReason) return input.contactBlockedReason;
  if (!input.canContact)
    return "Cadastre um telefone válido com DDD para acompanhar pelo WhatsApp.";
  if (!input.option) return "Escolha um fluxo para continuar.";
  if (!input.option.available) return input.option.blockedReason;
  if (input.option.createsOpportunity) {
    if ((input.newOpportunityTitle ?? "").trim().length < QUOTE_TITLE_MIN)
      return "Dê um nome à cotação que este pós-cotação vai acompanhar.";
  } else if (input.option.needsOpportunity && !input.option.alreadyActive && !input.opportunityId)
    return "Escolha a oportunidade (cotação) que este pós-cotação vai acompanhar.";
  if (input.option.replacesClassic && !input.confirmReplace)
    return `Confirme o encerramento de ${liveRunLabel(input.option.replacesClassic)} para iniciar este fluxo.`;
  if (input.pending) return "Ativando…";
  return null;
}
