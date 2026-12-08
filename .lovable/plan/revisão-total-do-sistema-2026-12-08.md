# Revisão total do sistema

## O que está errado hoje (confirmado nesta conversa)

- Na sua imagem, a janela "Novo cliente" está cortada: os campos, a chave "Criar no Pipeline" e o botão "Salvar" passam da borda direita. Na rodada anterior eu abri as telas, mas não abri as janelas que aparecem por cima delas. Essa é a falha da minha verificação.
- Eu rodei testes automáticos (464), mas nunca cliquei em "Ativar", "Salvar", "Aprovar" e nos demais botões de ponta a ponta, para não mexer em clientes reais. Por isso erros de clique real passaram.
- Os agendamentos automáticos ainda chamam a prévia, não o aplicativo publicado.
- 9 clientes continuam no agente antigo, aguardando conferência um a um.
- As últimas correções (ativação sem cotação, telas fora do enquadramento) ainda não foram publicadas.

## Como esta revisão será diferente

A revisão passa a ser guiada por uma lista escrita de tudo o que existe, e cada item só é marcado como conferido depois de ser aberto e clicado de verdade. O que eu não conseguir conferir fica marcado como "não conferido", com o motivo. Nada será declarado como funcionando sem ter sido exercitado.

Para poder clicar em tudo sem risco, uso um cliente de teste marcado como "TESTE", com o modo de teste do sistema ligado durante a revisão, de modo que nenhuma mensagem saia para clientes reais. Os 8 clientes congelados desde setembro não são tocados.

## Etapas, na ordem

### 1. Inventário completo
Uma lista única com: as 14 telas, toda janela que abre por cima (cadastro, ativação, oportunidade, próxima ação, leitura por print, vínculo de contato e as demais), todo botão e menu de cada uma, os 3 tipos de fluxo (etapas fixas, inteligente, pós-cotação), as 3 rotinas automáticas, a entrada de mensagens do WhatsApp e as 32 tabelas do banco.

### 2. Retirar a tela de Conversas
- Sai do menu e deixa de existir como tela; o endereço antigo leva para Hoje.
- Os atalhos "abrir conversa" (Hoje, Central de Atenção, ficha, pós-venda, alertas no seu WhatsApp) passam a abrir a ficha do cliente.
- Sai junto o que só ela usava: a janela de chat, o envio manual de mensagem por dentro do sistema e a atualização ao vivo da lista.
- **Fica**: o recebimento e a leitura das mensagens, áudios, PDFs e imagens. O agente depende disso para entender o cliente e decidir o próximo contato; sem isso o acompanhamento para.
- Antes de remover, confirmo que revisar e aprovar uma mensagem preparada continua possível pela ficha; se algum controle só existir na conversa, ele é levado para a ficha primeiro.

### 3. Tela por tela, janela por janela, botão por botão
Cada tela e cada janela é aberta em três tamanhos (celular 375, tela média como a sua de 916, tela grande 1440), incluindo estados vazio, carregando, erro e com textos longos (como o nome do fluxo de 18 etapas que aparece na sua imagem). Critério: nada passa da borda, nenhum botão fica fora de alcance, o teclado funciona. Começa pela janela "Novo cliente".

Cada botão é clicado com o cliente de teste e o resultado é conferido na tela e no banco: cadastrar, editar, arquivar, mover no pipeline, ativar cada tipo de fluxo, pausar, retomar, reagendar, aprovar, rejeitar, devolver ao agente, encerrar, resolver pendência.

### 4. Fluxos de ponta a ponta
Para etapas fixas, inteligente e pós-cotação: ativar → próxima data aparece → a rotina prepara a mensagem → aprovação quando exigida → envio (em modo de teste) → contador e próxima data atualizados → resposta do cliente interrompe ou redireciona. Pós-cotação conferido contra tudo o que foi desenhado: primeira mensagem após 24h às 10h, até 8 contatos, dúvidas de preço, desconto e técnicas sempre para você, datas vagas, feriados, compromissos, retomada depois do seu atendimento.

### 5. Código, arquivo por arquivo
Leitura dos cerca de 295 arquivos, por área (clientes, WhatsApp, fluxos, agente, atenção, análise, configurações), procurando: código que ninguém usa, regra duplicada, erro engolido em silêncio, consulta repetida por cliente, texto técnico aparecendo para você. O que estiver morto sai; o que estiver errado ganha teste e correção.

