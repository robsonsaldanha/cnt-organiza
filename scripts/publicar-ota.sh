#!/usr/bin/env bash
# Publica uma atualização de código do app Android (sem APK novo), via expo-updates.
# Uso: bash scripts/publicar-ota.sh [--obrigatoria] [--mensagem "texto curto"]
#
# - Rode na main atualizada, depois do merge.
# - Só vale para quem tem o APK da mesma versão (app.json "version"). Mudou parte nativa?
#   Suba a versão no app.json e publique um APK novo (scripts/publicar-apk.sh).
# - Opcional: o app pergunta ao abrir. --obrigatoria: o app atualiza sozinho, sem perguntar.
# - A chave que assina fica só na VPS (OTA_CHAVE_PRIVADA no .env da API); aqui não precisa dela.
set -euo pipefail

OBRIGATORIA=false
MENSAGEM=""
while [ $# -gt 0 ]; do
  case "$1" in
    --obrigatoria) OBRIGATORIA=true ;;
    --mensagem) MENSAGEM="${2:?texto da mensagem}"; shift ;;
    *) echo "opção desconhecida: $1"; exit 1 ;;
  esac
  shift
done

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"
RUNTIME="$(node -p "require('./apps/mobile/app.json').expo.version")"
ID="$(node -p "require('crypto').randomUUID()")"
AGORA="$(date -u +%Y-%m-%dT%H:%M:%S.000Z)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Gerando atualização $ID (versão $RUNTIME)..."
(cd "$RAIZ/apps/mobile" && npx expo export --platform android --output-dir "$TMP/$ID" > "$TMP/export.log" 2>&1) \
  || { tail -20 "$TMP/export.log"; exit 1; }

node -e '
const [arq, id, criadoEm, obrig, msg] = process.argv.slice(1);
require("fs").writeFileSync(arq, JSON.stringify({ id, criadoEm, obrigatoria: obrig === "true", mensagem: msg || null }));
' "$TMP/$ID/info.json" "$ID" "$AGORA" "$OBRIGATORIA" "$MENSAGEM"

DESTINO="/var/www/cnt-organiza-web/ota/$RUNTIME"
ssh cnt-vps "mkdir -p $DESTINO/.envio"
# Envia para uma pasta temporária e move no fim: o servidor nunca vê publicação pela metade.
(cd "$TMP" && tar czf - "$ID") | ssh cnt-vps "tar xzf - -C $DESTINO/.envio && mv $DESTINO/.envio/$ID $DESTINO/$ID && chmod -R a+rX $DESTINO/$ID"
echo "Atualização publicada: $ID (versão $RUNTIME, obrigatória: $OBRIGATORIA)."
