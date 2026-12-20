# Tarefas

Rotinas da casa, o que surge do nada e projetos com etapas. Critério: **anotar em 2 segundos** e **não esquecer**. Desenho: [spec](../superpowers/specs/2026-12-16-tarefas-design.md) · plano: [plano](../superpowers/plans/2026-12-17-tarefas.md). Vários responsáveis e Mercado: [spec](../superpowers/specs/2026-12-19-tarefas-mercado-design.md) · [plano](../superpowers/plans/2026-12-19-tarefas-mercado.md).

## Conceitos

- **Lista:** da **família** (todos veem) ou **individual** (dono + quem o vê, regra "A vê B" de [PERMISSOES](../PERMISSOES.md)). Tem nome (cifrado), cor, ícone e **visão**: lista (agrupada por prazo) ou **kanban**.
- **Colunas do kanban:** cada lista nasce com **A fazer · Fazendo · Feito**. "Feito" é marcada como **concluída**: mover uma tarefa para ela conclui; tirar de lá reabre. Dá para renomear, criar (entra antes da primeira concluída), reordenar e excluir colunas; a lista precisa de ao menos uma coluna aberta. Excluir coluna leva as tarefas para a primeira aberta.
- **Caixa de entrada:** tarefa sem lista. Nela vale o escopo da própria tarefa (padrão: individual).
- **Tarefa:** título e notas (cifrados), lista e coluna, **responsáveis** (um ou mais membros; **um conclui para todos**), prazo (data) e hora opcionais, **prioridade** (nenhuma/baixa/média/alta), **etiquetas**, **checklist** (itens cifrados), **repetição**, **lembrete**. Status: aberta, concluída ou pulada.
- **Etiqueta:** da família, nome cifrado (`#casa`). Mesmo nome sem diferença de maiúscula/acento = mesma etiqueta. Etiqueta excluída some das tarefas na leitura.
- **Repetição:** diária, semanal (dias da semana), mensal (dia X, ou "1ª/2ª/3ª/4ª/última sexta") ou anual, **a cada N**; contada **pela data prevista** (lixo toda terça) ou **a partir da conclusão** (regar 3 dias depois). Precisa de data.
  - Concluir (ou **pular esta vez**) uma repetida cria a **próxima** da mesma **série** (`serie_id`), com o checklist zerado, e guarda o vínculo (`proxima_id`).
  - Pela data prevista, concluir atrasado não cria outra já atrasada: a próxima é a primeira data da regra depois do dia da conclusão.
  - Dia 31 cai no último dia dos meses curtos e volta ao 31; 29/02 vira 28/02 nos anos comuns e volta ao 29 no bissexto.
  - **Sequência** (rotinas): ocorrências seguidas concluídas no prazo; atraso, pulo ou ocorrência vencida em aberto zera. O detalhe mostra o histórico (feita/pulada) e a sequência atual e a melhor.
- **Reabrir / desfazer:** reabrir uma concluída volta para aberta e, se ela gerou uma próxima que ainda está aberta, exclui (lógico) essa próxima. O app mostra "Desfazer" por 5 segundos depois de concluir.
- **Lembrete:** minutos antes do prazo+hora; sem hora, conta a partir das **8h** do dia ("no dia às 8h" = 0). Opções no app: na hora, 10 min, 30 min, 1 h, 2 h, 1 dia antes.

## Captura rápida

Uma linha em português, em qualquer tela de Tarefas: `pagar luz amanhã 9h #casa !alta @Samila`. Função pura `interpretarCaptura` em `packages/shared/src/tarefas.ts` (testada). Entende:

