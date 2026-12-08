# Nove clientes de dezembro no ritmo do pós-cotação — 08/12

- [x] Causa do travamento: objeção antiga já respondida virava pendência que pausava o cliente para sempre; agora só trava enquanto não respondida e recente (7 dias), e o que ela pausou volta sozinho
- [x] Nove clientes trocados um a um para o pós-cotação: cotação em "Cotação enviada", próximo contato 09/12 às 10h, nada enviado na troca
- [x] Data de nascimento do Fernando lida como retorno: registro encerrado (a leitura já estava corrigida no código)
- [x] Pressão conta contatos (cotação em várias mensagens = um) e não adia o pós-cotação por conta própria; quatro clientes tinham a análise empurrada para 11/12 e voltaram para 09/12
- [ ] Conferir em 09/12 após as 10h se os primeiros contatos saíram e foram recebidos (primeiro envio real do pós-cotação)
- [ ] Agendamentos automáticos continuam chamando a prévia (roda a última versão salva, não a publicada)
- [ ] Publicar esta correção

# Revisão total do sistema — plano aprovado em 08/12

- [x] Janela "Novo cliente" cortada: reproduzida (42px em 916px, 115px e topo cortado em 375px) e corrigida na base de todas as janelas
- [x] Tela de Conversas retirada: endereço antigo leva a Hoje, atalhos abrem a ficha, histórico somente leitura na ficha, envio manual e funções sem uso removidos; recebimento de mensagens intacto
- [ ] Varredura de todas as telas e janelas em 375/916/1440
- [ ] Cliques reais com cliente de teste (cadastro, ativação de cada tipo de fluxo, pausa, retomada, encerramento), sem modo de teste global
- [ ] Banco: segurança, desempenho, dados presos
- [ ] Peso por tela
- [ ] Agendamentos apontando para o publicado
- [ ] Relatório em docs/verification/full-review.md

# Auditoria integral solicitada em 07/12 — sem homologação de produção

- [x] Consultar os oito ciclos Smart mais recentes em modo somente leitura: todos sem política pós-cotação e sem mensagem futura agendada; não confundir próxima análise com próximo envio
- [x] Ampliar regressões de memória/contagem, respostas seguidas, compromissos, datas, estratégia e retomada; executar suíte final superior a 350 casos e registrar resultado verdadeiro no relatório da rodada
- [x] Corrigir retomada: aviso de análise não é dívida humana; pergunta antes de agradecimento e mídia ilegível continuam protegidas; agenda pós-cotação não recebe dias extras arbitrários da IA
- [x] Preservar pressão, cooldown, opt-out, pausa, aprovação, transporte incerto, isolamento e contagem; nenhum envio de WhatsApp nem migração de cliente real durante testes
- [ ] Conferir as fichas pela conta do proprietário: acesso automático recusado porque o solicitante não corresponde a uma conta; aguardando entrada na prévia
- [ ] Aplicar a troca aos clientes de dezembro: depende da conferência explícita de cada cliente em Hoje e da cotação correta; simulação isolada não altera a agenda real
- [ ] Corrigir destino dos agendamentos: ferramenta oficial lista jobs existentes, mas não permite converter os não gerenciados mantendo a credencial; dependência da plataforma, sem duplicar jobs
- [ ] Publicar e homologar envio/recibo com contato controlado pelo proprietário: aprovação de publicação e envio real não realizada nesta rodada

# Pós-cotação funcionando como foi desenhado — plano aprovado em 07/12

- [x] Leitura de datas: expressão vaga só adia com pedido de retorno na mesma frase (ou como resposta inteira); teto de 14 dias; regressão com a frase real "mais pra frente quero colocar meus filhos"
- [x] Um só pós-cotação: fluxo antigo de setembro marcado por id com a política; lista de ativação mostra um por política; ativações novas usam o fluxo dedicado (só texto)
- [x] Troca conferida dos ciclos de dezembro: função transacional (trava ciclo + ações, CAS, contagem real, recusa envio incerto/opt-out/pausa manual/anteriores a dezembro), conferência em Hoje, nada enviado
- [x] Releitura limitada das esperas vagas antigas no tick: encerra as que não eram pedido e devolve à análise só o ciclo preso nelas
- [x] Origem do adiamento na ficha: frase do cliente + "Está certo" / "Não foi isso" (volta ao ritmo, descarta rascunho da data antiga, sem envio)
- [x] Verificação: tipos OK, lint, testes (ver docs/verification/post-quote-rhythm-review.md), fixtures 1440/375px da conferência
- [ ] Rede de segurança diária, parte restante: ciclo ativo sem próxima data, data além do ritmo sem pedido exato e parado há 2 dias úteis ainda não entram em "Precisa de você" (hoje só "ainda no agente antigo")
- [ ] Mesma pista de pedido de retorno para dia da semana/"amanhã"/"dia N" citados fora de um pedido (hoje continuam virando data, como desenhado antes) — decidir com o consultor
- [ ] Jobs agendados continuam chamando a prévia (confirmado nos logs: host -dev a cada minuto); não gerenciados, sem conversão no lugar. O agente roda a última versão salva, não a publicada
- [ ] Publicar após revisão: o site publicado está em 0b2727a (05/12) e ainda ativa pelo caminho antigo

