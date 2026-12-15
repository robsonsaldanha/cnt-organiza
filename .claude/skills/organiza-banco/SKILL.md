---
name: organiza-banco
description: Use quando o esquema do banco do CNT Organiza precisar mudar — "cria a tabela", "adiciona campo", "roda a migração", "aplica no banco". Cria migração versionada, faz backup na VPS, aplica e documenta.
---

# organiza-banco

Ferramenta de migração: **Drizzle Kit** (definida na Fase 2; se mudou, siga `docs/BANCO.md`).

## Criar a migração (local, na branch da tarefa)

1. Altere o schema em `apps/api/src/db/schema/` seguindo as convenções de `docs/BANCO.md` (auditoria, `excluido_em/excluido_por`, colunas `_cifrado`/`_hash`).
2. `npm run db:generate -w apps/api` → nova migração em `apps/api/drizzle/`.
3. Leia o SQL gerado. **Nunca** `DROP`/`DELETE` de dados de domínio (exclusão é lógica). Renomear coluna com dado = migração em duas etapas.
4. Teste contra MySQL local/de teste: `npm run db:migrate -w apps/api` + `npm test`.
5. Atualize `docs/BANCO.md` (histórico de migrações).

## Aplicar na VPS (só após merge na main)

1. `ssh cnt-vps`.
2. **Backup antes, sempre:** `mysqldump --single-transaction <banco> | gzip | openssl enc -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASS > ~/backups/organiza/AAAAMMDD-HHMM-pre-<migracao>.sql.gz.enc`. Confirme que o arquivo existe e tem tamanho > 0.
3. Aplicar: no diretório do projeto, `npm run db:migrate -w apps/api` (usa `.env` da VPS).
4. Verificar: `GET /api/saude` → 200 e a tabela nova existe.
5. Falhou → **pare**, não tente de novo às cegas; restaure do backup só com o Robson ciente (operação destrutiva).

## Nunca

- Alterar configuração global do MySQL ou bancos de outros sistemas.
- Colocar credenciais no repo.
