# Banco de dados

MySQL 8 na VPS, compartilhado com outros sistemas — **nunca alterar configuração do MySQL**. Bancos e usuários exclusivos do projeto:

| Banco | Usuário | Uso |
|---|---|---|
| `cnt_organiza` | `cnt_organiza@'localhost'` | produção |
| `cnt_organiza_teste` | `cnt_organiza_teste@'localhost'` | testes de integração (pode ser esvaziado a qualquer momento) |

Ferramenta de migração: **Drizzle Kit** (`apps/api/drizzle/`). Schema em `apps/api/src/db/schema.ts`.

## Convenções

- Nomes de tabelas e colunas em português, `snake_case` (`familia`, `lancamento`, `conta_a_pagar`).
- Chaves primárias: `id` UUID v7 em `CHAR(36)`.
- Todas as tabelas de domínio: `criado_em`, `criado_por`, `atualizado_em`, `atualizado_por`, `excluido_em`, `excluido_por`.
- **Exclusão lógica:** nenhuma rota apaga linha; consultas padrão filtram `excluido_em IS NULL`.
- **Colunas cifradas** terminam em `_cifrado` (`VARBINARY(2048)`, ou `MEDIUMBLOB` na auditoria), contendo `versao(1) | iv(12) | tag(16) | dado`.
- Colunas de busca sobre dado cifrado terminam em `_hash` (HMAC).
- Toda escrita grava linha em `auditoria`.

## Tabelas

| Tabela | Para quê |
|---|---|
| `usuario` | Conta de login: e-mail (hash + cifrado), nome cifrado, senha argon2id, flags de senha temporária, bloqueio, `e_dev` |
| `familia` | Nome cifrado e chave da família embrulhada pela chave-mestra |
| `membro` | Usuário numa família com papel (`admin_familia`, `adulto`, `dependente`) |
| `visibilidade` | Pares "A vê B" (ids de `membro`) |
| `aviso` | Avisos ao usuário (ex.: mudança de visibilidade), texto cifrado |
| `sessao` | Refresh tokens (hash SHA-256), rotação e revogação |
| `ativacao_dev` | Códigos de ativação da conta dev (hash, validade, uso único) |
| `auditoria` | Quem fez o quê, quando; antes/depois cifrados |

## Testes de integração

Usam MySQL real, nunca mocks.

- **Local:** rode `bash scripts/tunel-banco.sh` (porta 3307 → MySQL da VPS) e tenha `apps/api/.env.teste` com `DATABASE_URL_TESTE=mysql://cnt_organiza_teste:<senha>@127.0.0.1:3307/cnt_organiza_teste` (senha em `_privado/contas.txt`).
- **CI:** container `mysql:8.0` temporário.
- O apoio de teste recusa qualquer banco cujo nome não termine em `_teste`.

## Migrações

```bash
npm run db:generate -w apps/api -- --name <nome>   # gera SQL a partir do schema
npm run db:migrate -w apps/api                       # aplica (usa DATABASE_URL do .env)
```

Use a skill `organiza-banco`: backup antes, migração versionada, aplicar, registrar aqui.

## Histórico

| Data | Migração | Descrição |
|---|---|---|
| 2026-12-15 | `0000_inicial` | Tabelas da Fase 2: usuario, familia, membro, visibilidade, aviso, sessao, ativacao_dev, auditoria |
