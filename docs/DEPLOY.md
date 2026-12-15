# Deploy

API no ar na VPS desde a Fase 2, só por dentro do servidor (`127.0.0.1:4100`). Domínio público, HTTPS, nginx, web e OTA chegam na Fase 7.

## VPS

- Acesso: `ssh cnt-vps` (host e porta na config SSH local; nunca no repo).
- Projeto: `/var/www/cnt-organiza` (clone deste repo, usuário `robson`).
- Segredos: `apps/api/.env` na VPS, permissão `600`, nunca no repo. Modelo em [`apps/api/.env.example`](../apps/api/.env.example). As chaves (`CHAVE_MESTRA`, `CHAVE_HMAC`, `JWT_SEGREDO`, `BACKUP_PASS`) foram geradas na própria VPS com `openssl rand -base64 32` e **nunca saíram dela**.
- **Perder `CHAVE_MESTRA` = perder todos os dados cifrados.** Guarde uma cópia offline (cofre de senhas do Robson). Ver [SEGURANCA.md](SEGURANCA.md).
- Banco: `cnt_organiza` (produção) e `cnt_organiza_teste` (testes), cada um com usuário próprio `@'localhost'`. Ver [BANCO.md](BANCO.md). Nenhuma configuração do MySQL foi ou será alterada.

## Componentes

| Componente | Como roda | Estado |
|---|---|---|
| API | pm2 `cnt-organiza-api`, modo `fork`, `127.0.0.1:4100` ([`ecosystem.config.cjs`](../apps/api/ecosystem.config.cjs)) | no ar |
| Backup | cron 03:30, [`scripts/backup-banco.sh`](../scripts/backup-banco.sh), cifrado, 30 dias em `~/backups/organiza/` | no ar |
| nginx | proxy de `/api` para `127.0.0.1:4100`, com `proxy_set_header X-Forwarded-For $remote_addr` | Fase 7 |
| Web | build estático do Expo servido pelo nginx | Fase 7 |
| OTA | servidor de updates para `expo-updates` | Fase 7 |
| APK | EAS Build; link na área logada do site; keystore fora do repo | Fase 7 |

**pm2 em modo `fork`, nunca `cluster`:** o modo cluster não carrega o `--env-file` com ESM (a API caiu em loop no primeiro deploy) e multiplicaria o limite de tentativas, que fica em memória.

A API confia em `X-Forwarded-For` só quando a conexão vem de `127.0.0.1` (o nginx). Ao configurar o nginx, use `$remote_addr`, nunca `$proxy_add_x_forwarded_for`.

## Procedimento

Use a skill `organiza-deploy`. Resumo:

```bash
ssh cnt-vps
cd /var/www/cnt-organiza
git pull --ff-only
npm ci && npm run build -w apps/api
bash scripts/backup-banco.sh          # se houver migração nova
npm run db:migrate -w apps/api
pm2 restart cnt-organiza-api
curl -fsS http://127.0.0.1:4100/api/saude   # {"ok":true}
```

## Backup e restauração

- Arquivo: `~/backups/organiza/AAAAMMDD-HHMM-cnt_organiza.sql.gz.enc` (gzip + AES-256 com `BACKUP_PASS`).
- Log do cron: `~/backups/organiza/backup.log`.
- Restaurar (operação destrutiva, só com o Robson ciente): `openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASS -in ARQ | gunzip | mysql ...`. Teste de restauração feito em 2026-12-15 num banco temporário, apagado em seguida.

## Primeiro acesso do dev

O dev ativa a conta com um código de uso único (24h), gerado na VPS:

```bash
cd /var/www/cnt-organiza && npm run dev:gerar-ativacao -w apps/api
```

O código vai para o Robson **só pelo chat**, nunca em arquivo. Ver [modulos/painel-dev.md](modulos/painel-dev.md).

## Histórico

| Data | Versão | Observação |
|---|---|---|
| 2026-12-15 | Fase 2 | Primeiro deploy: banco, API no pm2 (`127.0.0.1:4100`), backup diário cifrado com restauração testada. |
