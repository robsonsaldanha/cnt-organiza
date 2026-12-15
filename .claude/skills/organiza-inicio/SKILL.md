---
name: organiza-inicio
description: Use quando começar qualquer sessão no CNT Organiza, em qualquer computador — "bora", "vamos começar", "onde paramos?", "o que tem pra hoje?". Sincroniza com o GitHub, lê o último handoff e mostra pendências e branches abertas.
---

# organiza-inicio

Objetivo: em menos de um minuto, saber onde o projeto está e o que fazer agora.

## Passos

1. **Repo presente e limpo?**
   - Se a pasta não é um clone: `gh repo clone robsonsaldanha/cnt-organiza` e entre nela.
   - `git status --porcelain` — se houver mudanças não commitadas, liste-as e avise antes de qualquer outra coisa.
2. **Sincronizar:** `git fetch --all --prune`.
   - `git rev-list --left-right --count main...origin/main` → se a main local está atrás, `git switch main && git pull --ff-only` (só se a árvore estiver limpa). Se estiver à frente, avise: há commit local não publicado.
3. **Dependências:** se `package-lock.json` mudou desde o último `npm install` (ou não há `node_modules`), rode `npm install`.
4. **Último handoff:** leia o arquivo mais recente de `docs/handoffs/` (ignore `_modelo.md` e `README.md`). Extraia objetivo, estado e próximos passos.
5. **Pendências abertas:** liste os arquivos de `docs/pendencias/` com `status: aberta` ou `em-andamento`, ordenados por prioridade (alta → baixa).
6. **Branches abertas:** `git branch -r --no-merged origin/main` e `gh pr list --state open`.
7. **Plano em andamento:** veja o plano mais recente em `docs/superpowers/plans/` e quais tarefas estão marcadas `[x]`.
8. **Resumo ao Robson** (até 10 linhas, português): onde paramos, próximos passos sugeridos, pendências de prioridade alta, branches/PRs abertos. Termine perguntando o que ele quer fazer, se não for óbvio.

## Não faça

- Não crie branch nem altere arquivos aqui — isso é da `organiza-tarefa-nova` / `organiza-tarefa-retomar`.
