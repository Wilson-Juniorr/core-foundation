# Revisão — ativação imediata do pós-cotação com envio protegido

Base preservada: `a5dc9ff` (redesign, estratégia comercial, pitches e guards). Nenhum cliente real, mensagem, credencial, job ou destinatário foi alterado. Nenhum WhatsApp foi enviado. A aplicação não foi publicada nesta rodada.

## Diagnóstico da barreira

Na base atual não existe uma recusa de ativação por 48 horas nem uma mensagem literal “dentro de dois dias”. `HUMAN_INTERVENTION_COOLDOWN_HOURS` continua igual a **24** em `src/lib/smart/rules.ts` e o pré-envio continua produzindo `defer`; essa regra não foi removida nem enfraquecida.

A barreira funcional encontrada estava em `startSmartFlow`:

- `owner = human`, `next_responsible = human` ou qualquer compromisso humano eram tratados como uma única condição;
- nesse caso, o ciclo pós-cotação nascia `paused / needs_human`;
- `next_evaluation_at` e a próxima ação no CRM ficavam nulos;
- portanto, uma conversa conduzida pelo corretor podia deixar a ativação sem agenda e sem reavaliação, embora a intenção de acompanhar já devesse poder ser armada;
- `owner = human` sozinho não comprova dívida de resposta. A pergunta pendente e a promessa humana continuam sendo decididas pelo árbitro único `decideReturn`.

Outras políticas foram distinguidas: a janela 09–19 e o intervalo de 36 horas pertencem ao fluxo; pressão pode adiar avaliação/envio; o cooldown humano adia avaliação/envio; o fallback de retomada usa dois dias úteis; nenhum deles foi convertido em bloqueio de inscrição. Não é possível atribuir a mensagem relatada somente ao publicado antigo sem o texto/captura da recusa; a causa comprovada nesta base é a criação pausada e sem agenda acima.

## Comportamento implementado

- Ativar **arma** o acompanhamento e nunca envia de forma síncrona. O ciclo começa com `contacts_done = 0`.
- Conversa recente permite inscrição imediata com data futura persistida e motivo `Ativo · aguardando intervalo da conversa recente` quando o cooldown ainda está em curso.
- `planPostQuoteActivation`, compartilhado pela previsão da ficha e pela gravação no backend, calcula o piso fixo como o máximo entre:
  - ativação + 24 horas;
  - última mensagem humana conhecida + 24 horas;
  - prazo explícito pendente do cliente.
- O resultado prefere 10h em São Paulo, em dia útil, respeita feriados e a interseção das janelas. Prazo explícito posterior preserva hora e minutos; se estiver fora do dia/janela, vai ao primeiro horário permitido.
- A data gravada deriva dos timestamps/evidências da ativação. Ticks repetidos não recalculam `agora + intervalo` nem deslocam `next_contact_at`.
- Pergunta real ou promessa humana pendente arma o ciclo em espera, com responsável humano, motivo concreto e revisão futura. O vencimento do cooldown não libera envio: o árbitro de retomada e o pré-envio continuam soberanos.
- Uma ativação repetida para o mesmo ciclo retorna `existing`, sem resetar agenda, contador, pausa ou aprovação. O índice `followup_runs_one_live_post_quote_per_contact` impede duas corridas de criarem dois ciclos pós-cotação vivos para o mesmo cliente.
- Opt-out, cliente arquivado, oportunidade fechada, conflito legado, envio incerto e adoção legada não atômica continuam bloqueando conforme suas regras.
- O campo **“O que ficou combinado?”** é opcional. Ausência de histórico não exige texto nem aprovação por si só.
- O evento `smart_flow_started` guarda fonte e timestamps da solicitação, evidência da conversa recente, próxima data/motivo/responsável e origem da proposta somente quando declarada pelo corretor ou encontrada no histórico. Não grava resumo ou proposta presumida.

## Migração

`0011_post_quote_activation_idempotency.sql` foi aplicada ao banco do projeto. É somente um índice parcial novo; não atualiza linhas, contadores, pausas ou ciclos. Publicação do código ainda é necessária para a interface e o backend usarem a correção no ambiente publicado.

## Evidências automatizadas

- 11 testes puros novos de planejamento: 23h/47h, ausência de histórico, prazo posterior com minutos, domingo, feriado, interseção de janelas, ausência de deriva, saudação versus pergunta e promessa humana.
- 8 integrações novas no motor real + PostgreSQL isolado + provider falso: ativação após conversa humana, zero envio, agenda sem deriva, espera humana, concorrência/retry, evento factual, retomada sem encurtar prazo, arquivo e opt-out; aprovação explícita e pausa manual permanecem preservadas.
- Suíte completa final: **273/273 testes em 25 arquivos**, dois workers, 154,69s. Uma regressão intermediária de versão de contexto foi detectada, corrigida como atualização operacional sem bump e a suíte inteira foi repetida com sucesso.
- Tipos: `bunx --bun tsgo --noEmit`, zero erros após a última alteração.
- Lint global: zero erros e os mesmos sete avisos preexistentes de Fast Refresh.
- Build do preview pelo harness: `build OK` após as correções; a entrada final é conferida novamente antes do commit.
- Logs: `post-quote-activation/tests.log`, `post-quote-activation/typecheck.log` e `post-quote-activation/lint.log`.
- Nenhum teste usa WhatsApp ou dados reais.

## Navegador com rotas reais e fixtures

O harness temporário existente do redesign foi reutilizado e removido depois. Em Chromium **1440×1000** e **375×812**:

1. Hoje, busca/filtros e Clientes;
2. ficha → Acompanhamento → previsão com data e motivo reais da fixture;
3. campo opcional preenchido → Ativar pós-cotação;
4. estado `Ativo`, `0 de 8`, mesma data e motivo, sem evento de envio;
5. espera humana real → `Resolver pendência com você`; retomada e reagendamento desabilitados;
6. conversa → devolução ao agente pelo comando existente;
7. envio incerto resolvido pela fixture e estados loading/erro/vazio;
8. zero `pageerror` e zero overflow horizontal nas duas larguras.

Capturas: `post-quote-activation/activation-preview-1440.png` e `post-quote-activation/activation-preview-375.png`. Log: `post-quote-activation/journey.log`.

## Limites da verificação

- Fixtures verificam a experiência e as respostas; as regras de banco/provider são verificadas nos testes isolados, não em clientes reais.
- Cron publicado, retomada pela IA hospedada e envio real não foram exercidos. Isso depende de revisão, publicação e roteiro controlado pelo usuário.
- Cron/produção, latência e adoção transacional legada continuam bloqueadores separados, sem alteração nesta entrega.