| Escrito | Vira |
|---|---|
| `hoje`, `amanhã`/`amanha`, `depois de amanhã` | data |
| `segunda` … `domingo` (com ou sem `-feira`) | próxima ocorrência (hoje conta) |
| `dia 20` | dia 20 deste mês, ou do próximo se já passou (limitado ao fim do mês) |
| `20/12`, `20/12/2027`, `20/12/27` | data (sem ano: este ano, ou o próximo se já passou) |
| `em 3 dias`, `daqui 3 dias` | hoje + 3 |
| `9h`, `9:30`, `14h30` (com ou sem `às`) | hora; só hora → hoje |
| `#etiqueta` | etiqueta (cria se não existir) |
| `!alta`, `!media`/`!média`, `!baixa` | prioridade |
| `@nome` | responsável, pelo primeiro nome do membro (sem acento/maiúscula); vários `@` = vários responsáveis |

Palavras de ligação logo antes da data/hora (`na`, `no`, `em`, `às`, `até`, `pra`…) somem junto. O que não entende fica no título (`ter paciência` não vira terça; `@joão` sem membro fica no título). Sem nada além do título, a tarefa cai na **caixa de entrada**; na tela "Hoje", a tarefa sem data ganha a data de hoje.

## Visibilidade e permissões

- **Quem vê:** os responsáveis sempre; tarefa em lista segue a lista; na caixa de entrada segue o escopo da tarefa. O dev vê tudo (auditado).
- **Criar:** qualquer membro, inclusive dependente.
- **Editar/excluir tarefa e itens do checklist** (no mercado também quantidade, unidade e quem pega): quem criou, um dos responsáveis, o dono da lista, admin ou dev.
- **Concluir, pular, reabrir, mover no kanban e marcar item do checklist:** quem vê a tarefa.
- **Lista e colunas:** editar/excluir é do dono da lista, admin ou dev. Excluir a lista exclui (lógico) as tarefas dela.
- **Etiquetas:** qualquer membro cria; editar/excluir é de quem criou, admin ou dev.
- Busca, relatório e lembretes só usam o que a pessoa vê.

## Telas (aba Tarefas)

- **Início:** busca (texto decifrado no servidor) com filtros de responsável, etiqueta e prioridade; captura rápida; **Hoje** (atrasadas + hoje), **7 dias** (de amanhã até hoje+7, por dia) e **Entrada** (sem lista). Hoje e 7 dias mostram as **suas e as sem responsável**; "Mostrar as de todos" mostra o resto. Ao lado (ou abaixo no celular): listas, Concluídas, Relatórios.
- **Lista:** captura rápida da lista; visão **Lista** (Atrasadas, Hoje, Amanhã, Próximos 7 dias, Depois, Sem data; concluídas recentes recolhidas) ou **Kanban**. No site, **arrastar** o cartão para outra coluna; no celular, **segurar** o cartão → "Mover para…". "Editar" abre nome, cor, ícone, quem vê, visão e colunas.
- **Folha da tarefa:** bolinha para concluir/reabrir, título, notas, checklist (marca na hora), data, hora, lembrete, repetição, lista, responsável, só minha (caixa de entrada), prioridade e etiquetas; histórico e sequência das rotinas; pular esta vez; excluir. Quem não pode editar vê os detalhes e ainda conclui e marca itens.
- **Concluídas:** por dia, mais recentes primeiro (até 300); a bolinha reabre.
- **Relatórios:** últimas 4/8/12/26 semanas: concluídas por semana (segunda a domingo), por pessoa (quem concluiu), no prazo × atrasadas, por lista e por etiqueta (feitas × abertas), sequências das rotinas e as paradas há mais tempo (abertas sem mudança há 7 dias ou mais).

## Mercado

Tarefa de `tipo = mercado`. Entrada: aba Tarefas → **Mercado** (compras abertas, **Novo mercado**, cadastro). Tocar num mercado em qualquer lista abre a tela da compra.

