# Fluxo de trabalho

O Claude conduz todo o fluxo git sem pedir autorização ao Robson.

## Sessão

1. **Início:** `organiza-inicio` (sincroniza, lê último handoff, mostra pendências e branches).
2. **Trabalho:** `organiza-tarefa-nova` ou `organiza-tarefa-retomar`.
3. **Entrega:** `organiza-tarefa-entregar` (testes, docs, segurança, PR, merge).
4. **Fim:** `organiza-handoff`.

## Branches

- `main` sempre verde e implantável. Nada direto na `main`.
- Nome: `<tipo>/<slug>` — tipos `feat`, `fix`, `docs`, `chore`, `refactor`, `test`.
- Uma tarefa = uma branch = um PR.

## Commits

- Convencionais, em português: `feat: lançamento manual de despesa`.
- Terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Identidade git usa o e-mail noreply do GitHub (repo público).

## Pull requests

- Título no formato do commit; descrição com resumo, como testar e docs atualizados; termina com `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- CI verde é obrigatório: a `main` é protegida e exige o check `verificar`. Merge **squash**, apagando a branch.

## Planos e specs

Funcionalidade grande: design em `docs/superpowers/specs/`, plano em `docs/superpowers/plans/`, executado por fase.

## Registros

- `docs/sessoes/` — o que cada sessão fez (curto).
- `docs/handoffs/` — passagem completa entre sessões.
- `docs/pendencias/` — o que ficou para depois.
- `docs/decisoes/` — por que escolhemos X.
