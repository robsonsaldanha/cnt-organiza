#!/usr/bin/env bash
# Publica na VPS o APK gerado por uma execução do workflow "APK Android".
# Uso: bash scripts/publicar-apk.sh <id-da-execucao> [--obrigatoria]
# O APK fica fora do site estático (/var/www/cnt-organiza-web/apk): só a API entrega, com login.
# --obrigatoria: quem tem build anterior é obrigado a instalar este (o app bloqueia até instalar).
# Sem a opção, o app só oferece o APK novo, e uma exigência anterior continua valendo.
set -euo pipefail

RUN_ID="${1:?informe o id da execução (gh run list -w android.yml)}"
OBRIGATORIA="${2:-}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

gh run download "$RUN_ID" -n cnt-organiza-apk -D "$TMP"
test -s "$TMP/cnt-organiza.apk" || { echo "APK não encontrado no artefato"; exit 1; }

NUMERO="$(gh run view "$RUN_ID" --json number -q .number)"
VERSAO="$(node -p "require('./apps/mobile/app.json').expo.version") (build $NUMERO)"
AGORA="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
# Mínimo exigido: este build (se obrigatório) ou o mínimo que já estava publicado.
MINIMO_ANTERIOR="$(ssh cnt-vps 'cat /var/www/cnt-organiza-web/apk/versao.json 2>/dev/null' | node -e 'let t="";process.stdin.on("data",d=>t+=d).on("end",()=>{try{console.log(JSON.parse(t).minimoBuild??"null")}catch{console.log("null")}})')"
if [ "$OBRIGATORIA" = "--obrigatoria" ]; then MINIMO="$NUMERO"; else MINIMO="$MINIMO_ANTERIOR"; fi
printf '{"versao":"%s","publicadoEm":"%s","build":%s,"minimoBuild":%s}\n' "$VERSAO" "$AGORA" "$NUMERO" "$MINIMO" > "$TMP/versao.json"

ssh cnt-vps 'mkdir -p /var/www/cnt-organiza-web/apk'
scp -q "$TMP/cnt-organiza.apk" "$TMP/versao.json" cnt-vps:/var/www/cnt-organiza-web/apk/
ssh cnt-vps 'chmod 644 /var/www/cnt-organiza-web/apk/* && ls -la /var/www/cnt-organiza-web/apk'
echo "APK $VERSAO publicado."