### 6. Banco de dados
Tabela por tabela: quem pode ler e gravar, se cada linha pertence só ao dono, colunas e tabelas sem uso, índices faltando nas consultas mais usadas, verificação de segurança automática e consultas lentas. Depois, conferência dos dados reais em modo somente leitura: ciclos ativos sem próxima data, ações presas, conversas duplicadas pelo nono dígito, filas de análise paradas.

### 7. Peso do sistema
Medição de tempo de carregamento por tela com os números dos acessos reais, tamanho do que é baixado em cada tela, e consultas disparadas ao abrir Hoje e Clientes. A remoção de Conversas entra aqui como antes e depois medido — não vou afirmar ganho sem o número.

### 8. Pendências operacionais
- Agendamentos automáticos apontados para o aplicativo publicado, sem duplicar rotinas.
- Os 9 clientes no agente antigo: lista pronta para você conferir um a um; eu não migro sozinho.
- Publicação e conferência final no aplicativo publicado.

### 9. Relatório final
Um documento com a lista completa e, em cada linha: conferido e funcionando, corrigido nesta rodada, ou não conferido e por quê. Com imagens de antes e depois das telas corrigidas.

## O que continua protegido
Nenhuma mensagem para cliente real durante a revisão. Nenhuma alteração nos 8 congelados. Pausas, pedidos de não contato, aprovações que você escolheu, limite de 8 contatos e proteções contra envio duplicado permanecem.

## Limite honesto
"Letra a letra" e "um milhão de testes" não provam ausência total de erro em nenhum sistema. O que este plano garante é que cada tela, janela, botão e fluxo da lista terá sido aberto e exercitado de verdade, e que o que não foi estará escrito como tal.

## Detalhes técnicos
- Remoção: `src/routes/_authenticated/conversas.tsx` vira redirecionamento permanente para `/dashboard`; saem `src/components/whatsapp/chat-window.tsx`, `conversation-list.tsx`, `message-bubble.tsx` (se sem outro uso), `src/hooks/use-whatsapp-realtime.ts` e as funções de envio manual sem outro chamador. Links em `app-shell.tsx`, `daily-queues.tsx`, `attention-card.tsx`, `clientes.$contactId.tsx`, `post-sale-panel.tsx` e `owner-alerts.server.ts` passam para `/clientes/$contactId?aba=acompanhamento`. Webhook `api.public.whatsapp.$connectionId.ts`, tabelas `conversations`/`messages` e a extração de mídia ficam intactos.
- Janela cortada: primeiro passo é reproduzir em 916px em `contact-form-dialog.tsx` (`DialogContent sm:max-w-md` com grade e seletor de texto longo); hipótese a confirmar: filho da grade sem `min-w-0` e gatilho do seletor sem truncamento. Depois, varredura de todos os `DialogContent`, `Sheet` e `Popover` com o mesmo teste de largura.
- Cliques reais: Playwright na prévia com sessão do proprietário, contato de teste dedicado, `user_settings.test_mode` ligado e restaurado ao final; estado conferido por consulta após cada ação. Provedor de WhatsApp nunca chamado para número real.
- Testes: novos casos em Vitest para cada regra corrigida; integração em PGlite com provedores falsos. Lint, tipos, testes e build rodados separadamente.
- Banco: verificador de segurança e de desempenho, consultas lentas, revisão de RLS e GRANT por tabela; mudanças só aditivas (coluna ou tabela sem uso recebe comentário `DEPRECATED`, não é apagada).
- Peso: web vitals reais por rota (p75), tamanho dos pacotes por rota no build, contagem de requisições ao abrir `/dashboard` e `/clientes`.
- Agendamentos: os três `api.public.hooks.*-tick` migrados para agendamento gerenciado com rota relativa, validando a credencial antiga e a nova até a troca; o antigo só é desligado depois da primeira execução bem-sucedida do novo.
- Registro: inventário e resultado em `docs/verification/full-review.md`; `roadmap.md` e `AGENTS.md` atualizados (regra: recebimento de mensagens permanece sem tela de conversa).
