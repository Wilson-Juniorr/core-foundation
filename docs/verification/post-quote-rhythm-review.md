# Pós-cotação no ritmo desenhado — evidências (07/12/2026)

## Diagnóstico confirmado nesta rodada (agregado, sem dados pessoais)
- Nenhum ciclo da base tinha `policy_key = post_quote_v1`; as 9 ativações dos últimos 7 dias estavam no fluxo inteligente de setembro (sem política), nenhuma com oportunidade aberta.
- `rules.ts` casava "mais pra frente" literalmente e registrava espera de 21 dias.
- Publicado: commit 0b2727a (05/12). Jobs: `followup-tick` chama o host `-dev` (prévia) a cada minuto, HTTP 200.

## O que foi alterado
- `src/lib/smart/rules.ts`: `isVagueReturnRequest`, `vagueWindowStillHolds`, teto de 14 dias.
- `drizzle/migrations/0013_post_quote_legacy_adoption.sql`: função transacional de troca.
- `src/lib/smart/post-quote-adoption.ts` / `.server.ts`: plano da próxima data, conferência, troca, releitura de esperas vagas, origem e revisão da espera.
- `src/lib/followup/activation*.ts`, `post-quote-runtime.server.ts`: um fluxo por política; dedicado = mais novo.
- `src/components/smart/legacy-adoption-review.tsx` (Hoje) e bloco de espera em `post-quote-panel.tsx`.
- `src/routes/api.public.hooks.followup-tick.ts`: etapa `vague_waits` (limite 5 por passagem).
- Dado: o fluxo antigo do proprietário recebeu `policy_key` por id. Nenhum ciclo de cliente foi alterado.

## Verificação
- `date-rules.test.ts`: frase real ignorada; contexto ignorado; pedido real mantido com teto; frase sozinha aceita; pista na mesma frase.
- `post-quote-adoption.integration.test.ts` (PGlite, provedor falso, 19 testes): troca com zero e com contatos reais, fluxo dedicado, recusa de envio em curso/incerto sem alterações (também chamando a função direto), rollback por CAS, dupla confirmação, anteriores a dezembro e pausas intocados, opt-out, escolha de cotação, ciclo parado "sem histórico", espera vaga antiga (conferência, rotina, pedido real preservado), "Não foi isso"/"Está certo".
- `stage-a.integration.test.ts`: ciclo trocado segue o motor real (espera a data; prepara o contato lógico seguinte; nenhum envio).
- Navegador com fixtures (`post-quote-rhythm/check_legacy_review.py`, 1440 e 375px): aviso, conferência, etapa obrigatória, troca em lote com recusa visível, escolha de cotação, bloqueio preservado; sem overflow nem erro de página.
- Resultado final de tipos, lint e suíte completa: ver `post-quote-rhythm/results-checks.txt`.

## Não verificado / pendente
- Bloco "de onde veio a espera" na ficha: coberto por testes de serviço; sem captura de tela.
- Nenhuma troca foi executada em clientes reais; nenhum WhatsApp enviado.
- Rede de segurança diária (três verificações restantes), jobs apontando à prévia e publicação: ver roadmap.