# Descoberta do pós-cotação — correção pontual

- [x] Destacar ativação dedicada e mover clássico/inteligente/agendamento para Outros fluxos, sem mutação na navegação
- [x] Modal clássico distinto, link ao pós-cotação, recência factual e seleção/carregamento/erro/vazio legíveis
- [x] Validar ficha/conversa, oportunidades e ciclo existente com fixtures 1440/375px; 276 testes, tipos OK, lint 0 erros/7 avisos antigos, build harness OK; evidências em docs/verification/post-quote-discovery-review.md, sem publicar

# Ativação imediata com envio protegido — correção prioritária

- [x] Reproduzir a barreira na base: owner humano criava ciclo pausado e sem revisão; cooldown de 24h é defer de envio, não regra de 48h na ativação
- [x] Permitir armar acompanhamento idempotente com contador zero, data futura fixa e motivo legível, sem envio na ativação
- [x] Compartilhar cálculo de primeiro retorno entre UI/backend: ativação +24h, último contato humano + intervalo vigente e prazo explícito, em janela útil de São Paulo
- [x] Preservar árbitro de retomada, pendências humanas, opt-out, pausa, aprovação, envio incerto, limite de oito e suspensão da adoção legada
- [x] Registrar apenas fatos comprovados/declarados e oferecer campo opcional sobre o combinado; não alterar clientes reais
- [x] Cobrir integração, concorrência, agenda sem deriva e jornadas reais com fixtures em desktop/mobile; 273/273 testes, tipos OK, lint 0 erros/7 warnings antigos, build harness OK
- [x] Atualizar documentação e evidências em docs/verification/post-quote-activation-review.md; migração de idempotência aplicada; commit para revisão técnica, sem publicar nem enviar WhatsApp

# Operação diária — direção 3.0, preview antes de publicar

- [x] Versão funcional anterior entregue no preview em 33d5520: três filas, navegação e acompanhamento contextual
- [x] Transformação estética implementada no preview: sistema visual hierárquico e redesenho real de Hoje, Conversas, Clientes e Ficha
- [x] Screenshots autenticados com fixtures em 1440px/375px; jornada, teclado, AA, vazio/erro/carregamento validados
- [x] Evidências exportáveis em docs/verification/visual-redesign-review.md; commit para revisão visual, sem publicar
- [x] Auditar jornadas sintéticas e registrar telas antes/depois e cliques observados
- [x] Reutilizar /dashboard como Hoje: Precisa de você, Retornos de hoje, Acompanhamento automático; dados em lote, atrasado nunca enviado
- [x] Navegação Hoje/Conversas/Clientes, demais em Mais, preservando links
- [x] Conversa com acompanhamento lateral/gaveta móvel; ativação e bloqueios pelos controles existentes, sem bypass
- [x] Reduzir botões duplicados, preservar rascunhos e estados explícitos; 375px/teclado/erros/vazios
- [x] Validar seletores, oportunidade, contexto/retomada, links, tipos/lint/build harness; registrar commit sem publicar
- [ ] Futuro: comercialização, equipe e faturamento (não implementados); cron/adoção legada continuam bloqueadores

- [ ] Homologação dedicada: falha/conexão real, grandes bases, scroll entre conversas, edição de aprovação entre montagens; sem envio real nesta rodada
- [x] Evidências funcionais anteriores: docs/verification/daily-ux-review.md
- [x] Evidências visuais atuais: 253 testes, tipos OK, lint 0 erros/7 warnings, AA zero violações, build harness OK; docs/verification/visual-redesign-review.md

