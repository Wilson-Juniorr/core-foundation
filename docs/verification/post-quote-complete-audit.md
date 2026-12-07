# Auditoria do pós-cotação — 07/12/2026

## Escopo e limite da conclusão

Esta rodada verifica as regras do acompanhamento e consulta os ciclos existentes sem alterá-los. Aprovação nos testes não equivale a homologação do envio real, nem garante todos os acontecimentos possíveis. Não houve publicação, envio WhatsApp, migração de clientes ou alteração de credenciais.

## Diagnóstico real, somente leitura

- Os oito ciclos Smart mais recentes iniciados em dezembro têm `policy_key = null`. Não são ciclos `post_quote_v1`.
- Sete estão ativos; um está pausado. Entre os ativos, seis aguardam análise do cliente e um está com responsável humano.
- Nenhum desses oito tem `next_contact_at` ou ação pendente de envio. As datas exibidas são `next_evaluation_at`: **análise não é mensagem agendada**.
- Os registros das últimas ativações não mostram mensagem aceita pelo provedor. Não confundir isso com todos os contatos históricos: a adoção contabiliza o histórico real, inclusive mensagens agrupadas em até dez minutos.
- A consulta mais ampla de dezembro também identifica um Smart anterior aguardando aprovação. A seleção desta rodada é temporal, não por nome do fluxo.
- O job `followup-tick` responde HTTP 200 a cada minuto no destino de prévia. Não há logs correspondentes do publicado na última hora consultada. HTTP 200 prova acesso ao endpoint, não prova avaliação, envio ou recebimento.
- A ferramenta oficial de agendamentos mostra três jobs ativos (minuto/minuto/cinco minutos), sem metadados de destino gerenciado. A leitura SQL de comandos internos é recusada; nenhuma credencial foi lida, trocada ou reconstruída.

Dados pessoais e capturas reais não são versionados neste relatório. A conferência individual fornecida ao proprietário distingue a data real de análise da data apenas projetada após confirmação.

## Correções desta rodada

| Fronteira | Alteração | O que deve continuar verdadeiro |
| --- | --- | --- |
| Memória da conversa | Respostas inbound consecutivas são lidas juntas, até o outbound mais recente | Agradecimento não apaga pergunta anterior; rajada além do limite é desconhecida, não considerada encerrada |
| Mídia | Leitura conjunta usa o extrator existente; mídia parcial/falha/em processamento não é presumida compreendida | Pergunta em áudio antes de agradecimento mantém atendimento humano |
| Retomada | Avisos de recebimento/análise sem pedido podem seguir; compromissos e pedidos permanecem conservadores | Árbitro único, sensibilidade, instrução, pausa e aprovação continuam soberanos |
| Agenda | Retorno do pós-cotação usa a agenda persistida, cooldown, feriados e interseção de janelas | A IA não adiciona arbitrariamente dois ou três dias úteis a cada retorno |
| Decisão | Falha de IA pode usar decisão comercial neutra somente sem resposta, compromisso ou instrução pendente | Histórico ausente não inventa fatos; falha de IA não descarta compromissos, inclusive os vencidos |
| Espera sugerida | Espera de IA é limitada em relação à data persistida; quando não é seguro prosseguir, encaminha revisão humana | Limite de espera não autoriza passar por dívida humana, mídia, qualidade ou aprovação |
| Datas | Data completa explicitamente passada não vira automaticamente o mesmo dia em outro mês | Datas inválidas continuam em revisão; pedidos futuros preservam ano/hora/minutos |
| Execução | Pressão e pré-envio preservados | Não foi removida proteção global para fazer o ensaio passar |

## Rastreabilidade das verificações

- `post-quote-design.test.ts`: ritmo 24h+, oito contatos e objetivos, memória dos aceites, continuidade, reconhecimento vs pedido, burst, retorno persistido, janela e Natal, datas passadas/nascimento vs retorno futuro, situações comprovadas e limites comerciais.
- `customer-burst.test.ts`: extrator de áudio, mídia parcial/falha/processamento e falha de leitura.
- `post-quote-standard.test.ts`: decisor real e qualidade; fallback offline; compromisso pendente; resposta seguida de agradecimento; limite de espera sem liberar pendência.
- `stage-a.integration.test.ts`: motor real com PGlite/provedor falso, persistência, dispatch/aceite/contagem, nova resposta, aprovação, concorrência, transporte incerto, pausa, retorno e agenda.
- Suítes existentes de ativação/adopção: modalidade clássica/Smart/pós-cotação, inscrição sem envio, oportunidade, tenant, índice idempotente, locks, CAS, rollback e contagem histórica.
- `date-rules.test.ts`, `handoff.test.ts`, qualidade, CRM e calendário: regressões anteriores preservadas.

Nenhuma suíte integra dependência PGlite ao código da aplicação. Os ensaios com snapshot privado ficam temporários fora da entrega; não fazem parte da suíte nem são enviados ao provedor.

## Falhas encontradas e transparência

1. A primeira bateria executou 424 casos: 421 passaram; um fallback ignorou compromisso e dois setups PGlite excederam dez segundos. O comando invólucro terminou com zero, mas o Vitest registrou falha; não foi considerado aprovação.
2. Corrigido o fallback para preservar compromissos. Execução serial e limite de setup de trinta segundos evitam disputa de recursos; nenhuma regra ou fonte foi excluída.
3. Os novos casos reproduziram perdas de janela/feriado na retomada e falsas liberações de frases contendo pendência humana. Após correção, os 131 casos focados passaram. Uma revisão adicional fechou os padrões de reconhecimento para a frase inteira e retirou rótulos de apresentação da transcrição usada como evidência; a saudação inicial de uma resposta conjunta foi incluída sem aceitar caudas arbitrárias.
4. **Suíte final: 450/450 testes em 30 arquivos, 179,81 segundos, execução estável sem edições concorrentes. Lint global: zero erros e sete avisos preexistentes. Build automático do harness: OK em 07/12 23:43:48 UTC.** Resultados em `post-quote-complete-audit-results.txt`; não foi obtido resultado separado de tipos nesta rodada, nem executado build manual. Não usar o total de uma execução intermediária como resultado final.

## Dependências operacionais ainda abertas

- **Conta real na interface:** tentativas de acesso automático `--self` e conta única foram recusadas (não há correspondência do solicitante e há múltiplas contas). A conferência SQL é real; conferir fichas na tela do proprietário aguarda acesso autorizado. Não foi fingida uma sessão assinada.
- **Clientes de dezembro:** confirmação individual em Hoje; escolher oportunidade quando necessário. A adoção transacional existe (presença da RPC confirmada em leitura no banco), mas não foi chamada para os clientes reais nesta rodada. Os clientes anteriores a dezembro e congelados em setembro permanecem intocados.
- **Destino oficial dos jobs:** conversão in-place mantendo credencial depende da plataforma; contrato existente em `docs/post-quote-production-jobs.json`. Nenhum job duplicado ou SQL HTTP manual.
- **Publicado e recibo:** publicar após revisão e executar o roteiro com contato controlado pelo usuário. Aprovação e envio continuam sob seu controle.

O pós-cotação ainda não está homologado em produção. Datas projetadas após troca não são promessas de envio; nova mensagem, compromisso, pausa, aprovação ou falha de conexão podem manter espera identificada.