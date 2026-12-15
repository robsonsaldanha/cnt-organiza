---
name: organiza-banco
description: Use quando o esquema do banco do CNT Organiza precisar mudar — "cria a tabela", "adiciona campo", "roda a migração", "aplica no banco". Cria migração versionada, faz backup na VPS, aplica e documenta.
---

# organiza-banco

Ferramenta de migração: **Drizzle Kit** (definida na Fase 2; se mudou, siga `docs/BANCO.md`).

## Criar a migração (local, na branch da tarefa)

1. Altere o schema em `apps/api/src/db/schema.ts` seguindo as convenções de `docs/BANCO.md` (auditoria, `excluido_em/excluido_por`, colunas `_cifrado`/`_hash`).
2. `npm run db:generate -w apps/api` → nova migração em `apps/api/drizzle/`.
3. Leia o SQL gerado. **Nunca** `DROP`/`DELETE` de dados de domínio (exclusão é lógica). Renomear coluna com dado = migração em duas etapas.
4. Teste contra o banco de teste: `bash scripts/tunel-banco.sh` (túnel) e `npm test` (os testes aplicam as migrações sozinhos).
5. Atualize `docs/BANCO.md` (histórico de migrações).

## Aplicar na VPS (só após merge na main)

1. `ssh cnt-vps`.
2. **Backup antes, sempre:** `cd /var/www/cnt-organiza && bash scripts/backup-banco.sh` (imprime o arquivo cifrado criado em `~/backups/organiza/`). Confirme que existe e tem tamanho > 0.
3. Aplicar: `npm run build -w apps/api && npm run db:migrate -w apps/api` (roda o JS compilado com o `.env` da VPS).
4. Verificar: `curl -fsS http://127.0.0.1:4100/api/saude` → 200 e a tabela nova existe.
5. Falhou → **pare**, não tente de novo às cegas; restaure do backup só com o Robson ciente (operação destrutiva).

## Nunca

- Alterar configuração global do MySQL ou bancos de outros sistemas.
- Colocar credenciais no repo.
