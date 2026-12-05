# Descoberta do pós-cotação — revisão em preview

## Causa e regra

A captura descrita mostra o modal clássico, sem seleção. Na base anterior,
`disabled={!flowId || !canStart || startMutation.isPending}` já bastava para
desabilitar o botão por ausência de fluxo. `repliedRecently` (<3 dias) apenas
exibia aviso; não integrava a condição. Não há evidência de uma trava de 48h
nesse modal, e nenhuma regra de cooldown foi alterada.

**Regra:** quem quer acompanhar uma cotação deve encontrar a ativação dedicada,
com oportunidade e primeiro retorno, sem iniciar, substituir ou autorizar envio
ao navegar. Outros fluxos devem ser identificados como outros fluxos.

## Inventário de caminhos lidos

| Caminho                                 | Resultado da revisão                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ficha / Resumo e Acompanhamento         | Reutilizam PostQuotePanel; oportunidade, previsão e ativação armada preservadas.                                                                                                                                                      |
| Conversas / lateral e gaveta            | Reutilizam o mesmo painel; entrada secundária agora conduz ao painel visível, com foco.                                                                                                                                               |
| FollowupPanel compartilhado             | “Ativar pós-cotação” é a entrada principal; clássico, outros inteligentes e agendamento estão no menu Outros fluxos. Não chama serviço na navegação.                                                                                  |
| StartFollowupDialog                     | Título/contexto clássicos, acesso ao painel dedicado, recência factual; seleção, loading, erro/retry e vazio distintos. Seleção disponível é obrigatória, recência não. Acompanhamento smart não pode ser substituído por esse modal. |
| Central de Atenção / AttentionCard      | Entrada de pós-cotação abre ficha no acompanhamento; clássico permanece em Outros fluxos.                                                                                                                                             |
| Cadastro / ContactFormDialog            | Opções anteriores preservadas, agora identificadas como Outros fluxos; explica ativar pós-cotação na ficha após salvar. Não inicia pós-cotação por nome.                                                                              |
| StartSmartFlowDialog                    | Lido: usa serviço smart existente e permanece secundário. Filtro nominal preexistente não foi ampliado nem utilizado para escolher política nesta mudança.                                                                            |
| listFlows / flowsQuery                  | Endpoint existente filtra `kind=classic` e retorna projeção sem kind. Se o objeto trouxer kind explícito diferente, o seletor novo o rejeita; nenhuma inferência pelo nome.                                                           |
| startFollowupFlow / startFlow           | Lidos: endpoint autenticado, carregamento por usuário, materiais/contato/conflito; não alterados. O serviço clássico não é usado para a entrada de pós-cotação.                                                                       |
| activatePostQuoteFn / activatePostQuote | Lidos: reutiliza agenda/contagem do ciclo existente, valida oportunidade aberta/cliente, recusa conflitos e adoção legada antes de mutar. Preservados.                                                                                |
| Pré-envio / rules.ts e tick             | Recência continua defer no envio, cooldown humano de 24h intacto; não há alteração de job, dispatcher ou agenda nesta rodada. Regressões completas executadas.                                                                        |

Escopo de apresentação e navegação: nenhuma migração, alteração de permissões,
configuração, histórico, cliente real ou estado enviado/encerrado. Cron de
produção e adoção legada continuam bloqueadores independentes no roadmap.

## Evidências verificadas

Em Chromium, rotas reais com serviços interceptados apenas pelo script de teste:

- Ficha → Outros fluxos → clássico vazio de seleção: botão desabilitado e instrução.
- Resposta recente + seleção clássica válida: botão habilitado, sem confirmação exigida.
- Clássico → ativação dedicada: modal fechado e foco no painel; zero mutações.
- Duas oportunidades: exige escolha; uma selecionada permite ativação dedicada.
- Ativação sintética: contador 0/8, data persistida 07/12/2026 às 10h SP; zero envios.
- Ciclo existente: navegação preserva agenda e contador, sem segunda ativação.
- Lista de fluxos em carregamento, erro com retry e vazio: distinguíveis e sem início.
- Conversa desktop e gaveta 375px → painel dedicado: foco correto, nenhuma mutação.
- Zero erros de página e zero rolagem horizontal em 1440px e 375px.

Imagens, resultado e script em [post-quote-discovery](post-quote-discovery/).
As imagens do modal sem seleção, com seleção recente, ciclo existente e entrada
da conversa foram abertas e inspecionadas. No celular, a seleção de painel agora
ignora a cópia oculta fora da gaveta, evitando navegação desnecessária à ficha.

Para repetir: copiar `preview.tsx.txt` para `src/__visual-redesign-preview.tsx`,
executar o script salvo com Playwright e remover a entrada temporária ao fim.
O produto não inclui mocks nem a entrada temporária.

## Checks

- Vitest completo: **276/276**, 26 arquivos (273 anteriores + 3 regressões novas).
- `bunx --bun tsgo --noEmit`: passou, sem erros.
- `bun run lint`: 0 erros, 7 avisos antigos de Fast Refresh.
- Harness: **build OK 2026-12-05T03:26:40Z**, após retirar a entrada sintética.
- `git diff --check`: passou.

Os erros temporários de tipagem do harness durante a montagem do laboratório
foram eliminados removendo a entrada de teste; a aplicação final passou.
Validação local sintética, não homologação de cron/WhatsApp publicado.
Sem publicação e sem consulta ao cliente da captura.
