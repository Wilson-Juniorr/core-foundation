import { createFileRoute } from "@tanstack/react-router";

/**
 * Executor do motor de follow-up.
 *
 * É chamado por um agendador no banco (pg_cron + pg_net) a cada minuto, ou seja,
 * roda no servidor mesmo sem nenhum browser aberto. Cada chamada apenas procura
 * ações vencidas (`status = scheduled` e `scheduled_for <= now`) e as processa
 * com claim atômico, portanto duas execuções simultâneas são seguras.
 *
 * Autenticação: somente o secret server-side `FOLLOWUP_CRON_SECRET`.
 */
export const Route = createFileRoute("/api/public/hooks/followup-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authorizeCronRequest } = await import("@/lib/cron-auth.server");
        const denied = authorizeCronRequest(request);
        if (denied) return denied;

        const { runTickStages } = await import("@/lib/followup/tick");
        let recoveryHealthy = true;
        const { results, errors } = await runTickStages([
          [
            "watchdog",
            async () => {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { runConnectionWatchdog } = await import("@/lib/system/watchdog.server");
              return runConnectionWatchdog(supabaseAdmin);
            },
          ],
          [
            "recovery",
            async () => {
              try {
                const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
                const { recoverOrphanSmartApprovals, recoverStaleSmartActions } =
                  await import("@/lib/smart/recovery.server");
                const stale = await recoverStaleSmartActions(supabaseAdmin, 5);
                const orphans = await recoverOrphanSmartApprovals(
                  supabaseAdmin,
                  Math.max(0, 5 - stale.recovered),
                );
                return { ...stale, orphan_approvals: orphans.recovered };
              } catch (error) {
                // Sem conseguir separar rascunhos antigos, o dispatch não os
                // dispara nesta passagem. As demais etapas continuam.
                recoveryHealthy = false;
                throw error;
              }
            },
          ],
          [
            "vague_waits",
            async () => {
              // Esperas vagas que não eram pedido de retorno deixam de segurar a agenda.
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { releaseStaleVagueWaits } =
                await import("@/lib/smart/post-quote-adoption.server");
              return releaseStaleVagueWaits(supabaseAdmin, 5);
            },
          ],
          [
            "dispatch",
            async () => {
              if (!recoveryHealthy) return { skipped: true, reason: "recovery_failed" };
              const { runDueActions } = await import("@/lib/followup/engine.server");
              return runDueActions(25);
            },
          ],
          [
            "smart",
            async () => {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { evaluateDueSmartRuns } = await import("@/lib/smart/engine.server");
              return evaluateDueSmartRuns(supabaseAdmin, 20);
            },
          ],
          [
            "handoff",
            async () => {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { processReturns } = await import("@/lib/smart/return.server");
              const { dispatchOwnerAlerts, queueStuckAlerts, queueWaitingAlerts } =
                await import("@/lib/smart/owner-alerts.server");
              const returns = await processReturns(supabaseAdmin, 20);
              const waiting = await queueWaitingAlerts(supabaseAdmin);
              const stuck = await queueStuckAlerts(supabaseAdmin);
              const alerts = await dispatchOwnerAlerts(supabaseAdmin);
              return { ...returns, waiting, stuck, alerts };
            },
          ],
        ]);

        return Response.json(
          { ok: errors.length === 0, stages: results, errors },
          { status: errors.length === 0 ? 200 : 500 },
        );
      },

      GET: async () => new Response("ok"),
    },
  },
});
