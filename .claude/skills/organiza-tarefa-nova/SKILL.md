---
name: organiza-tarefa-nova
description: Use quando o Robson pedir algo novo para construir, corrigir ou documentar no CNT Organiza — "quero que...", "cria...", "adiciona...", "corrige...", "nova tarefa". Atualiza a main, cria a branch certa e registra a tarefa.
---

# organiza-tarefa-nova

## Passos

1. **Árvore limpa?** `git status --porcelain`. Se houver mudanças: são de outra tarefa? Commite na branch atual (ou rode `organiza-handoff`) antes de trocar. Nunca descarte trabalho.
2. **Main atualizada:** `git switch main && git pull --ff-only`.
3. **Entender o pedido.** Se for funcionalidade nova ou mudança de comportamento relevante, siga `superpowers:brainstorming` → spec em `docs/superpowers/specs/` → `superpowers:writing-plans`. Correção pequena: vá direto.
4. **Nome da branch:** `<tipo>/<slug>` — tipos `feat`, `fix`, `docs`, `chore`, `refactor`, `test`; slug curto em português sem acento (`feat/lancamento-manual`).
5. `git switch -c <branch>`.
6. **Registrar** em `docs/sessoes/AAAA-MM-DD.md` (crie se não existir): uma linha "Iniciada `<branch>`: <objetivo>".
7. Se a tarefa resolve uma pendência, mude o frontmatter dela para `status: em-andamento` e `branch: <branch>`.
8. Diga ao Robson, em uma linha, qual branch foi criada e o que vai ser feito.
