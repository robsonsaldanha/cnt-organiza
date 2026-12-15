---
name: organiza-pendencia-listar
description: Use quando o Robson quiser ver ou fechar pendências do CNT Organiza — "quais as pendências?", "o que está pendente em finanças?", "fecha a pendência X". Lista por status, prioridade e módulo, e fecha as resolvidas.
---

# organiza-pendencia-listar

## Listar

1. Leia o frontmatter de `docs/pendencias/*.md` (ignore `_modelo.md`, `README.md`).
2. Filtro padrão: `status` ≠ `fechada`. Aceite filtros pedidos: módulo, prioridade, status, texto.
3. Mostre tabela: prioridade · título · módulo · idade (dias desde `criada`) · branch · arquivo.
4. Ordem: alta → baixa, depois mais antigas primeiro.

## Fechar

1. `status: fechada`, `fechada_em: AAAA-MM-DD`.
2. Seção **Resolução**: o que foi feito, PR/commit.
3. Nunca apague o arquivo.
4. Commit junto da tarefa que resolveu (preferível) ou em branch `docs/fechar-pendencias` + `organiza-tarefa-entregar`.
