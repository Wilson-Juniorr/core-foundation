# Revisão técnica de f77ffcf — 03/12/2026

## Escopo e resultado

Correção incremental sobre o estado existente, sem importação de PR, consulta de dados operacionais, alteração de clientes, envio WhatsApp ou publicação. Nenhuma migração foi criada/aplicada.

### 1. Recuperação de ações antigas

- A seleção aceita somente `send_state IS NULL` ou `rejected`, e exige `send_started_at`, `message_id` e `executed_at` nulos. Rejeição com vestígio de tentativa/recibo também fica fora da recuperação automática; a regra é deliberadamente conservadora.
- A mesma whitelist e os mesmos campos nulos fazem parte do **UPDATE atômico**, junto do CAS de status e `updated_at`. Não basta validar o SELECT.
- `accepted`, `sent`, `delivered`, `read`, `started`, `uncertain` e qualquer estado desconhecido permanecem intactos para reconciliação. Nada aqui autoriza seu reenvio.
- Os filtros de transporte são aplicados **antes do LIMIT 5**, com desempate por ID. Sete itens inseguros anteriores não impedem recuperar um rascunho elegível posterior.
- Escalonamento de dois minutos usa o número de recuperações efetivas, não o índice de candidatos. Erros de atualização da avaliação agora são propagados.
- A recuperação de estados órfãos também verifica transportes em ações `failed`, `cancelled` e `stale`, em vez de presumir que não há envio fora dos status pendentes. Um registro histórico `sent/accepted` com referência de mensagem e execução não é confundido com tentativa pendente.
- `skipped_uncertain` permanece compatível, mas conta apenas rejeições defensivas depois da seleção; não é o total de transportes excluídos pelo filtro SQL.

### 2. Adoção de política legada: indisponível

Foi usada a alternativa segura autorizada na revisão: **não disponibilizar adoção até garantir atomicidade**.

- `adoptLegacyPostQuoteRun` recusa sem ler/escrever no banco.
- `activatePostQuote` detecta o legado e recusa **antes** de sincronizar histórico, tratar opt-out com escrita, invalidar rascunhos ou executar CAS/auditoria de adoção.
- Pausa manual, contagem, política, rascunho, aprovação explícita e agenda permanecem inalterados, inclusive sob duas chamadas concorrentes.
- Novas ativações sem run legado continuam funcionando; a suspensão não cria um ciclo substituto.
- Não se reivindica uma transação de adoção implementada nem teste de rollback SQL dela: a operação foi removida do caminho executável. Reabilitação exige RPC transacional coordenado com o dispatcher, CAS do run e de transportes, validação de recibos/tentativas em **todos** os status e testes com conexões PostgreSQL concorrentes. Não usar nomes de fluxo como evidência nem migrar registros em massa.

### 3. Lint: causa reproduzida

- O lint anterior incluía os bundles compilados de `.oj-cache/v1/start/client-chunks` e `plugin-host.mjs` (incluindo bundles de aproximadamente 2 MB).
- Comparação com a lista antiga de exclusões, carregada em configuração temporária fora do projeto, excedeu 120 segundos e foi encerrada pelo ambiente. O diagnóstico chegou ao arquivo gerado `analytics-DJlogCrl.js`; registrou 38,7 segundos até ler `plugin-host.mjs` e 41,5 segundos até ler esse chunk.
- A configuração definitiva ignora apenas caches/saídas geradas: `.oj-cache`, `.tanstack`, `.nitro`, `.wrangler`, além das exclusões preexistentes. Não houve alteração/desativação de regras nem exclusão de fonte adicional.
- `eslint .` completo terminou normalmente; não foi necessário dividir arquivos rastreados em lotes.

## Evidências de validação

| Etapa independente                                 | Resultado                                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------------- |
| `node node_modules/eslint/bin/eslint.js . --debug` | exit 0; 282 arquivos; 0 erros, 7 warnings preexistentes de Fast Refresh          |
| `oj typecheck -b --noEmit`                         | exit 0; nenhuma falha de tipos                                                   |
| `bunx vitest run --maxWorkers=2`                   | exit 0; **207/207 testes**, **22/22 arquivos**, 84,40 s                          |
| Compilação automática do preview (harness)         | `build OK` após as alterações; não equivale à confirmação de um bundle publicado |

Nenhum `check` monolítico foi executado. Lint, tipos e suíte foram executados separadamente, sem executar trabalhos pesados em paralelo. O build CLI de produção não foi executado manualmente: este ambiente exige usar a compilação automática do harness. A validação do bundle de produção permanece explícita como pré-requisito de implantação, não como teste concluído.

Regressões exercitam lógica real + SQL PGlite isolado + relógio controlado + provedor falso:

- Whitelist, rejeição com vestígios e aceite/estados inconsistentes.
- Mais de cinco itens não recuperáveis antes do elegível.
- Dispatcher real `begin_automation_dispatch` ganha entre SELECT/UPDATE: recuperação afeta zero linhas, mesmo sem trigger de `updated_at`.
- Aceite inconsistente ganha entre SELECT/UPDATE sem timestamp/recibo: whitelist impede invalidação.
- Recuperação ganha primeiro: dispatcher real não inicia.
- Adoção recusada concorrente sem efeitos, inclusive pausa/aprovação explícita e tentativa incerta em status não pendentes.
- Suíte preserva ciclo de oito contatos, primeira mensagem >=24h, resposta nova, compromissos, idempotência, tarefas manuais e resolução de envio incerto.

A simulação de interleaving no PGlite confirma os predicados de CAS e o RPC real, mas não substitui ensaio de locks com múltiplas conexões em PostgreSQL hospedado. Não houve navegação em fichas reais nesta revisão de código/persistência.

## Arquivos principais

- `src/lib/smart/recovery.server.ts`
- `src/lib/smart/post-quote-adoption.server.ts`
- `src/lib/smart/post-quote-runtime.server.ts`
- `src/lib/smart/stage-a.integration.test.ts`
- `eslint.config.js`, `AGENTS.md`, `roadmap.md`

## Antes de implantar

1. Revisão técnica deste diff; adoção legada permanece indisponível.
2. Confirmar build de produção/publicação quando autorizada a execução — **não publicado nesta rodada**.
3. Confirmar resposta HTTP do cron/handler e reconciliação de recibos no ambiente publicado, sem assumir que `cron.job_run_details.status = succeeded` comprova execução do handler.
4. Testes reais de WhatsApp somente no roteiro com contato controlado pelo proprietário e aprovação/envio sob seu controle; não foram usados como validação desta alteração.