- **Novo mercado:** nome, data, **quem vai** (responsáveis) e "começar com" uma lista salva (ou vazia). Fica da família.
- **Item:** produto do cadastro, **quantidade** (− / + ou digitada; passo 0,5 em kg/L, 100 em g/ml, 1 no resto), **unidade** (un, kg, g, L, ml, pct, cx, dz) e **quem pega** (um membro ou qualquer um).
- **Tela da compra:** itens por categoria (na ordem das categorias), cada um com seu ícone, filtros **Todos / Só os meus / Faltam**, toque na bolinha marca como pego, toque no item abre quantidade/unidade/quem pega/tirar. "Adicionar item" digitado cria o produto no cadastro se ainda não existe. Tocar em **Quando** muda a data (calendário ou digitada; "Tirar a data" deixa sem data); tocar em **Quem vai** abre a edição. A edição do mercado não mostra o checklist cru.
- **Dividir por categoria** (com 2+ pessoas): cada categoria fica com uma pessoa só, equilibrando o número de itens (função pura `dividirPorCategoria` em `apps/mobile/src/lib/mercadoRegras.ts`).
- **Escolher do cadastro:** itens por categoria com ícone e **chave liga/desliga**; cada mudança é salva na hora (sem botão Salvar; "Pronto" volta). Ligar põe 1 (ou a quantidade da lista somada); tocar no item ligado abre quantidade e unidade (zero desliga). Segurar o item ou tocar no ícone abre a edição do item (nome, categoria, unidade, ícone, excluir). Busca, "Cadastrar «nome»" (já entra ligado) e "Somar uma lista salva" (fica a maior quantidade). A mesma tela monta as listas salvas.
- **Concluir:** se sobrou item não pego, pergunta se **leva para o próximo mercado** aberto (o de data mais próxima; sem data por último) ou para um novo sem data. Produto já pendente no destino não repete. O mercado concluído guarda o que foi planejado. Mercado que se repete não leva (a próxima já vem com todos os itens).
- **Salvar como lista:** os itens e quantidades viram uma lista salva.

**Cadastro (da família inteira):** qualquer membro cria, edita e exclui (lógico, auditado).

- **Categorias:** na primeira leitura, a família ganha Hortifrúti, Açougue, Padaria, Laticínios, Mercearia, Bebidas, Limpeza, Higiene e Outros. Dá para renomear, criar, excluir e mudar a ordem (setas). Categoria excluída deixa seus itens "Sem categoria".
- **Itens (produtos):** nome (cifrado; mesmo nome sem diferença de maiúscula/acento = mesmo item), categoria e unidade padrão. Item novo digitado cai na categoria **sugerida pelo nome** (`categoriaSugerida` em `apps/api/src/modulos/tarefas/mercado.ts`: "leite" → Laticínios, "água sanitária" → Limpeza) ou em Outros. Excluir tira das listas salvas; mercados já montados não mudam. **Ícone:** 140 ícones genéricos de mercado embutidos no app ([Fluent Emoji](../../apps/mobile/assets/mercado/LICENCA.md), licença MIT). O app escolhe pelo nome (`iconeSugerido` em `apps/mobile/src/lib/mercadoIcones.ts`: "barra de chocolate" → chocolate), senão pelo ícone da categoria, senão o carrinho; a família pode escolher outro numa grade (guardado cifrado em `icone_cifrado`). Catálogo e palavras em `mercadoIconesCatalogo.ts`.
- **Listas salvas:** nome e itens com quantidade. Editar troca todos os itens de uma vez.

Fora por agora: preço, total e ligação com Finanças.

## Lembretes no celular

`apps/mobile/src/lib/lembretes.ts` (`agendarLembretes("tarefas", …)`) agenda notificações locais (expo-notifications) das tarefas **abertas, com lembrete, em que você é um dos responsáveis ou que não têm responsável**. Reagenda ao abrir o app (área logada) e depois de qualquer mudança em tarefas. Só os próximos 50. Sem lembrete nenhum, só limpa e não pede permissão. Na web não faz nada.

## API

Prefixo `/api/familias/:fid/tarefas`. Zod em todas as rotas; toda escrita audita.

