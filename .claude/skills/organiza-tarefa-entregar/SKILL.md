---
name: organiza-tarefa-entregar
description: Use quando uma tarefa do CNT Organiza estiver pronta para ir para a main — "pode entregar", "manda pra main", "finaliza", "faz o PR", ou ao terminar a implementação. Roda testes, atualiza docs, revisa segurança, abre PR e faz o merge.
---

# organiza-tarefa-entregar

O Claude faz o merge sem pedir autorização ao Robson (decisão dele). O que não pode é entregar quebrado.

## Passos

1. **Na branch certa?** `git branch --show-current` ≠ `main`.
2. **Qualidade:** `npm run lint && npm test && npm run verificar`. **Falhou → pare**, corrija (use `superpowers:systematic-debugging`), rode de novo.
3. **Só o que é da tarefa:** `git status` e `git diff main...HEAD --stat`. Arquivo não relacionado ou não rastreado que não é da tarefa → **pare** e resolva (outra branch, pendência ou `.gitignore`) antes de seguir.
4. **Docs:** rode `organiza-docs`. Comportamento mudou sem doc atualizado = não entrega.
5. **Segurança:** se o diff toca auth, cifra, permissões, banco, notificações, `.env*` ou scripts de deploy → rode `organiza-seguranca`.
6. **Registrar no mesmo PR:** linha em `docs/sessoes/AAAA-MM-DD.md` ("Entregue `<branch>`: <resumo>"); se fechou pendência: `status: fechada`, `fechada_em`, resolução.
7. **Commit:** adicione arquivos **pelo nome** (`git add -- <arquivos>`), nunca `git add -A` / `git add .`. Mensagem convencional, português, com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).
8. `git push -u origin HEAD`.
9. **PR:** escreva o corpo num arquivo (resumo, como testar, docs atualizados; última linha `🤖 Generated with [Claude Code](https://claude.com/claude-code)`) e rode `gh pr create --base main --title "<tipo>: <resumo>" --body-file <arquivo>`.
10. **CI:** espere o check `verificar` aparecer (`gh pr checks` lista algo), depois `gh pr checks --watch --fail-fast`. **Só siga se terminar com código 0.** Vermelho → corrija na branch e volte ao passo 2.
11. **Merge:** `gh pr merge --squash --delete-branch`. A `main` é protegida e exige o check `verificar` verde — se o merge for recusado, o CI não passou: volte ao passo 10.
12. **Voltar:** `git switch main && git pull --ff-only`.
13. Se for deploy-relevante, pergunte-se se cabe `organiza-deploy` agora.
