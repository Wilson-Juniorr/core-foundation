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

  it("caso real: releitura do histórico carimba hoje numa objeção já respondida há dias → não trava", () => {
    expect(
      objectionHold({
        objectionAt: "2026-12-08T14:42:33Z",
        lastInboundAt: "2026-12-05T19:28:16Z",
        lastOutboundAt: "2026-12-05T22:47:07Z",
        now: new Date("2026-12-08T14:45:00Z"),
      }),
    ).toBe("none");
  });

  it("cliente voltou a falar depois da sua resposta e a objeção é dessa fala → trava", () => {
    expect(
      objectionHold({
        objectionAt: "2026-12-08T13:05:00Z",
        lastInboundAt: "2026-12-08T13:00:00Z",
        lastOutboundAt: "2026-12-05T22:47:07Z",
        now,
      }),
    ).toBe("blocking");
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
  it("nunca retoma pausa sua feita depois nem ciclo não pausado", () => {
    expect(shouldResumeAfterHandoff({ ...base, recordedPausedAt: "2026-12-08T10:00:00Z" })).toBe(
      false,
    );
    expect(
      shouldResumeAfterHandoff({ ...base, runStatus: "active", recordedPausedAt: undefined }),
    ).toBe(false);
    expect(
      shouldResumeAfterHandoff({ ...base, runStatus: "stopped", recordedPausedAt: undefined }),
    ).toBe(false);
  });
  it("pós-cotação 'pausado por você' só volta com prova de que foi a pendência", () => {
    const manual = { ...base, stopReason: "post_quote_manual_pause", recordedPausedAt: undefined };
    // sem prova nenhuma: é pausa sua, fica como está
    expect(shouldResumeAfterHandoff(manual)).toBe(false);
    // caso real: pausado um segundo depois de a pendência nascer
    expect(
      shouldResumeAfterHandoff({
        ...manual,
        runPausedAt: "2026-12-08T14:45:03.176Z",
        itemFirstDetectedAt: "2026-12-08T14:45:02.179Z",
      }),
    ).toBe(true);
    // pausa sua horas depois de a pendência nascer
    expect(
      shouldResumeAfterHandoff({
        ...manual,
        runPausedAt: "2026-12-08T18:00:00Z",
        itemFirstDetectedAt: "2026-12-08T14:45:02.179Z",
      }),
    ).toBe(false);
  });
});