# Evolução comercial — revisão antes de publicar

- [x] Decisor existente com situações comprovadas, pitches PT-BR e prevenção de repetição; contexto ausente neutro, contraditório para reanálise
- [x] Resumo factual e objetivo na ficha/conversa; comandos de atendimento preservam pendência humana, revisão de data e aprovação explícita; navegador com fixtures 1280/390px sem overflow/erro
- [x] Evidência final: 240/240 testes em 23 arquivos, preservadas 207 regressões; tipos OK, lint global 0 erros/7 warnings antigos; harness build OK 04/12 15:26:55 UTC
- [x] Diagnóstico agregado dos jobs e política nula; contrato versionado em docs/post-quote-production-jobs.json sem duplicar jobs ou alterar credenciais
- [ ] Destino de produção bloqueado: jobs não gerenciados, conversão oficial in-place preservando credencial indisponível; contrato preparado, configuração real não alterada
- [ ] Latência da atenção 18–20s e timeouts HTTP exigem correlação/otimização; zero callbacks de produção na janela diagnosticada
- [ ] Adoção transacional: bloqueador separado até lock compartilhado/CAS/contagem histórica/recibos em todos os estados comprovados; não recuperar clientes por nome do fluxo
- [ ] Próxima fase geral: resumo completo, ampliar fila diária e conferência de ativação, métricas por etapa, simplificação UX e tentativa de contato (sem billing/equipe/emissão/pós-venda)

# Rodada anterior — pós-cotação automático confiável

- [x] Revisão f77ffcf: whitelist de transporte no SELECT/UPDATE, exclusão antes de LIMIT e regressões com dispatch real + aceite inconsistente
- [x] Suspender adoção não transacional antes de qualquer mutação; falha sem efeitos validada com chamadas concorrentes, pausas e aprovação explícita
- [x] Lint global concluído: cache compilado causava demora; 0 erros/7 warnings, tipos OK, 207/207 testes, build OK do preview pelo harness; sem publicação/dados reais
- [ ] Reabilitar adoção explícita de Smart legado — bloqueada até transação compartilhada com dispatcher e testes de rollback/concorrência PostgreSQL; função atual recusa sem alterar nada
- [x] Reparar estados órfãos waiting_approval sem ação correspondente e ciclos ativos sem avaliação, preservando pausa manual e force_approval_next
- [x] Diagnosticar ativação → avaliação → ação → dispatch → recibo e aprovações/pausas com evidências agregadas
- [x] Garantir acompanhamento neutro sem histórico e primeira data >=24h às 10h, sem inventar dados
- [x] Automatizar follow-up seguro, preservando travas explícitas e retomada humana contextual
- [x] Recuperar ciclos parados e reavaliar pendências antigas de forma limitada, idempotente e sem rajadas
- [x] Enxugar ficha/lista com próxima ação, espera, responsável, última execução e filtros
- [x] Corrigir busca por telefone formatado e falhas de mídia sem afirmar contexto lido
- [x] Adicionar regressões e integração isolada para ativação, resposta, humano, datas, aprovação, oito contatos, cron, adoção e estados órfãos
- [x] Validar tipos, 187 testes, build e lint dos arquivos alterados; revisar migrações e commitar sem publicar
- [x] Concluir lint global — artefatos `.oj-cache` reproduziram a demora; exclusão apenas de gerados resolveu
- [ ] Confirmar build de produção e resposta HTTP do cron após revisão/publicação (nenhuma publicação nesta rodada)

# Agente pós-cotação

- [x] Agenda em dias úteis/feriados + "daqui N dias"
- [x] Condições e campanhas (tela + uso pelo agente)
- [x] Ficha viva: etapa, decisor, plano cotado e temperatura por cliente
- [x] Desenho de saída/volta do agente (regras + falhas)
- [x] Devolver ao agente após intervenção humana (análise + instruções + travas)
- [x] Lista "Esperando você" + alerta de parados há 2 dias úteis
- [x] Evitar que o agente confunda a própria mensagem com a do consultor
- [x] Alerta de 10 min no WhatsApp pessoal
- [ ] Usuário cadastrar o número pessoal em Configurações → WhatsApp e publicar
- [ ] Painel por etapa
- [ ] Ajuste de tom (aguarda exemplos reais de conversa do usuário)

# Pós-cotação confiável (plano aprovado 06/11)

## Etapa A

