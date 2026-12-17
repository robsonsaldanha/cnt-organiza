# Módulo Painel dev

Origem: [design §11](../superpowers/specs/2026-12-15-cnt-organiza-design.md). Estado: **no ar (Fase 6)**. Tela em Ajustes › Painel de suporte, só para a conta `dev`.

## Funções

- Lista de famílias e usuários; abrir qualquer registro e **editar**.
- **Auditoria global** com filtros (família, usuário, tipo de ação, período, entidade) e diff antes/depois.
- **Lixeira global:** ver e **reativar** itens excluídos (inclui listas e tarefas do módulo Tarefas).
- Suporte: resetar senha de qualquer usuário (menos outra conta de suporte), criar família e admin.

## Tela

Três abas: **Famílias** (criar família + admin com senha temporária, ver membros, resetar senha), **Auditoria** (filtro por família e ação, paginação, antes/depois decifrados) e **Lixeira** (reativar).

## API

| Rota | Faz |
|---|---|
| `POST /api/dev/ativar` | Primeiro acesso (ou recuperação): código de uso único + senha nova. Revoga sessões antigas do dev. Recusa se `DEV_EMAIL` já for de uma conta comum. |
| `POST /api/dev/familias` | Cria família (com chave própria) e o admin, numa transação; devolve a senha temporária do admin |
| `GET /api/dev/auditoria` | Auditoria decifrada, 50 por página, filtros por família, usuário, ação, entidade e período. A própria consulta é auditada. |
| `POST /api/dev/reativar` | Reativa um item excluído logicamente |

Código de ativação: `npm run dev:gerar-ativacao -w apps/api` na VPS (ver [DEPLOY.md](../DEPLOY.md)). Vale 24h, uso único, diferencia maiúsculas.

## Regras

- Todo acesso do dev a dados de uma família é registrado na auditoria.
- O dev é a única conta que reativa excluídos.
