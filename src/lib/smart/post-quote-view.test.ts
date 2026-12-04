import { describe, expect, it } from "vitest";
import { postQuoteOperationalView, type PostQuoteSignal } from "./post-quote-view";

function signal(extra: Partial<PostQuoteSignal> = {}): PostQuoteSignal {
  return {
    run: {
      status: "active",
      next_contact_at: "2026-12-04T13:00:00Z",
      next_contact_reason: "Cadência",
      next_contact_responsible: "system",
      last_contact_accepted_at: null,
    },
    action: null,
    reviews: 0,
    ...extra,
  };
}

describe("apresentação operacional do pós-cotação", () => {
  it("human responsibility stays a reply action instead of automatic evaluation", () => {
    const view = postQuoteOperationalView(
      signal({ run: { ...signal().run, next_contact_responsible: "human" } }),
    );
    expect(view?.mode).toBe("needs_you");
    expect(view?.nextAction).toBe("Responder cliente");
  });
  it("follow-up seguro aparece como automático", () => {
    expect(postQuoteOperationalView(signal())).toMatchObject({
      mode: "automatic",
      responsible: "Agente",
    });
  });

  it("aprovação, pausa e revisão de data ficam com você", () => {
    expect(postQuoteOperationalView(signal({ reviews: 1 }))?.mode).toBe("needs_you");
    expect(
      postQuoteOperationalView(
        signal({
          action: {
            status: "needs_approval",
            scheduled_for: "2026-12-04T13:00:00Z",
            decision_reason: "Revise",
            send_state: null,
            last_error: null,
          },
        }),
      )?.mode,
    ).toBe("needs_you");
    expect(
      postQuoteOperationalView(signal({ run: { ...signal().run, status: "paused" } }))?.mode,
    ).toBe("needs_you");
  });

  it("espera humana real não oferece retomada automática", () => {
    const view = postQuoteOperationalView(
      signal({
        run: {
          ...signal().run,
          status: "paused",
          smart_state: "needs_human",
          stop_reason: null,
          next_contact_responsible: "human",
        },
      }),
    );
    expect(view?.nextAction).toBe("Resolver pendência com você");
  });

  it("envio incerto exige verificação e falha de mídia não afirma leitura", () => {
    const uncertain = postQuoteOperationalView(
      signal({
        action: {
          status: "blocked",
          scheduled_for: "2026-12-04T13:00:00Z",
          decision_reason: null,
          send_state: "uncertain",
          last_error: null,
        },
      }),
    );
    expect(uncertain?.reason).toContain("Sem confirmação");
    const media = postQuoteOperationalView(
      signal({
        action: {
          status: "blocked",
          scheduled_for: "2026-12-04T13:00:00Z",
          decision_reason: null,
          send_state: null,
          last_error: "audio_unavailable",
        },
      }),
    );
    expect(media?.reason).toContain("não foi considerado como lido");
  });
});