- [x] Patch de seleção aplicado: Yasmin F Souza sem oportunidade (consulta e ficha confirmadas); zero/uma/várias e fechadas validadas em 1280px/390px com respostas simuladas, sem escrita/ativação/envio; suíte 105/105 e lint dos arquivos alterados OK
- [x] Corrigir dia 0/32, hora sem dia e conflito dia da semana/data; compromisso único com minutos; regressões reproduzidas antes da correção e suíte 94/94 após
- [x] Preparar roteiro `docs/post-quote-published-test.md`: cotação manual → ficha → devolução com aprovação → reagendamento individual → aprovação/recebimento/1 de 8/CRM; sem ativação/envio pelo agente de desenvolvimento
- [ ] Executar roteiro no publicado com contato controlado pelo usuário (publicar esta versão; aprovação e envio pelo usuário; devolução exige aprovação apenas da próxima mensagem)
- [x] Política persistida, controles e testes integrados em banco isolado/provedor falso
- [ ] Confirmação operacional UAZAPI para tentativas sem recibo (capacidade de correlação do provedor não confirmada)
- [x] Regras de agenda: 1º contato 24h+10h e 8 contatos por silêncio (testadas)
- [x] Mensagem preparada não se anular sozinha (versão do contexto atômica)
- [x] Envio Smart não encerrar o acompanhamento
- [x] Resposta antiga não cancelar retornos novos
- [x] Leitor de datas: acentos, minutos, prazos e horário original; datas inválidas rejeitadas
- [x] Data inválida/ambígua vira bloqueio visível + revisão ("Marcar como revisado"); sexta sem hora = 15h; "até sexta" = próximo dia permitido 15h; esposa na quinta = segunda 15h (testado)
- [x] Smart antigo: envio não reativa acompanhamento recém-encerrado (teste falha sem a correção)
- [x] Envio incerto: resolução auditável "Chegou / Não chegou" exige descrição do que foi verificado; sem isso segue bloqueado; nunca reenvia sozinho
- [x] Ativação, pausa, reagendar, encerrar e aviso de revisão conferidos no navegador (desktop e celular) com cliente fictício, sem envio; dados de teste apagados
- [x] Ciclo completo isolado: ativar → 1º contato → mensagem → aceite → contagem → próximo; resposta nova invalida; pausa/reagendar preservam contagem; aprovação mantém horário; 8º encerra sem 9º; tarefa manual preservada; falhas visíveis
- [ ] Homologar no app publicado: cron real disparando, envio real UAZAPI e recebimento de recibo (depende de publicar)
- [x] Página do cliente no celular sem rolagem lateral (conferida em 375px, todas as abas e janelas)
- [x] Memória em conversas com mais de 400 mensagens
- [x] Janelas sem interseção bloqueiam; aprovação mantém horário; sem reenvio cego
- [x] Botão "Ativar pós-cotação" + próximo contato visível

## Etapa B

- [ ] Decisão por mensagem (texto/áudio), botões Assumir/Resolvida/Reagendar/Pausar/Encerrar

## Etapa C

- [ ] Áudios da Biblioteca, encerramento em partes, recibos UAZAPI, simulação completa

## Ativação comum (dez/2026)

- [x] "Ativar acompanhamento" para todos os fluxos ativos (etapas fixas, inteligente, pós-cotação), rota por tipo/política, sem gate de recência
- [x] Ciclo antigo nomeado como conflito, nunca substituído automaticamente; clássico só substitui outro clássico com confirmação
- [ ] Publicar e conferir no app publicado com um contato controlado pelo usuário
- [ ] Decidir com o usuário o destino dos 15 Smart antigos vivos (4 ativos, 11 pausados): hoje bloqueiam nova ativação nessas conversas até serem encerrados

## Revisão total (08/12/2026) — docs/verification/full-review.md

- [x] Janelas sem corte em 375/916/1440; tela de Conversas retirada; horários em São Paulo
- [x] Pendências: leitura completa, conversas pessoais ignoradas, tela de Atenção abre na hora
- [ ] Usuário decide os 5 envios presos "em andamento" (set–nov) em Configurações → Sistema
- [ ] Usuário decide se o fluxo duplicado "Pós-cotação — até a decisão" (sem política) deve ser desativado
- [ ] Rotinas automáticas apontando para a prévia e passando de 5 s por chamada (depende de conversão dos agendamentos)
- [ ] Publicar esta rodada
