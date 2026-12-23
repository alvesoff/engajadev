#!/usr/bin/env bash
# Restaura um backup (.dump feito por scripts/backup-banco.sh) num Postgres.
# Uso:  CONFIRMO_APAGAR=sim DATABASE_URL='<endereço do banco de destino>' scripts/restaurar-banco.sh backups/engajadev-AAAAMMDD-HHMMSS.dump
# ATENÇÃO: substitui no banco de destino as tabelas que estão no backup (as que o backup não tem ficam como estão). Teste primeiro num banco novo e vazio.
# Tudo roda numa transação só: se algo falhar, o banco de destino fica como estava.
# A senha do banco vai por variável de ambiente (PGPASSWORD), nunca na linha de comando.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib-banco.sh"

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
  echo "Isto substitui as tabelas do banco de destino. Para seguir, rode de novo com CONFIRMO_APAGAR=sim." >&2
  exit 1
fi
command -v pg_restore >/dev/null 2>&1 || { echo "Não achei o pg_restore. Instale o cliente do Postgres (postgresql-client)." >&2; exit 1; }

pg_ambiente_do_url "$DATABASE_URL"
unset DATABASE_URL
if [ -z "${PGDATABASE:-}" ]; then
  echo "O DATABASE_URL não diz o nome do banco de destino (a parte depois da última barra)." >&2
  exit 1
fi
# O --dbname leva só o nome do banco: sem ele o pg_restore não conecta. O resto do endereço vai pelas variáveis PG*.
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --exit-on-error --dbname "$PGDATABASE" "$arquivo"
echo "Backup restaurado. Quem excluiu a conta depois desta cópia voltou com ela: antes de religar a API, rode na pasta backend: node scripts/repetir-exclusoes.js"
echo "Depois reinicie a API na Render (Manual Deploy > Restart) e confira /api/saude."
