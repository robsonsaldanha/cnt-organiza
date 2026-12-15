---
name: organiza-tarefa-retomar
description: Use quando for voltar a uma tarefa que ficou pela metade no CNT Organiza — "volta naquela tarefa", "continua o que estava fazendo", "retoma a branch X". Lista branches pendentes, troca e recupera o contexto.
---

# organiza-tarefa-retomar

## Passos

1. `git fetch --all --prune`.
2. **Listar pendentes:** branches locais e remotas não mergeadas na main, com último commit e data:
   `git for-each-ref --sort=-committerdate --format='%(refname:short) | %(committerdate:relative) | %(subject)' refs/heads refs/remotes/origin | grep -v -E 'main|HEAD'`
   Cruze com `gh pr list --state open`.
3. Se o Robson não disse qual, mostre a lista e pergunte.
4. **Árvore limpa** antes de trocar (mesma regra da `organiza-tarefa-nova`).
5. `git switch <branch>` (se só existe no remoto: `git switch --track origin/<branch>`).
6. **Trazer a main:** `git merge origin/main` (branch já publicada) ou `git rebase origin/main` (só local). Conflito → `resolving-merge-conflicts`.
7. **Contexto:** leia o handoff mais recente que cita essa branch em `docs/handoffs/`, a pendência ligada (`branch:` no frontmatter) e o plano em `docs/superpowers/plans/` se houver.
8. `npm install && npm test` para saber o estado real.
9. Resuma ao Robson: o que a branch faz, o que falta, se os testes passam.
