---
name: organiza-relatorio
description: Use quando o Robson quiser uma visão geral do CNT Organiza — "relatório", "o que já foi feito?", "como está o projeto?", "resumo das últimas sessões". Junta sessões, handoffs, pendências, commits e PRs num relatório.
---

# organiza-relatorio

## Fontes

- `docs/sessoes/*.md` e `docs/handoffs/*.md` (período pedido; padrão: últimos 14 dias).
- `docs/pendencias/*.md` (frontmatter).
- `git log --since="<período>" --oneline origin/main`.
- `gh pr list --state all --limit 30`.
- Planos em `docs/superpowers/plans/` (tarefas `[x]` × `[ ]`).
- `docs/VISAO.md` (tabela de módulos e estado).

## Formato (português, direto)

1. **Resumo** — 3 linhas: onde o projeto está.
2. **Entregue** no período — por módulo, com PR.
3. **Em andamento** — branches/PRs abertos e o que falta.
4. **Pendências** — por prioridade (alta primeiro), com idade.
5. **Fases** — qual fase do roadmap, % de tarefas feitas no plano atual.
6. **Próximos passos sugeridos** — até 3.

Se o Robson pedir em arquivo, salve em `docs/relatorios/AAAA-MM-DD.md` e entregue pela `organiza-tarefa-entregar`.
