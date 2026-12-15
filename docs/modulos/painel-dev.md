# Módulo Painel dev

Origem: [design §11](../superpowers/specs/2026-12-15-cnt-organiza-design.md). Estado: **planejado (Fase 6)**. Só na **web**, só para o papel `dev`.

## Funções

- Lista de famílias e usuários; abrir qualquer registro e **editar**.
- **Auditoria global** com filtros (família, usuário, tipo de ação, período, entidade) e diff antes/depois.
- **Lixeira global:** ver e **reativar** itens excluídos.
- Suporte: resetar senha de qualquer usuário, criar família e admin.

## Regras

- Todo acesso do dev a dados de uma família é registrado na auditoria.
- O dev é a única conta que reativa excluídos.
