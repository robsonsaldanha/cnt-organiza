#!/usr/bin/env bash
# Gera o build web do app (Expo) e publica em /var/www/cnt-organiza-web/site na VPS (ssh cnt-vps).
# Uso: bash scripts/publicar-web.sh   (rode na main atualizada)
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ/apps/mobile"
rm -rf dist
npx expo export --platform web --output-dir dist >/dev/null
# Ajustes do HTML: idioma, cor da barra, ícone de atalho.
sed -i \
  -e 's/<html lang="en">/<html lang="pt-BR">/' \
  -e 's#<title>#<meta name="theme-color" content="\#f6f7f9" media="(prefers-color-scheme: light)"/><meta name="theme-color" content="\#0f1216" media="(prefers-color-scheme: dark)"/><meta name="apple-mobile-web-app-capable" content="yes"/><title>#' \
  dist/index.html
grep -q 'lang="pt-BR"' dist/index.html || { echo "index.html inesperado" >&2; exit 1; }
DESTINO=/var/www/cnt-organiza-web
tar -C dist -czf - . | ssh cnt-vps "set -e; rm -rf $DESTINO/novo && mkdir -p $DESTINO/novo && tar -C $DESTINO/novo -xzf - && rm -rf $DESTINO/anterior && { [ -d $DESTINO/site ] && mv $DESTINO/site $DESTINO/anterior || true; } && mv $DESTINO/novo $DESTINO/site"
echo "Web publicada. Anterior guardada em $DESTINO/anterior."
