#!/usr/bin/env bash
# Backup diário cifrado do banco de produção do CNT Organiza (roda na VPS, via crontab).
# Lê credenciais e BACKUP_PASS de apps/api/.env. Nada de segredo neste arquivo.
# Restaurar: openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASS -in ARQ | gunzip | mysql ...
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
ENV_ARQ="$RAIZ/apps/api/.env"
DESTINO="${BACKUP_DIR:-$HOME/backups/organiza}"
DIAS="${BACKUP_DIAS:-30}"

valor() { grep -E "^$1=" "$ENV_ARQ" | head -1 | cut -d= -f2-; }
URL="$(valor DATABASE_URL)"
export BACKUP_PASS="$(valor BACKUP_PASS)"
[ -n "$URL" ] && [ -n "$BACKUP_PASS" ] || { echo "DATABASE_URL ou BACKUP_PASS ausente em $ENV_ARQ" >&2; exit 1; }

# mysql://usuario:senha@host:porta/banco
SEM_ESQUEMA="${URL#mysql://}"
CRED="${SEM_ESQUEMA%%@*}"; RESTO="${SEM_ESQUEMA#*@}"
USUARIO="${CRED%%:*}"; SENHA="${CRED#*:}"
HOSTPORTA="${RESTO%%/*}"; BANCO="${RESTO#*/}"
HOST="${HOSTPORTA%%:*}"; PORTA="${HOSTPORTA#*:}"

mkdir -p "$DESTINO" && chmod 700 "$DESTINO"
CNF="$(mktemp)"; trap 'rm -f "$CNF"' EXIT
chmod 600 "$CNF"
printf '[client]\nuser=%s\npassword=%s\nhost=%s\nport=%s\n' "$USUARIO" "$SENHA" "$HOST" "$PORTA" > "$CNF"

ARQ="$DESTINO/$(date +%Y%m%d-%H%M)-${BANCO}.sql.gz.enc"
mysqldump --defaults-extra-file="$CNF" --single-transaction --no-tablespaces --routines "$BANCO" \
  | gzip | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASS -out "$ARQ"
chmod 600 "$ARQ"
[ -s "$ARQ" ] || { echo "backup vazio: $ARQ" >&2; exit 1; }
find "$DESTINO" -name "*.sql.gz.enc" -mtime +"$DIAS" -delete
echo "$ARQ"
