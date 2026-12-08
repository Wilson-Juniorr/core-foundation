# Revisão total — 08/12/2026

Escopo: telas, janelas, fluxos de ativação, banco e rotinas automáticas. Nenhuma mensagem
de WhatsApp foi enviada; o único cliente alterado foi o cliente de teste criado para a revisão
(arquivado ao final).

## Corrigido

| Problema | Causa | Correção | Evidência |
| --- | --- | --- | --- |
| Janela "Novo cliente" cortada à direita | A base das janelas não limitava a largura do conteúdo (42 px de estouro em 916 px, 115 px em 375 px) | Largura, altura e rolagem limitadas na base de todas as janelas | 6 janelas de Follow-ups/Biblioteca/Clientes + 7 da ficha, em 375/916/1440: sem estouro |
| Tela de Conversas sem uso | — | Retirada; o endereço antigo leva para Hoje; a ficha mostra as mensagens em leitura | 12 telas × 3 tamanhos sem erro |
| Horários no fuso do computador | `formatDateTime` usava o fuso do navegador | Sempre São Paulo | `datetime.test.ts` |
| Pós-cotação não ativava sem cotação | 80 de 119 clientes sem cotação aberta | A ativação cria a cotação | jornada cadastro→ativar→pausar→encerrar |
| 17.931 pendências abertas, tela de Atenção levando 40–65 s | A conferência lia só as primeiras 1000 pendências: as demais nunca eram encerradas e conversas pessoais (sem cliente) viravam pendência | Leitura em páginas, gravação em grupos, conversa sem cliente não gera pendência | 17.931 → 117 abertas; lista em 2,9 s; `paging.test.ts` |
| Pendências antigas segurando envios | Mesma causa: 47 bloqueios nunca reavaliados | Reavaliados: restaram 36, todos confirmados hoje pela conversa atual | consulta ao banco |
| Consulta de mensagens lenta (61 mil chamadas, 335 ms) | Sem índice por data | Índices `0014` | plano usa o índice |

## Estado que depende do consultor (não alterado)

- 36 bloqueios atuais: 33 clientes com objeção/pergunta que só o consultor responde, 3 prontos para fechar.
- 5 envios presos "em andamento" desde set–nov (não se sabe se saíram): decidir em Configurações → Sistema.
- 15 envios com falha de ago–out em ciclos já encerrados; 8 bloqueados dos clientes congelados de setembro (regra: não reativar).
- 9 clientes no agente antigo aguardando conferência um a um em Hoje.
- Fluxo duplicado "Pós-cotação — até a decisão" sem política segue ativo e aparece como opção genérica.

## Não verificado

- Envio e recibo reais de WhatsApp (não foram feitos envios).
- As rotinas automáticas continuam apontando para a prévia; cerca de metade das chamadas por hora é registrada como "tempo esgotado" (a rotina leva mais de 5 s).
- Tempos de carregamento do aplicativo publicado: sem medições registradas no período.

## Verificações

471 testes (33 arquivos), tipos e build OK; lint dos arquivos alterados sem erros.

## 08/12 — Nove clientes de dezembro no ritmo do pós-cotação

Causas encontradas (todas reproduzidas nos dados reais antes da correção):

1. Nenhum cliente real estava no ritmo desenhado: os nove ciclos de dezembro tinham `policy_key` vazio (ativados pela versão publicada antiga).
2. Objeção já respondida virava pendência "Objeção precisa de você", que pausava o cliente sem prazo (Fernando e Rafaela pausados às 10:48 de 08/12). 21 das 33 pendências desse tipo já tinham resposta do consultor; 11 eram de mais de sete dias.
3. A pressão contava mensagem por mensagem: a própria cotação (texto + PDFs + áudio) estourava o limite e empurrava a análise três dias além da data mostrada (quatro clientes: análise em 11/12 com contato "09/12 10:00").
4. A releitura do histórico carimbava a data de hoje numa objeção antiga e a versão anterior pausava o pós-cotação como "pausado por você" (Carla).
5. Data de nascimento do Fernando gravada como data de retorno (registro antigo; leitura já corrigida).

Correções: `src/lib/attention/handoff-rules.ts`, `src/lib/smart/pressure.ts`, chave por objeção, retomada do que a pendência pausou, etapa pré-escolhida na troca. 485 testes passam.

Estado conferido no banco após a troca (feita cliente a cliente pela tela Hoje): nove ciclos `post_quote_v1` ativos, cotação aberta em "Cotação enviada", próximo contato 09/12 10:00 (São Paulo), nenhuma pendência travando, nenhuma mensagem enviada. Ana Paula segue como contato 2 de 8.

Não verificado: envio e recebimento real em 09/12 (primeiro envio do pós-cotação em produção) e a versão que os agendamentos executam depois deste salvamento.
