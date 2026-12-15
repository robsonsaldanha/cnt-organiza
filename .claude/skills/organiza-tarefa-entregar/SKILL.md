---
name: organiza-tarefa-entregar
description: Use quando uma tarefa do CNT Organiza estiver pronta para ir para a main — "pode entregar", "manda pra main", "finaliza", "faz o PR", ou ao terminar a implementação. Roda testes, atualiza docs, revisa segurança, abre PR e faz o merge.
---

# organiza-tarefa-entregar

O Claude faz o merge sem pedir autorização ao Robson (decisão dele). O que não pode é entregar quebrado.

## Passos

1. **Na branch certa?** `git branch --show-current` ≠ `main`.
2. **Qualidade:** `npm run lint && npm test && npm run verificar`. **Falhou → pare**, corrija (use `superpowers:systematic-debugging`), rode de novo.
3. **Só o que é da tarefa:** `git status` e `git diff main...HEAD --stat`. Arquivo não relacionado → tire do commit ou explique.
4. **Docs:** rode `organiza-docs`. Comportamento mudou sem doc atualizado = não entrega.
5. **Segurança:** se o diff toca auth, cifra, permissões, banco, notificações, `.env*` ou scripts de deploy → rode `organiza-seguranca`.
6. **Registrar no mesmo PR:** linha em `docs/sessoes/AAAA-MM-DD.md` ("Entregue `<branch>`: <resumo>"); se fechou pendência: `status: fechada`, `fechada_em`, resolução.
7. **Commit** (convencional, português, com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).
8. `git push -u origin HEAD`.
9. **PR:** `gh pr create --base main --title "<tipo>: <resumo>" --body "<resumo, como testar, docs atualizados>\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)"`.
10. **CI:** `gh pr checks --watch`. Vermelho → corrija na branch e volte ao passo 2.
11. **Merge:** `gh pr merge --squash --delete-branch`.
12. **Voltar:** `git switch main && git pull --ff-only`.
13. Se for deploy-relevante, pergunte-se se cabe `organiza-deploy` agora.
