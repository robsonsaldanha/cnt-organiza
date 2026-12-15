# Banco de dados

MySQL na VPS, banco e usuário exclusivos do projeto. Ferramenta de migração: definida na Fase 2 (Drizzle Kit previsto).

## Convenções

- Nomes de tabelas e colunas em português, `snake_case` (`familia`, `lancamento`, `conta_a_pagar`).
- Chaves primárias: `id` (UUID v7 em `BINARY(16)` ou `CHAR(36)` — decidir na Fase 2).
- Todas as tabelas de domínio: `criado_em`, `criado_por`, `atualizado_em`, `atualizado_por`, `excluido_em`, `excluido_por`.
- **Exclusão lógica:** nenhuma rota apaga linha; consultas padrão filtram `excluido_em IS NULL`.
- **Colunas cifradas** terminam em `_cifrado` (`VARBINARY`), contendo `versao_chave | iv | tag | dado`.
- Colunas de busca sobre dado cifrado terminam em `_hash` (HMAC).
- Toda escrita grava linha em `auditoria`.

## Migrações

Use a skill `organiza-banco`: backup antes, migração versionada, aplicar, registrar aqui.

## Histórico

| Data | Migração | Descrição |
|---|---|---|
| — | — | Nenhuma ainda (Fase 2) |
