# Ativação comum de acompanhamento — revisão técnica

Base: `781bfd1`. Escopo: entrada única "Ativar acompanhamento" para todos os fluxos ativos, sem gate de recência.
Somente preview; nada publicado, nenhum cliente real alterado, nenhum WhatsApp enviado.

## Causa real de "não ativa" (diagnóstico agregado, sem dados pessoais)

Dados atuais: 1 fluxo clássico ativo (18 etapas), 3 inteligentes ativos (1 é o pós-cotação). 23 contatos têm ciclo vivo:
8 clássicos (7 ativos, 1 pausado) e 15 Smart antigos sem política (4 ativos, 11 pausados).

1. **UI estreitada (781bfd1)**: o botão principal só levava ao pós-cotação; clássico e Smart ficavam em "Outros fluxos", em diálogos separados, sem pré-seleção. Select vazio desabilitava o botão (causa do print), mas não a única.
2. **Bloqueio total por ciclo Smart antigo**: com qualquer run inteligente vivo, o diálogo clássico ficava desabilitado (`hasProtectedRun`), o Smart devolvia "conflito" genérico e o pós-cotação caía na adoção legada suspensa. Para esses 15 contatos nenhuma entrada ativava, sem dizer qual ciclo bloqueava.
3. **Substituição automática perigosa**: `startFlow(replaceExisting)` cancelava qualquer run vivo, inclusive inteligente, e o diálogo mandava `replaceExisting=hasActiveRun` sem confirmação.
4. **Rota por nome**: pós-cotação era identificado por `name = "Pós-cotação · política v1"` em `startSmartFlow`, `activatePostQuote` e nos filtros de UI; o motor clássico aceitava um id de fluxo inteligente e respondia "não possui etapas".
5. **Recência**: nenhum gate no servidor (o pré-envio já adia por conversa ativa/resposta manual). Só existia o aviso de 3 dias no diálogo; removido.
6. **Baseline de resposta (clássico)**: correto. Nos últimos 45 dias, 19 clássicos pararam por `customer_replied`; em todos a primeira resposta tem `sent_at` posterior a `started_at` (6 s a 13 dias) e foi gravada 2–3 s após o envio do cliente. Nenhuma parada por mensagem anterior à ativação.

## O que mudou

- `followup_flows.policy_key` (migração `0012`, aplicada): rota explícita; o fluxo de pós-cotação foi marcado uma vez. Check: só `smart` pode ter política, e só `post_quote_v1`.
- `src/lib/followup/activation.ts` (puro, testado): rota por `kind`+`policy_key`, opções, conflito nomeado, pré-seleção única, motivo concreto de bloqueio.
- `activateFollowupFn` → `activation.server.ts`: lê o fluxo, delega a `startFlow` / `startSmartFlow` / `activatePostQuote`, devolve status persistido, próxima data e motivo. Oportunidade só no pós-cotação (uma aberta é usada; nenhuma/várias explicam a correção).
- Motores: clássico recusa fluxo inteligente; mesmo fluxo vivo → devolve o ciclo existente (retry/duplo clique/corrida no índice); substitui apenas outro clássico com `replaceClassic` explícito; conflito nomeia ciclo e status. Smart: guarda por `policy_key`, idempotência do mesmo fluxo, conflito nomeado.
- UI: `ActivateFollowupDialog` na ficha, conversa (painel), Central de Atenção; cadastro de cliente usa a mesma lista/serviço. Estados carregando/erro/vazio distintos; erro do servidor aparece no diálogo.
- Removidos `StartFollowupDialog`, `StartSmartFlowDialog`, `classic-start.ts`.

## Guardas preservadas
Opt-out/automação/WhatsApp desligados, arquivado, telefone inválido, tenant (`user_id` em todas as leituras; posse do contato conferida com a sessão), pendência humana (pré-envio), pausa explícita, entrega incerta, cooldown/conversa ativa no pré-envio, regras 24h/8 contatos só no pós-cotação, adoção legada suspensa.

## Testes
- `activation.test.ts` (7) e `activation.integration.test.ts` (14, PGlite + provedor falso): clássico com resposta há 2/24/48h; resposta anterior não para / posterior para; Smart sem oportunidade; pós-cotação com conversa de hoje (contador 0, data ≥ +24h); pós-cotação sem/várias oportunidades; telefone sem conversa; fluxo desativado; concorrência e retry = um ciclo; Smart antigo preservado; clássico substituído só com confirmação; Smart no motor clássico recusado; opt-out. `sendText`/`sendMedia` nunca chamados.
- Suíte completa: 27 arquivos, 294/294. Lint dos arquivos alterados: 0 erros. Tipos/build: entrada do harness.
- Navegador (fixtures, `followup-activation/check_activation.py`, 1440 e 375): três tipos listados sem pré-seleção; clássico → API → "Acompanhamento ativo" com data; pós-cotação com oportunidade pré-selecionada; erro do servidor inline; conflito com Smart antigo nomeado e nada selecionável; vazio/erro/carregando. Sem overflow nem erro de página.

## Depende de publicação
O publicado ainda roda o código antigo. A migração já está no banco compartilhado (coluna nova anulável, compatível com o código antigo).
