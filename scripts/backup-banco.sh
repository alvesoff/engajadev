#!/usr/bin/env bash
# Backup do Postgres do EngajaDev: gera um arquivo .dump (formato do pg_dump, comprimido) e confere se ele abre.
# Uso:  DATABASE_URL='<endereço externo do banco, do painel da Render>' scripts/backup-banco.sh [pasta]
# A pasta padrão é ./backups (fora do git). Precisa do pg_dump e do pg_restore (pacote postgresql-client, versão igual ou mais nova que a do banco).
# O endereço do banco é um segredo: nunca é mostrado nem gravado por este script, e a senha vai por variável de ambiente (PGPASSWORD), nunca na linha de comando.
set -euo pipefail
umask 077 # o backup tem dados das contas: só o dono lê, desde o primeiro byte
source "$(dirname "${BASH_SOURCE[0]}")/lib-banco.sh"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Falta o DATABASE_URL (o endereço EXTERNO do banco, no painel da Render > engajadev-banco > Connections)." >&2
  exit 1
fi
for cmd in pg_dump pg_restore; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "Não achei o $cmd. Instale o cliente do Postgres (postgresql-client)." >&2; exit 1; }
done

pg_ambiente_do_url "$DATABASE_URL"
unset DATABASE_URL

pasta="${1:-backups}"
mkdir -p "$pasta"
arquivo="$pasta/engajadev-$(date -u +%Y%m%d-%H%M%S).dump"
parcial="$arquivo.parcial"
trap 'rm -f "$parcial"' EXIT

# --no-owner/--no-privileges: o arquivo restaura em qualquer banco, sem depender do usuário da Render.
pg_dump --format=custom --no-owner --no-privileges --file "$parcial"
# Backup que não abre não serve: confere a lista de tabelas antes de dar o arquivo como pronto.
pg_restore --list "$parcial" >/dev/null
mv "$parcial" "$arquivo"
chmod 600 "$arquivo" 2>/dev/null || true

echo "Backup pronto: $arquivo ($(wc -c <"$arquivo" | tr -d ' ') bytes). Guarde uma cópia fora deste computador."
echo "Este script não atualiza a lista de contas excluídas (excluidas.json), que a restauração precisa. Rode também, na pasta backend: node scripts/backup.js"
