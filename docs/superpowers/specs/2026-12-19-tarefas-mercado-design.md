# Tarefas: vários responsáveis e Mercado — design

Aprovado pelo Robson em 2026-12-19 (conversa).

## Por quê

O casal divide tarefas e vai ao mercado junto ou separado. Hoje cada tarefa tem um responsável só, e o checklist é texto solto: sem quantidade, sem dividir quem pega o quê, e a lista do mês é redigitada toda vez.

## O que entra

1. **Vários responsáveis por tarefa.** Um concluir conclui para todos (decisão do Robson). A tarefa aparece em "Hoje", nos lembretes e na visibilidade de cada responsável. Captura rápida aceita vários `@nome`.
2. **Mercado** é um tipo de tarefa (`tipo = mercado`), na aba Tarefas:
   - data (prazo), quem vai (responsáveis) e itens;
   - cada item: produto do cadastro, **quantidade** (− / + ou digitada), unidade e **quem pega** (um membro);
   - tela da compra: itens por categoria, filtro "Só os meus", toque marca como pego;
   - ao concluir, os itens não pegos podem ir para o próximo mercado aberto (ou um novo, sem data).
3. **Cadastro da família:** categorias (vêm 9 prontas, editáveis), produtos (nome, categoria, unidade padrão) e **listas salvas** (produtos com quantidade). Item novo digitado entra no cadastro sozinho. "Salvar este mercado como lista".

## Fora (por agora)

Preço, total da compra e ligação com Finanças.

## Abordagens consideradas

- **Mercado como tipo de tarefa (escolhida):** reaproveita data, responsáveis, lembrete, visibilidade, concluir/reabrir e auditoria; o item do checklist ganha campos opcionais. Custo: o checklist carrega colunas que só o mercado usa.
- **Módulo Mercado separado:** modelo mais limpo, mas duplicaria data, responsáveis, lembretes, permissões e telas, e o mercado não apareceria em "Hoje".
- **Só checklist com texto "2x leite":** zero esforço, mas não divide itens, não soma nada e não tem cadastro — não atende o pedido.

## Decisões técnicas (Claude)

- `tarefa.responsaveis` (JSON de ids) substitui `responsavel_id`; a migração copia o valor antigo. A API ainda aceita `responsavelId` e devolve `responsavelId` (primeiro responsável) para apps que não atualizaram.
- `tarefa_item` ganha `produto_id`, `quantidade` (double), `unidade`, `responsavel_id` (quem pega).
- Tabelas novas: `mercado_categoria`, `mercado_produto`, `mercado_lista`, `mercado_lista_item`. Nomes cifrados com a chave da família (AAD por tabela/id/coluna). Exclusão lógica.
- Cadastro é da família inteira: qualquer membro cria, edita e exclui (lógico, auditado). Categorias padrão criadas na primeira leitura de uma família sem nenhuma.
- Unidades: `un`, `kg`, `g`, `L`, `ml`, `pct`, `cx`, `dz`.
