import { describe, expect, it } from "vitest";
import { objectionHold, readyToCloseBlocks, shouldResumeAfterHandoff } from "./handoff-rules";

const now = new Date("2026-12-08T14:00:00Z");

describe("objeção que segura a automação", () => {
  it("objeção recente sem resposta sua trava e pede você", () => {
    expect(
      objectionHold({
        objectionAt: "2026-12-07T16:00:00Z",
        lastOutboundAt: "2026-12-06T10:00:00Z",
        now,
      }),
    ).toBe("blocking");
    expect(objectionHold({ objectionAt: "2026-12-07T16:00:00Z", lastOutboundAt: null, now })).toBe(
      "blocking",
    );
  });

  it("caso real: você respondeu e mandou a cotação depois da objeção → não trava mais", () => {
    expect(
      objectionHold({
        objectionAt: "2026-12-03T23:19:02Z",
        lastOutboundAt: "2026-12-04T00:13:05Z",
        now,
      }),
    ).toBe("none");
  });

  it("objeção antiga sem resposta continua visível, mas não congela o cliente", () => {
    expect(
      objectionHold({
        objectionAt: "2026-09-10T17:53:00Z",
        lastOutboundAt: "2026-09-10T17:52:00Z",
        now,
      }),
    ).toBe("informative");
  });

  it("no limite de sete dias ainda trava; depois disso não", () => {
    expect(objectionHold({ objectionAt: "2026-12-01T14:00:00Z", lastOutboundAt: null, now })).toBe(
      "blocking",
    );
    expect(objectionHold({ objectionAt: "2026-12-01T13:59:00Z", lastOutboundAt: null, now })).toBe(
      "informative",
    );
  });

  it("data ilegível nunca trava", () => {
    expect(objectionHold({ objectionAt: "abc", lastOutboundAt: null, now })).toBe("informative");
    expect(objectionHold({ objectionAt: null, lastOutboundAt: null, now })).toBe("informative");
  });
});

describe("quer fechar", () => {
  it("trava enquanto o cliente falou por último", () => {
    expect(
      readyToCloseBlocks({
        lastInboundAt: "2026-12-08T13:00:00Z",
        lastOutboundAt: "2026-12-08T12:00:00Z",
      }),
    ).toBe(true);
    expect(
      readyToCloseBlocks({ lastInboundAt: "2026-12-08T13:00:00Z", lastOutboundAt: null }),
    ).toBe(true);
  });
  it("não trava quando a última palavra foi sua", () => {
    expect(
      readyToCloseBlocks({
        lastInboundAt: "2026-12-01T20:00:00Z",
        lastOutboundAt: "2026-12-07T10:00:00Z",
      }),
    ).toBe(false);
  });
});

describe("retomada do que a pendência pausou", () => {
  const base = { runStatus: "paused", runPausedAt: "2026-12-08T13:48:39.729Z", stopReason: null };
  it("retoma o ciclo que ela mesma pausou", () => {
    expect(
      shouldResumeAfterHandoff({ ...base, recordedPausedAt: "2026-12-08T13:48:39.729+00:00" }),
    ).toBe(true);
    expect(shouldResumeAfterHandoff({ ...base, recordedPausedAt: undefined })).toBe(true);
  });
  it("nunca retoma pausa sua feita depois, pausa manual do pós-cotação ou ciclo não pausado", () => {
    expect(shouldResumeAfterHandoff({ ...base, recordedPausedAt: "2026-12-08T10:00:00Z" })).toBe(
      false,
    );
    expect(
      shouldResumeAfterHandoff({
        ...base,
        stopReason: "post_quote_manual_pause",
        recordedPausedAt: undefined,
      }),
    ).toBe(false);
    expect(
      shouldResumeAfterHandoff({ ...base, runStatus: "active", recordedPausedAt: undefined }),
    ).toBe(false);
    expect(
      shouldResumeAfterHandoff({ ...base, runStatus: "stopped", recordedPausedAt: undefined }),
    ).toBe(false);
  });
});
