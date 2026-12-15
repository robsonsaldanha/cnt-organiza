---
titulo: Melhorias menores apontadas na revisão da Fase 1
status: aberta
prioridade: baixa
criada: 2026-12-15
modulo: docs
branch:
fechada_em:
---

## Contexto

Revisão independente da branch `chore/fundacao` apontou itens menores, não bloqueantes.

## O que precisa ser feito

1. `scripts/verificar-links.mjs`: detectar execução direta com `pathToFileURL(process.argv[1]).href`; tratar `decodeURI` com `%` solto; ignorar links dentro de código inline.
2. CI: adicionar checagem de tipos (`tsc --noEmit`) por workspace (entra naturalmente na Fase 2).
3. `docs/sessoes/AAAA-MM-DD.md` compartilhado por branches paralelas gera conflito: avaliar um arquivo por sessão/branch.
4. `organiza-tarefa-retomar`: o `grep -v 'main|HEAD'` descarta branches com "main" no nome; listar só não entregues (lembrar: merge é squash).
