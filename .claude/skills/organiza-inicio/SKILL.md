---
name: organiza-inicio
description: Use quando começar qualquer sessão no CNT Organiza, em qualquer computador — "bora", "vamos começar", "onde paramos?", "o que tem pra hoje?". Sincroniza com o GitHub, lê o último handoff e mostra pendências e branches abertas.
---

# organiza-inicio

Objetivo: em menos de um minuto, saber onde o projeto está e o que fazer agora.

## Passos

0. **Ferramentas:** `gh auth status` (não logado → peça ao Robson para rodar `gh auth login`).
1. **Repo presente e limpo?**
   - Se a pasta não é um clone: `gh repo clone robsonsaldanha/cnt-organiza` e entre nela.
   - `git status --porcelain` — se houver mudanças não commitadas, liste-as e avise antes de qualquer outra coisa.
2. **Sincronizar:** `git fetch --all --prune`.
   - `git rev-list --left-right --count main...origin/main` imprime `<à-frente> <atrás>` (esquerda = commits só locais; direita = commits só no GitHub).
   - Só atrás + árvore limpa → `git switch main && git pull --ff-only`.
   - Atrás + árvore suja → **não** atualize; avise o Robson explicitamente que a main local está desatualizada.
   - À frente → avise: há commit local na main não publicado (não deveria existir; investigue).
   - Os dois números > 0 (divergiu) → **pare** e relate; não force nada.
3. **Dependências:** se não existe `node_modules/` ou `package-lock.json` difere de `node_modules/.package-lock.json`, rode `npm ci`.
4. **Último handoff — em todas as branches**, não só na main (handoffs e pendências podem estar numa branch de tarefa ainda não mergeada):
   - `git log --all --since="30 days ago" --name-only --format="%h %cI %D" -- docs/handoffs docs/pendencias`
   - O handoff mais recente pode ser lido sem trocar de branch: `git show origin/<branch>:docs/handoffs/<arquivo>`.
   - Ignore `_modelo.md` e `README.md`. Extraia objetivo, estado, branch e próximos passos.
5. **Pendências abertas:** liste (main + branches vistas no passo 4) os arquivos de `docs/pendencias/` com `status: aberta` ou `em-andamento`, ordenados por prioridade (alta → baixa).
6. **Branches abertas:** `gh pr list --state open` e `git branch -r` (merges são squash, então `--no-merged` não é confiável: branch apagada no merge = entregue).
7. **Plano em andamento:** veja o plano mais recente em `docs/superpowers/plans/` e quais tarefas estão marcadas `[x]`.
8. **Resumo ao Robson** (até 10 linhas, português): onde paramos, próximos passos sugeridos, pendências de prioridade alta, branches/PRs abertos. Termine perguntando o que ele quer fazer, se não for óbvio.

## Não faça

- Não crie branch nem altere arquivos aqui — isso é da `organiza-tarefa-nova` / `organiza-tarefa-retomar`.