| Rota | Faz |
|---|---|
| `GET /` | Tarefas que a pessoa vê. `status=aberta` (padrão) \| `concluida` (inclui puladas) \| `todas`; filtros `q`, `listaId`, `responsavelId` (está entre os responsáveis), `etiquetaId`, `prioridade`, `limite` |
| `POST /` | Cria. Aceita `tipo` (`comum`/`mercado`), `responsaveis` (ids; `responsavelId` dos apps antigos também vale), `etiquetas` (ids) e `novasEtiquetas` (nomes), `itens` (texto ou `{ texto \| produtoId, quantidade, unidade, responsavelId }`), `repeticao`, `lembreteMinutos`, `escopo` (só caixa de entrada). A resposta traz `responsaveis` e `responsavelId` (o primeiro) |
| `GET /:id` | Detalhe + `historico` e `sequencia` (rotinas) |
| `PATCH /:id`, `DELETE /:id` | Edita / exclui (lógico). Mudar de lista põe na primeira coluna aberta da nova |
| `POST /:id/concluir`, `/pular`, `/reabrir` | Concluir aceita `{ levarPendentes }` (mercado). Devolvem `{ tarefa, proxima, levadosPara }` (concluir/pular) ou a tarefa. Concluir duas vezes → 409 (condicional ao status; duas pessoas ao mesmo tempo geram uma próxima só) |
| `POST /:id/mover` | `{ colunaId }` no kanban; coluna concluída conclui, sair dela reabre |
| `POST /:id/itens`, `PATCH/DELETE /itens/:id` | Checklist (mesmo formato de item do `POST /`). `PATCH` só com `feito`: quem vê; o resto: quem edita |
| `GET /relatorio?semanas=8` | Relatório (função pura `relatorio` em `modulos/tarefas/regras.ts`) |
| `GET/POST /listas`, `PATCH/DELETE /listas/:id` | Listas (com colunas e contagem de abertas) |
| `POST /listas/:id/colunas`, `PATCH/DELETE /colunas/:id` | Colunas do kanban |
| `GET/POST /etiquetas`, `PATCH/DELETE /etiquetas/:id` | Etiquetas |
| `GET /api/familias/:fid/mercado` | Cadastro inteiro: `{ categorias, produtos, listas }` (cria as categorias padrão na primeira vez) |
| `POST /mercado/categorias`, `PATCH/DELETE /mercado/categorias/:id` | Categorias (`nome`, `ordem`) |
| `POST /mercado/produtos`, `PATCH/DELETE /mercado/produtos/:id` | Itens (`nome`, `categoriaId`, `unidade`, `icone`: chave do catálogo ou `null` = automático). Criar com nome existente devolve o existente; renomear para um nome que já existe → 409 |
| `POST /mercado/listas`, `PATCH/DELETE /mercado/listas/:id` | Listas salvas (`nome`, `itens: [{ produtoId, quantidade, unidade }]`) |

Código: `apps/api/src/modulos/tarefas/` (`regras.ts` puro e testado; `listas.ts` é cópia das listas fixas de `packages/shared/src/tarefas.ts`, conferida por teste). App: `apps/mobile/src/lib/tarefas.ts`, `tarefasRegras.ts` (visões, rótulos, lembretes; testado), `mercadoRegras.ts` (agrupar, dividir, quantidades; testado), `componentes/tarefas/`, telas em `app/(app)/(abas)/tarefas/` (`mercado`, `compra`, `escolher`, `mercado-itens`, `mercado-listas`). API do mercado: `apps/api/src/modulos/tarefas/mercado.ts`.

## Ver no navegador sem a VPS

`npx tsx test/apoio/servidor-local.ts` (em `apps/api`, com o túnel e o `.env.teste`) esvazia o banco de **teste**, cria uma família de exemplo com tarefas e serve a API junto com `apps/mobile/dist` (gere antes com `npx expo export --platform web --output-dir dist`) em `http://127.0.0.1:4100`. Entre com `admin-a@exemplo.test` / `senha-forte-123`.
