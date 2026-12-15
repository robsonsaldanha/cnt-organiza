---
name: organiza-deploy
description: Use quando for publicar o CNT Organiza na VPS — "sobe", "faz o deploy", "publica", "atualiza o servidor", ou após entregar algo que o Robson precisa usar. Publica API e web, aplica migrações e verifica.
---

# organiza-deploy

Detalhes do servidor em `docs/DEPLOY.md` (fonte da verdade; atualize se algo mudar).

## Antes

1. `main` atualizada e **CI verde**: `gh run list --branch main --limit 1`.
2. Há migração nova desde o último deploy? → siga a parte "Aplicar na VPS" de `organiza-banco` primeiro (backup!).

## Deploy

1. `ssh cnt-vps` e `cd /var/www/cnt-organiza`.
2. `git fetch && git switch main && git pull --ff-only`.
3. `npm ci && npm run build -w apps/api`.
4. Migração nova? `bash scripts/backup-banco.sh` (backup cifrado) e depois `npm run db:migrate -w apps/api`.
5. `pm2 restart cnt-organiza-api` (modo `fork`; nunca `cluster`, ver `docs/DEPLOY.md`).
6. **Web** (do seu computador, na `main`): `bash scripts/publicar-web.sh`. Volta rápida: a versão anterior fica em `/var/www/cnt-organiza-web/anterior`.
7. **APK** (se mudou `apps/mobile`, `packages/ui` ou `packages/shared`): espere o workflow "APK Android" da `main` terminar (`gh run list -w android.yml -b main -L 1`) e rode `bash scripts/publicar-apk.sh <id-da-execucao>`.
8. nginx: só o arquivo `organiza.cntoficial.com.br`; sempre `sudo nginx -t` antes de `sudo systemctl reload nginx`. Nunca mexa em outros sites.

## Verificar

1. `curl -fsS http://127.0.0.1:4100/api/saude` → `{"ok":true}` e `curl -fsS https://organiza.cntoficial.com.br/api/saude`.
2. `pm2 describe cnt-organiza-api` → `online`, sem `unstable restarts`.
3. `pm2 logs cnt-organiza-api --lines 50 --nostream` sem erros.
4. Registre em `docs/DEPLOY.md` (histórico) e em `docs/sessoes/`.

Falhou → reverta para o commit anterior (`git switch --detach <anterior>`, build, `pm2 restart`), verifique, e registre pendência alta.
