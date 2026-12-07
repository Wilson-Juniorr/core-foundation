# Pós-cotação funcionando como foi desenhado

## O que a consulta de hoje confirmou

O ritmo que desenhamos (primeiro contato no dia útil seguinte às 10h, até 8 contatos com objetivo definido, perguntas curtas, sem travar por falta de histórico) **nunca rodou para nenhum cliente real**. Não é um detalhe solto: são quatro causas que se somam.

1. **Existem três acompanhamentos com "cotação" no nome.** O antigo, criado em setembro, é o que recebeu as 9 ativações dos últimos sete dias e tem 19 ciclos vivos. Ele não está marcado como pós-cotação, então usa o agente genérico antigo: intervalos de 36 a 72 horas, pausa por "sem histórico", sem contador de 8. O acompanhamento novo, criado em novembro, não recebeu nenhuma ativação recente.
2. **Nenhum ciclo existente usa as regras novas.** Zero, em toda a base.
3. **A leitura de datas aceita frases soltas.** "Mais pra frente" em qualquer lugar da mensagem vira "voltar em 21 dias", mesmo quando o cliente fala de outra coisa (a Rafaela falava de incluir os filhos no futuro). O mesmo acontece com "semana que vem", "mês que vem", "final do mês" e "depois das férias".
4. **O que está publicado é a versão de 5 de dezembro.** As duas últimas correções (entrada única "Ativar acompanhamento" e escolha do motor certo) ainda estão só na prévia.

## O que muda

### 1. Um só pós-cotação, impossível de errar
- O acompanhamento antigo passa a ser reconhecido como pós-cotação, de modo que qualquer ativação nova, por qualquer um dos nomes, cai nas regras desenhadas.
- Os dois acompanhamentos duplicados saem da lista de escolha (continuam existindo para o histórico, sem receber novas ativações). Na tela fica um único "Pós-cotação".
- Ao ativar, a tela mostra antes de confirmar: "Contato 1 de 8 · primeiro contato em [data] às 10h · motivo".

### 2. Trazer os clientes de dezembro para o ritmo certo
- Uma tela de conferência lista os ciclos ativados em dezembro que estão no agente antigo. Para cada um: último contato real, quantos contatos já foram enviados de fato, e a próxima data que o ritmo novo daria.
- Você confirma um a um (ou todos os listados). Nada é enviado na troca; mensagens preparadas pelo agente antigo são descartadas e refeitas pelas regras novas; o contador começa no número real de contatos já entregues, nunca volta a zero.
- A Pamela (parada por "sem histórico") passa a ter contato neutro agendado. A Rafaela perde a espera de 24/12 e ganha a próxima data do ritmo.
- **Ficam de fora, intocados:** os clientes congelados desde setembro, ciclos pausados por você, quem pediu para não receber mensagens, e qualquer ciclo com envio ainda não confirmado.

### 3. Data só vira espera quando o cliente pede para ser procurado depois
- Uma expressão vaga ("mais pra frente", "mês que vem"…) só adia o acompanhamento quando vem junto de um pedido de retorno na mesma frase: "me chama", "me procura", "a gente se fala", "vejo isso", "deixa pra", "retomamos", "volto a falar". Fora disso, a frase é só contexto da conversa e não mexe na agenda.
- Quando é um pedido real e vago, a espera é respeitada, mas com teto: no máximo 14 dias sem data exata, e aparece em "Precisa de você" com a frase do cliente para você ajustar se quiser.
- Datas exatas pedidas pelo cliente ("me chama dia 15", "sexta às 14h") continuam valendo integralmente, como hoje.
- As esperas vagas já registradas nos ciclos vivos são relidas com a regra nova: as que não tinham pedido de retorno deixam de segurar a agenda.

### 4. Todo adiamento mostra de onde veio
- Na ficha e na conversa, quando o próximo contato foi empurrado por algo que o cliente disse, aparece a frase exata e a data da mensagem, com dois botões: "Está certo" e "Não foi isso" (que devolve o cliente ao ritmo normal).
- Assim um erro de leitura vira um clique, não um cliente esquecido até o Natal.

### 5. Rede de segurança diária
Uma conferência automática, sem enviar nada, coloca em "Precisa de você" qualquer ciclo ativo que esteja:
- sem próxima data;
- com próxima data mais distante do que o ritmo prevê, sem data exata pedida pelo cliente;
- ainda no agente antigo;
- parado há mais de dois dias úteis depois da data prevista.

