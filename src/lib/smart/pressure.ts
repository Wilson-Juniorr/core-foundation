import { countTouches } from "@/lib/automation/touches";

/**
 * Pressão conta contatos, não mensagens: uma cotação enviada como texto + dois
 * PDFs + áudio em poucos minutos é UM contato. Contar mensagem por mensagem
 * estourava o limite logo após a cotação e adiava o acompanhamento por dias.
 */
export function pressureCounts(
  outbound: { sent_at: string; message_type?: string | null }[],
  lastInboundAt: string | null,
): { outboundTouches: number; unansweredTouches: number; audioTouches: number } {
  const inboundMs = lastInboundAt ? new Date(lastInboundAt).getTime() : null;
  const after =
    inboundMs === null || Number.isNaN(inboundMs)
      ? outbound
      : outbound.filter((row) => new Date(row.sent_at).getTime() > inboundMs);
  return {
    outboundTouches: countTouches(outbound.map((row) => row.sent_at)),
    unansweredTouches: countTouches(after.map((row) => row.sent_at)),
    audioTouches: countTouches(
      outbound.filter((row) => row.message_type === "audio").map((row) => row.sent_at),
    ),
  };
}
