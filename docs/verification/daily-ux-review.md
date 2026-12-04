# Operação diária — direção 3.0, revisão do preview

Base preservada: 87be133 (evolução comercial posterior a b29faae). Sem publicação, migração, mudança em clientes reais, credenciais ou jobs. Nenhum WhatsApp de teste.

## Auditoria e menor experiência implementada

- A entrada anterior repetia oito contadores, três números de automação e um quadro parcial de oportunidades; prioridade crítica vazia não significava operação sem pendências. Substituída por três listas acionáveis na mesma URL /dashboard, agora Hoje.
- Navegação principal reduzida a Hoje, Conversas e Clientes. Atenção, Pipeline, Follow-ups e demais recursos preservados em Mais; nenhuma rota removida.
- Conversas escondia acompanhamento em uma gaveta e oferecia três caminhos de iniciar/trocar fluxo. A versão atual mostra contexto, objetivo e controles existentes ao lado do chat em desktop largo; gaveta móvel. Fluxos adicionais permanecem em detalhes.
- Ficha de acompanhamento apresentava próxima avaliação mesmo quando o responsável era humano. A projeção agora diz Responder cliente. Resumo/contexto parcial visível antes das ferramentas avançadas.
- Ativação continua pelo comando existente: oportunidade única selecionada; várias exigem escolha; modo automático descrito sem inventar nova opção; previsão pela função real de 24h + dia útil às 10h de São Paulo; resumo opcional. Falha de adoção aparece como erro persistente, nunca sucesso.
- Rascunhos rotulados como rascunhos; aprovação real continua pelo serviço existente. Pausar, reagendar e encerrar ficam no menu; não alteramos regras de transporte, retomada ou contador.
- Edição de mensagem separada por conversa durante a montagem do chat. Fechar a gaveta com Responder cliente foca o campo; Escape devolve foco ao botão de abertura.

## Critérios verificados

- Filas não mutam contatos/ciclos/tarefas. Contatos futuros, atrasos, responsabilidade humana, revisão de data, aprovação real, envio incerto e ciclos encerrados têm testes próprios.
- Tarefas manuais continuam separadas dos contatos automáticos e não são sobrescritas.
- Queries existentes reaproveitadas; sinais em lotes de até 200, nunca uma chamada por cliente. Sem novo acesso privilegiado, mudanças de RLS ou registro de resumos pessoais.
- Seleção de oportunidade e regras de retorno, isolamento, resposta nova, contador oito, versões/aceites e qualidade preservadas pela suíte completa.

## Evidências

- 253/253 testes, 24 arquivos: 240 anteriores + 13 novos; Vitest com dois workers. A primeira rodada teve duas falhas de rótulo na regressão existente de seleção; corrigidas preservando o nome do botão. Rodada final integral passou.
- Tipos: `bunx --bun tsgo --noEmit`, código zero, sem erros.
- Lint global: `bunx eslint .`, zero erros, sete warnings antigos de Fast Refresh. Arquivo temporário de ensaio retirado da aplicação antes da validação final.
- Build automático do harness: `build OK` 04/12/2026 15:53:26 UTC. Nenhum build manual ou check monolítico.
- Navegador Chromium 1280×1800 e 375×812 com rotas reais e respostas sintéticas interceptadas: Hoje → link Responder → conversa; contexto lateral/gaveta; edição preservada ao abrir/fechar painel e ao voltar à lista no celular; foco/Escape; ativação com zero/uma/várias oportunidades; erro legado visível sem ativação; nenhum erro de página e nenhuma rolagem horizontal nesses cenários.
- Screenshots antes/depois e ativação em [daily-ux](daily-ux/). `check_daily.py` e `preview.tsx.txt` documentam o ensaio isolado; não são imports da aplicação. Para repetir, copiar temporariamente o texto para src/__daily-ux-preview.tsx, executar o script e remover imediatamente. A autenticação, leituras e mutações são fictícias; esse ensaio não comprova serviço hospedado.

## Cliques observados, sem promessa de ganho global

- Entender contexto de acompanhamento a partir da conversa desktop: antes 1 clique na gaveta, agora 0; celular continua 1.
- Na fixture humana apresentada em Hoje: 1 clique contextual abre diretamente a conversa. Não há comparação numérica anterior válida porque a fixture não aparecia na fila crítica anterior.
- Ativar com uma oportunidade: 1 clique de ativação antes e depois; agora previsão/contexto visíveis. Com várias: seletor + escolha + ativação, três cliques; sem redução alegada.
- Reagendar ficou em menu (um clique adicional); troca consciente para reduzir ações simultâneas, não alegar redução universal.

## Limitações e bloqueadores

- Não homologado como produto final. Jobs de produção/latência e adoção transacional legada continuam bloqueadores registrados no roadmap; não reconsultados nem corrigidos nesta rodada UX. Não afirmar recuperação de clientes.
- Hoje é projeção dos dados carregados pelas consultas existentes, sem promessa de cobertura além dos limites dessas APIs. Erro de qualquer fonte evita mostrar lista vazia como certeza; atenção é lida sem sincronização mutante. Alertas globais e itens sem contato permanecem na Central de Atenção acessível.
- Runs legados sem política aparecem para conferência, não são convertidos ou reativados. Pausa genérica é chamada acompanhamento pausado: não inventar autoria manual. O painel principal existente ainda possui alguns termos de diagnóstico em detalhes.
- Browser validou comandos interceptados e fixtures; serviços/guards reais foram validados pelos testes isolados, não por envio real. Falha de conexão real, carregamento lento em rede móvel, edição de aprovação entre montagens e preservação de scroll entre conversas ainda precisam homologação dedicada. Rascunho não persiste após recarregar/sair da página.
- Atualização contínua da fila e cobertura de grandes bases precisam revisão das APIs existentes. Resumo mais completo, métricas por etapa e tentativa de contato são próximos incrementos. Comercialização/equipe/faturamento não implementados.
- Publicar somente após revisão técnica; esta rodada não exige migração. Publicação não resolve automaticamente cron, adoção legada ou recibos reais.

## Arquivos principais

`src/lib/daily-operation.ts` / testes; `src/components/daily-queues.tsx`; `dashboard.tsx`; `app-shell.tsx`; `conversas.tsx`; `conversation-followup.tsx`; `post-quote-panel.tsx`; `smart-control-card.tsx`; `agent-handoff-card.tsx`; `chat-window.tsx`; ficha cliente; `post-quote-view.ts` / regressão; `ui/sheet.tsx`; `AGENTS.md`; `roadmap.md`.
