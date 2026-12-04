# Revisão visual da operação diária — direção 3.0

Base revisada: `33d5520`. Esta etapa corrige a lacuna da entrega funcional anterior: havia três filas e melhores comandos, mas não uma direção visual nova consistente. Nenhuma publicação, migração, alteração de clientes reais, credencial, job ou envio de WhatsApp foi realizada.

## Auditoria visual antes/depois

As capturas usam as rotas reais da aplicação com autenticação e respostas sintéticas interceptadas. Não são mocks introduzidos no produto. Todas as oito visões foram renderizadas em Chromium, sem erro de página ou rolagem horizontal.

| Superfície | Antes | Depois verificável |
| --- | --- | --- |
| Hoje | Três listas verticais longas, mesmo fundo e peso visual, sem resumo ou cobertura explícita. | Resumo compacto com contagens reais, filtro por Prioridade/Retornos/Automático, uma lista principal com pessoa, próximo passo, horário, responsável e ação; cobertura e limites das consultas visíveis. |
| Conversas | Lista estreita sem hierarquia de seleção, área de leitura vazia na fixture base e controles laterais com cartões semelhantes. | Lista com avatar, prévia e seleção; três zonas claras em desktop; mensagens confortáveis, compositor limpo e acompanhamento com seções hierárquicas; gaveta e foco preservados no celular. |
| Clientes | Blocos com badges duplicados e termos técnicos, sem escaneamento em colunas. | Busca/filtros em uma única barra, cabeçalho de colunas em desktop, situação, próximo contato, responsável e ação contextual; termos de follow-up traduzidos para contato. |
| Ficha | Cabeçalho seguido apenas de oportunidades; acompanhamento ficava fora do resumo. | Resumo compacto do contato e da negociação, navegação por sublinhado e pós-cotação em destaque já no Resumo; ferramentas avançadas permanecem recolhidas. |

Pranchas exportáveis: [desktop 1440px](visual-redesign/comparison-1440.png) e [celular 375px](visual-redesign/comparison-375.png). Os pares individuais estão em `visual-redesign/before/` e `visual-redesign/after/`.

## Sistema visual aplicado

- Navegação lateral compacta de 240px, marca e seção Operação, item ativo com fundo, indicador e ícone; demais recursos preservados em Mais recursos.
- Cabeçalho de trabalho com escala tipográfica maior, busca global visível, ação contextual antes dos utilitários e navegação móvel em diálogo Radix com retorno de foco.
- Manrope para títulos e Open Sans para leitura; tokens semânticos de cor, superfície e sombra em `src/styles.css`; nenhum gradiente decorativo, glass, neon ou gráfico inventado.
- Botões primários, secundários e ghost visualmente distintos; foco com dois pixels; alvos principais de 44px; badges com texto além da cor.
- Uma superfície principal por região, em vez de cartões para cada pequeno bloco. As consultas em lote existentes foram reutilizadas; não há consulta N+1 por cliente.

## Jornadas verificadas com fixtures

Em 1440×1000 e 375×812:

1. Hoje → Responder cliente → conversa; texto digitado preservado ao abrir/fechar contexto e trocar de conversa.
2. Contexto lateral no desktop e gaveta móvel; Escape e retorno de foco; setas do teclado nos filtros de Hoje.
3. Busca e filtro de Clientes; lista, mensagens e compositor sem overflow.
4. Ativação sem oportunidade, com oportunidade única e com escolha entre duas; erro legado visível sem falso sucesso; ativação sintética bem-sucedida em cenário separado.
5. Retomada pelo comando existente e resolução de envio incerto com evidência; nenhuma trava foi ignorada ou substituída.
6. Estados de carregamento, erro e vazio, com capturas próprias.
7. Axe Core 4.10.3, regras WCAG 2 A/AA e 2.1 AA: zero violações nas oito visões das quatro telas. A fixture inicial apontou apenas título/idioma do HTML temporário; corrigidos e auditada novamente.

Resultados brutos: `visual-redesign/journeys.txt`, `visual-redesign/axe.txt`, `visual-redesign/lint.txt` e `visual-redesign/tests.txt`.

## Checks do código

- Tipos: `bunx --bun tsgo --noEmit`, zero erros após remover o arquivo temporário das fixtures.
- Lint global: zero erros e os mesmos sete avisos preexistentes de Fast Refresh.
- Testes: 253/253 em 24 arquivos, suíte Vitest completa com dois workers em 106,75s; resultado em `visual-redesign/tests.txt`.
- Build do harness: `build OK` às 18:41:58 UTC após remover a fixture; a entrada final é conferida novamente antes do commit.
- `git diff --check`: sem whitespace inválido; nenhum arquivo de motor, estratégia, pitches, servidor, migração ou permissão alterado.

## Reprodução isolada

1. Copiar `visual-redesign/preview.tsx.txt` temporariamente para `src/__visual-redesign-preview.tsx`.
2. Executar `python3 docs/verification/visual-redesign/capture_visual.py after` e os dois scripts `check_journey.py` / `check_full_journey.py` com o dev server ativo.
3. Para Axe, baixar `axe-core@4.10.3/axe.min.js` em `/tmp/browser/visual-redesign/axe.min.js` e usar o ensaio documentado no log.
4. Remover `src/__visual-redesign-preview.tsx` imediatamente. O arquivo é um harness temporário e não pertence à aplicação nem ao build definitivo.

## Limitações e bloqueadores preservados

- Esta é uma entrega para revisão visual no preview, não homologação de produto final nem publicação.
- Fixtures comprovam renderização e composição dos comandos; os guards reais continuam cobertos pelos testes isolados. Nenhum envio ou cliente real foi usado.
- Cron/produção, latência e adoção transacional legada continuam bloqueadores separados e não foram dados como resolvidos.
- Falha real de conexão, grandes bases, edição de aprovação entre montagens e preservação de scroll entre conversas ainda exigem homologação dedicada. Rascunho continua não persistindo após recarregar a página.
- Nenhuma migração é necessária para esta etapa. Comercialização, equipe e faturamento continuam fora do escopo.
