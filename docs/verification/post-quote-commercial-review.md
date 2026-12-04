# Evolução comercial do pós-cotação — 04/12/2026

Base: b29faae. Não publicado nesta rodada. Nenhum cliente real alterado e nenhum WhatsApp de teste enviado.

## Implementação e critérios

- `post-quote-commercial.ts`: situação derivada de fala do cliente ou contexto confirmado, sem promover memória de IA não confirmada a fato. Contradição exige revisão; esposa/preço não são presumidos. Neutro sem histórico permanece elegível.
- `decision.server.ts`: mesmo decisor/IA, limitado a pitches factuais seguros, auditáveis, curtos e com uma pergunta. Objetivos e intenções recentes evitam repetição; sem objetivo distinto, não insistir até atingir oito.
- Preço confirmado: ação concreta para o corretor perguntar faixa confortável e revisar opção por valor; não envia negociação automática. Dúvida técnica/intenção de contratar delegam ao corretor.
- `quality.server.ts`: mesmo gate no preparo, com controle de pergunta única e promessas/urgência; preserva proteção de repetição. Ausência de âncora não bloqueia texto neutro seguro por si só.
- `view.server.ts`, `smart-control-card.tsx`: resumo factual, situação, objetivo e contexto parcial, junto aos responsáveis/datas existentes; anexos falhos não são descritos como lidos.
- `agent-handoff-card.tsx`, `handoff.functions.ts`, `return.server.ts`: comandos existentes com conferência; concluir atendimento não resolve promessa, data ambígua, baixa confiança, mídia ou pergunta pendente; não retoma pausa manual nem instrução hold. Aprovação explícita preservada.
- Primeira data >=24h, janela útil São Paulo 10h, compromissos, oito aceites, cancelamento por inbound, CAS de contexto e dispatch/recibos continuam nos módulos existentes. Nenhum motor/sender concorrente.
- Áudio não foi gerado/selecionado/habilitado automaticamente. Nenhuma emissão, cobrança SaaS ou equipe desenvolvida.

## Diagnóstico operacional agregado

Consulta atual: quatro runs Smart ativos, todos `policy_key=NULL`, todos com avaliação futura (05/12 00:01:08 UTC a 06/12 00:00:09 UTC), nenhum com próxima data da política. Dois têm indicador de áudio desconhecido; nenhum desses quatro é de dono humano ou exige próxima aprovação explícita. Não há ciclo ativo `post_quote_v1`.

Outros estados agregados: onze pausados legados, com sete waiting_approval. Ações Smart: uma processing sem send_state, seis sent/accepted, oito blocked, uma stale e três cancelled. Nada foi reparado nos registros reais.

04/12, 15:00–15:25 UTC, logs HTTP: destino é o ambiente dev/preview implantado, não o publicado. Produção teve zero callbacks nessa janela.

| Job | Chamadas | HTTP | Média / máxima |
| --- | ---: | --- | --- |
| followup-tick | 24 | 200 | 1830 / 3554 ms |
| ai-tick | 24 | 200 | 326 / 1425 ms |
| attention-tick | 5 | 200 | 18608 / 20342 ms |

No transporte `net._http_response`, amostra de 30 minutos: 59 respostas 200 e sete timeouts. Não atribuir os timeouts a um job sem correlação. Trinta corpos reconhecíveis do follow-up confirmaram `ok=true`, zero avaliações, recuperações e envios. SQL succeeded sozinho não foi usado como prova HTTP. HTTP 200 sozinho tampouco prova trabalho comercial realizado.

As avaliações futuras e ausência de política explícita explicam por que zero avaliações não comprova falha de dispatch nessa amostra. Não se conclui recuperação de clientes.

## Bloqueadores separados

1. Adoção legada permanece indisponível. Não habilitada sem RPC transacional com locks compartilhados de run/conversation/action com dispatcher, CAS, contagem histórica de contatos aceitos, tentativa/recibo em todos os estados, rollback/concorrência e preservação de compromissos/pausas/aprovação. Nenhuma classificação por nome.
2. Schedules 1/2/5 são **não gerenciados**: ferramenta oficial lista nome/cron mas não metadata de destino/corpo. Não é seguro adicionar autenticação gerenciada ou recriar jobs. `docs/post-quote-production-jobs.json` registra o contrato alvo, sem credenciais; não é aplicador automático. É necessária conversão oficial in-place preservando credencial, sem SQL HTTP manual, secrets novos ou job duplicado. Não houve mudança de configuração.
3. Atenção leva 18–20s no app, acima da espera do scheduler: investigar duração/timeout separadamente, sem inferir erro do handler a partir do timeout do transporte.

## Verificação e implantação

- Testes novos percorrem decisor e gate reais; integração PostgreSQL isolada exercita preparo comercial no executor existente. Inbound/contagem8/versões concorrentes/aprovação/transportes continuam nas regressões completas.
- Navegador: componentes reais servidos por Vite, respostas fictícias interceptadas; desktop 1280 e celular 390px. Resumo/contexto parcial visíveis, Aguardar preenche instrução, Tenho algo para responder passa por prévia/confirmação e volta genérica bloqueada mantém dono humano. Sem rolagem horizontal nem erros JS nesses componentes. Não é homologação de sessão/cliente real.
- A primeira execução completa encontrou uma fixture com `CHECK_IN` não permitido pelo enum real: corrigida a configuração da fixture para LIGHT_FOLLOWUP/SOFT_CLOSE; nenhuma regra de produção relaxada.
- Tipos separados: `bunx oj typecheck --noEmit`, exit 0.
- Lint global separado: `bunx eslint .`, exit 0, sete warnings antigos de Fast Refresh; nenhum cache/fonte excluído adicionalmente.
- Resultado final: **240/240 testes em 23 arquivos**, preservando as 207 regressões anteriores, com 33 casos adicionais. Tipos e lint finais exit 0; lint com sete warnings preexistentes. Build somente pelo harness (sem build manual): `build OK` em 04/12/2026 15:26:55 UTC. Nenhum build de produção ou deploy solicitado.
- Não há migration nova nesta entrega prioritária. Publicar código somente após revisão técnica. A adoção e o destino de produção continuam bloqueadores operacionais; não anunciar acompanhamento recuperado.