Cada item traz o motivo em uma linha e a ação para resolver.

### 6. Publicação
- Depois da sua revisão na prévia, publicar tudo de uma vez (as duas correções pendentes mais esta).
- Antes de publicar, conferir para onde apontam os avisos automáticos de hora em hora; o diagnóstico anterior indicava que apontavam para a prévia. Sem isso corrigido, o agente não avalia ninguém no site publicado.

## O que não muda
- O agente não fala de preço, desconto nem dúvida técnica: sempre passa para você.
- Primeiro contato nunca antes de 24 horas da ativação; máximo de 8 contatos; silêncio não vira perda.
- Sua pausa manual, "me mostrar antes", pedido de não receber mensagens e compromisso seu pendente continuam mandando.
- Os outros acompanhamentos (etapas fixas e inteligente genérico) continuam ativáveis pela mesma entrada, com as regras deles.
- Nenhuma mensagem de teste é enviada a clientes.

## Decisões que assumi (diga se quer diferente)
- Teto de 14 dias para pedidos vagos de retorno.
- A troca dos clientes de dezembro para o ritmo novo é confirmada por você na tela de conferência, não automática.
- Os dois acompanhamentos duplicados são escondidos, não apagados.

## Ordem de execução
1. Leitura de datas (item 3) com testes, incluindo a frase real da Rafaela como caso de regressão.
2. Reconhecer o acompanhamento antigo como pós-cotação e esconder os duplicados (item 1).
3. Troca segura dos ciclos de dezembro (item 2) e releitura das esperas vagas.
4. Origem do adiamento na ficha e conversa (item 4).
5. Conferência diária (item 5).
6. Verificação completa, revisão na prévia, conferência dos avisos automáticos e publicação (item 6).

## Detalhes técnicos
- **Datas:** em `src/lib/smart/rules.ts`, o bloco de janelas vagas (hoje casamento literal, `mais pra frente` = 21 dias) passa a exigir uma pista de pedido de retorno na mesma oração; sem a pista não cria `vague_window`. Teto de 14 dias no `due_window_end`. Guardar em `commitments` o trecho de origem e o id da mensagem (colunas novas `source_excerpt`, `source_message_id`), usados pela UI. Regressões em `date-rules.test.ts`.
- **Fluxo:** migração definindo `followup_flows.policy_key = 'post_quote_v1'` nos dois fluxos inteligentes de setembro, selecionados por id (nunca por nome), e `is_active = false` nos duplicados sem ciclos vivos novos; o fluxo com ciclos vivos mantém-se ativo como o único. `runSmartEvaluation` continua decidindo por `run.policy_key`, então ciclos antigos não mudam de comportamento sozinhos.
- **Adoção:** substituir o bloqueio em `post-quote-adoption.server.ts` por uma função transacional no banco que usa a mesma trava do envio (linha do ciclo + ações agendadas), verifica estado esperado, recusa se houver transporte fora da lista comprovadamente não enviado, cancela rascunhos, conta `contacts_done` a partir de recibos aceitos reais, preserva `commitments` e `force_approval_next`, e grava `policy_key`, `policy_activated_at`, `next_contact_at/reason/responsible` via planejador compartilhado (`post-quote-activation`). Elegibilidade restrita a ciclos iniciados a partir de 01/12/2026, por id explícito, com confirmação do usuário; os ciclos de setembro são excluídos na própria função. Testes PGlite de concorrência, reversão em falha e idempotência.
- **Releitura:** rotina limitada e idempotente que reaplica a nova regra aos `vague_window` pendentes de conversas com ciclo vivo; os que não passam ficam `dismissed` com motivo, e o ciclo é reagendado pelo planejador, sem envio.
- **Origem do adiamento:** `handoff-view.server.ts` passa a devolver o compromisso que define a data e seu trecho; botões reutilizam o comando atômico de controle já existente (sem caminho paralelo).
- **Conferência diária:** nova consulta em lote na projeção somente-leitura de Hoje (sem agendar, enviar ou alterar ciclos), com testes do seletor puro.
- **Jobs:** confirmar o destino dos jobs agendados antes de publicar; se ainda apontarem à prévia, corrigir pelo mecanismo oficial sem duplicar jobs nem trocar credenciais.
- **Verificação:** lint, tipos, testes e build separados; fixtures em 1440px e 375px para ativação, conferência de dezembro e origem do adiamento. Atualizar `roadmap.md`, `AGENTS.md` (regra de pista de retorno e de adoção) e a memória do projeto.
