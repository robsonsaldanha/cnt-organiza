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

1. `ssh cnt-vps`, no diretório do projeto (ver `docs/DEPLOY.md`).
2. `git fetch && git switch main && git pull --ff-only`.
3. `npm ci && npm run build`.
4. Reiniciar a API (`sudo systemctl restart cnt-organiza-api` ou equivalente documentado).
5. Web: publicar o build estático no diretório servido pelo nginx.
6. OTA (quando existir): publicar o update.

## Verificar

1. `curl -fsS https://<dominio>/api/saude` → 200.
2. Página web abre e o login responde.
3. `journalctl -u cnt-organiza-api -n 50` sem erros.
4. Registre em `docs/DEPLOY.md` (histórico) e em `docs/sessoes/`.

Falhou → reverta para o commit anterior (`git switch --detach <anterior>`, build, restart), verifique, e registre pendência alta.
