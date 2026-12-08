import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PostQuotePanel } from "./post-quote-panel";

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({}),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: vi.fn() }));
vi.mock("@/components/followup/activate-followup-dialog", () => ({
  ActivateFollowupDialog: () => null,
}));
vi.mock("@/lib/post-quote.functions", () => ({
  activatePostQuoteFn: vi.fn(),
  controlPostQuoteFn: vi.fn(),
  postQuoteViewFn: vi.fn(),
  resolvePostQuoteFn: vi.fn(),
  reviewCustomerWaitFn: vi.fn(),
}));

const openA = { id: "a", title: "Cotação A", status: "open" };
const openB = { id: "b", title: "Cotação B", status: "open" };

function render(opportunities: (typeof openA)[]) {
  return renderToStaticMarkup(
    <PostQuotePanel
      contactId="contact"
      opportunities={opportunities}
      onCreateOpportunity={vi.fn()}
    />,
  );
}

describe("seleção da oportunidade do pós-cotação", () => {
  it("sem cotação cadastrada, a ativação continua disponível e cria a cotação junto", () => {
    const html = render([]);
    expect(html).toContain("ainda não tem cotação cadastrada");
    expect(html).toMatch(
      /<button(?![^>]*\sdisabled="")[^>]*>(?:(?!<\/button>)[\s\S])*Ativar acompanhamento/,
    );
    expect(html).toContain("Nova oportunidade");
  });

  it("distingue uma ficha com oportunidades encerradas", () => {
    const html = render([{ ...openA, status: "won" }]);
    expect(html).toContain("fechadas ou arquivadas");
    expect(html).toContain("Ativar acompanhamento");
    expect(html).toContain("Nova oportunidade");
  });

  it("permite ativar com a única oportunidade aberta", () => {
    expect(render([openA])).toMatch(
      /<button(?![^>]*\sdisabled="")[^>]*>(?:(?!<\/button>)[\s\S])*Ativar pós-cotação/,
    );
  });

  it("exige a seleção quando há duas oportunidades abertas", () => {
    expect(render([openA, openB])).toMatch(
      /<button[^>]*\sdisabled=""[^>]*>(?:(?!<\/button>)[\s\S])*Ativar pós-cotação/,
    );
  });
});
