#!/usr/bin/env bash
# Restaura um backup (.dump feito por scripts/backup-banco.sh) num Postgres.
# Uso:  CONFIRMO_APAGAR=sim DATABASE_URL='<endereço do banco de destino>' scripts/restaurar-banco.sh backups/engajadev-AAAAMMDD-HHMMSS.dump
# ATENÇÃO: apaga as tabelas do banco de destino e põe no lugar o que está no backup. Teste primeiro num banco novo e vazio.
# Tudo roda numa transação só: se algo falhar, o banco de destino fica como estava.
set -euo pipefail

arquivo="${1:-}"
if [ -z "$arquivo" ] || [ ! -f "$arquivo" ]; then
  echo "Diga qual backup restaurar: scripts/restaurar-banco.sh backups/engajadev-AAAAMMDD-HHMMSS.dump" >&2
  exit 1
fi
if [ -z "${DATABASE_URL:-}" ]; then
  echo "Falta o DATABASE_URL do banco de DESTINO (o endereço externo, no painel da Render)." >&2
  exit 1
fi
if [ "${CONFIRMO_APAGAR:-}" != "sim" ]; then
  echo "Isto apaga as tabelas do banco de destino. Para seguir, rode de novo com CONFIRMO_APAGAR=sim." >&2
  exit 1
fi
command -v pg_restore >/dev/null 2>&1 || { echo "Não achei o pg_restore. Instale o cliente do Postgres (postgresql-client)." >&2; exit 1; }

pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --exit-on-error --dbname "$DATABASE_URL" "$arquivo"
echo "Backup restaurado. Reinicie a API na Render (Manual Deploy > Restart) e confira /api/saude."
