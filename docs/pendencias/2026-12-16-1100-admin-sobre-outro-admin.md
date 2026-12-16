---
titulo: Admin pode resetar a senha ou excluir outro admin da mesma família?
status: fechada
prioridade: baixa
criada: 2026-12-16
modulo: usuarios
branch: docs/admin-sobre-admin
fechada_em: 2026-12-16
---

## Contexto

Decisão de produto (Robson). Hoje um `admin_familia` pode resetar a senha e remover outro admin da mesma família. Para o casal não faz diferença; importa quando houver famílias com mais de um admin que não confiam totalmente um no outro.

## O que precisa ser feito

- Robson decide: liberado (como hoje), proibido (só o suporte), ou só o admin mais antigo.
- Implementar a regra com teste e atualizar `docs/PERMISSOES.md` e `docs/modulos/usuarios.md`.

## Resolução

Robson decidiu: **pode, como hoje**. Comportamento travado por teste (`seguranca-fase-2.test.ts`) e registrado em `docs/PERMISSOES.md`.
