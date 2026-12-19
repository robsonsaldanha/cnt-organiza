# Tarefas: vários responsáveis e Mercado — plano

**Spec:** [2026-12-19-tarefas-mercado-design.md](../specs/2026-12-19-tarefas-mercado-design.md)

**Branch:** `feat/tarefas-mercado`. Execução inline (Claude), TDD nas regras e rotas.

## Tarefas

1. **Banco:** `tarefa.responsaveis` (JSON, migra `responsavel_id`), `tarefa.tipo` (`comum`/`mercado`), colunas novas em `tarefa_item`, tabelas `mercado_*`. Migração `0009_tarefas_mercado`.
2. **API responsáveis:** criar/editar com `responsaveis` (aceita `responsavelId` legado), visibilidade/edição por qualquer responsável, filtro `responsavelId` = contém, relatório. Testes: dois responsáveis veem; terceiro sem permissão não vê; concluir por um conclui para todos.
3. **API mercado:** itens com produto/quantidade/unidade/quem pega; item digitado sem produto vira produto do cadastro; `POST /:id/concluir { levarPendentes }`. Testes: quantidade e quem pega, produto criado sozinho, pendentes levados ao próximo mercado.
4. **API cadastro:** `/mercado/categorias`, `/mercado/produtos`, `/mercado/listas` (CRUD, cifrado, auditado, lógico; categorias padrão). Testes: outra família não vê (404), padrão criado uma vez, lista com itens.
5. **Shared:** captura rápida com vários `@nome` (`responsaveis: string[]`). Testes.
6. **App:** tipos e chamadas; responsáveis múltiplos na folha, linha e "minhas"; tela Mercado (lista de mercados, novo, compra, escolher do cadastro, cadastro, listas salvas).
7. **Docs:** `modulos/tarefas.md`, `BANCO.md`, sessão; verificação local no navegador; entrega e deploy.
