#!/usr/bin/env bash
# Publica na VPS o APK gerado por uma execução do workflow "APK Android".
# Uso: bash scripts/publicar-apk.sh <id-da-execucao>
# O APK fica fora do site estático (/var/www/cnt-organiza-web/apk): só a API entrega, com login.
set -euo pipefail

RUN_ID="${1:?informe o id da execução (gh run list -w android.yml)}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

gh run download "$RUN_ID" -n cnt-organiza-apk -D "$TMP"
test -s "$TMP/cnt-organiza.apk" || { echo "APK não encontrado no artefato"; exit 1; }

NUMERO="$(gh run view "$RUN_ID" --json number -q .number)"
VERSAO="$(node -p "require('./apps/mobile/app.json').expo.version") (build $NUMERO)"
AGORA="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
printf '{"versao":"%s","publicadoEm":"%s"}\n' "$VERSAO" "$AGORA" > "$TMP/versao.json"

ssh cnt-vps 'mkdir -p /var/www/cnt-organiza-web/apk'
scp -q "$TMP/cnt-organiza.apk" "$TMP/versao.json" cnt-vps:/var/www/cnt-organiza-web/apk/
ssh cnt-vps 'chmod 644 /var/www/cnt-organiza-web/apk/* && ls -la /var/www/cnt-organiza-web/apk'
echo "APK $VERSAO publicado."
