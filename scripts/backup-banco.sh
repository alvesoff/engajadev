#!/usr/bin/env bash
# Backup do Postgres do EngajaDev: gera um arquivo .dump (formato do pg_dump, comprimido) e confere se ele abre.
# Uso:  DATABASE_URL='<endereço externo do banco, do painel da Render>' scripts/backup-banco.sh [--sem-previas] [pasta]
# --sem-previas, para a cópia do dia a dia: vão as tabelas da prévia do link, mas vazias. Sem a opção, vai tudo.
# A pasta padrão é ./backups (fora do git). Precisa do pg_dump, do pg_restore e do psql (pacote postgresql-client, versão igual ou mais nova que a do banco).
# Na mesma pasta atualiza o excluidas.json, a lista das contas excluídas que a restauração precisa: o mesmo arquivo do backend/scripts/backup.js.
# O endereço do banco é um segredo: nunca é mostrado nem gravado por este script, e a senha vai por variável de ambiente (PGPASSWORD), nunca na linha de comando.
set -euo pipefail
umask 077 # o backup tem dados das contas: só o dono lê, desde o primeiro byte
source "$(dirname "${BASH_SOURCE[0]}")/lib-banco.sh"

sem_dados=()
if [ "${1:-}" = "--sem-previas" ]; then
  # As mesmas do backend/scripts/backup.js: só o que a rede do link informa, e a API busca de novo.
  sem_dados=(--exclude-table-data=public.previas --exclude-table-data=public.previa_imagens)
  shift
fi
case "${1:-}" in -*) echo "Não conheço a opção $1. Uso: scripts/backup-banco.sh [--sem-previas] [pasta]" >&2; exit 2 ;; esac

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Falta o DATABASE_URL (o endereço EXTERNO do banco, no painel da Render > engajadev-banco > Connections)." >&2
  exit 1
fi
for cmd in pg_dump pg_restore psql; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "Não achei o $cmd. Instale o cliente do Postgres (postgresql-client)." >&2; exit 1; }
done

pg_ambiente_do_url "$DATABASE_URL"
unset DATABASE_URL

pasta="${1:-backups}"
mkdir -p "$pasta"
arquivo="$pasta/engajadev-$(date -u +%Y%m%d-%H%M%S).dump"
parcial="$arquivo.parcial"
lista="$pasta/excluidas.json"
trap 'rm -f "$parcial" "$lista.parcial"' EXIT

# --no-owner/--no-privileges: o arquivo restaura em qualquer banco, sem depender do usuário da Render.
# Backup que não abre não serve: confere a lista de tabelas antes de dar o arquivo como pronto.
gerar_copia() {
  pg_dump --format=custom --no-owner --no-privileges ${sem_dados[@]+"${sem_dados[@]}"} --file "$parcial" || return 1
  pg_restore --list "$parcial" >/dev/null || return 1
  mv "$parcial" "$arquivo" || return 1
  chmod 600 "$arquivo" 2>/dev/null || true
  echo "Backup pronto: $arquivo ($(wc -c <"$arquivo" | tr -d ' ') bytes). Guarde uma cópia fora deste computador."
}

# Junta à lista da pasta as contas que o banco marca como excluídas, sem perder as que já estavam nela: só o número e as datas, nada pessoal.
# Quem lê, confere e junta é o próprio Postgres, num SELECT: assim não precisa do Node nem do jq. As regras são as do backend/scripts/lista-de-excluidas.js.
guardar_excluidas() {
  local antes='[]' linhas
  if [ -e "$lista" ]; then
    antes="$(LC_ALL=C tr '\t\r\n' '   ' <"$lista" | LC_ALL=C sed $'s/^\xEF\xBB\xBF//')" || return 1
    # A lista vai dentro do SQL: só passa o que uma lista de números pode ter.
    if [ -z "${antes// /}" ] || printf '%s' "$antes" | LC_ALL=C grep -q '[^][{}":,.0-9A-Za-z_ +-]'; then
      echo "O arquivo está estragado ou não é a lista." >&2
      return 1
    fi
  fi
  linhas="$(psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --file - <<SQL
WITH guardadas AS (
  SELECT n, v, coalesce(CASE
      WHEN jsonb_typeof(v->'id') = 'number' AND jsonb_typeof(v->'criado_em') = 'number' AND jsonb_typeof(v->'excluido_em') = 'number'
       AND v->>'id' ~ '^[0-9]{1,10}\$' AND v->>'criado_em' ~ '^[0-9]{1,16}\$' AND v->>'excluido_em' ~ '^[0-9]{1,16}\$'
      THEN (v->>'id')::bigint BETWEEN 1 AND 2147483647 AND (v->>'criado_em')::bigint > 0
       AND (v->>'excluido_em')::bigint BETWEEN (v->>'criado_em')::bigint AND extract(epoch FROM now()) * 1000 + 86400000
    END, false) AS boa
    FROM jsonb_array_elements(\$lista\$$antes\$lista\$::jsonb) WITH ORDINALITY AS e(v, n)
), contas AS (
  SELECT (v->>'id')::bigint AS id, (v->>'criado_em')::bigint AS criado_em, (v->>'excluido_em')::bigint AS excluido_em, n FROM guardadas WHERE boa
  UNION ALL -- to_jsonb: um banco de antes da migration 9 não tem a coluna excluido_em, e aí ninguém está marcado
  SELECT id, criado_em, (to_jsonb(u)->>'excluido_em')::bigint, 9223372036854775807 FROM usuarios u WHERE to_jsonb(u)->>'excluido_em' IS NOT NULL
), juntas AS (
  SELECT DISTINCT ON (id, criado_em) id, criado_em, excluido_em FROM contas ORDER BY id, criado_em, n DESC
), saida AS (
  SELECT 0 AS parte, min(n) AS ordem, 0 AS id, 'errada ' || min(n) AS linha FROM guardadas WHERE NOT boa HAVING count(*) > 0
  UNION ALL
  SELECT 1, excluido_em, id, format('{"id":%s,"criado_em":%s,"excluido_em":%s}', id, criado_em, excluido_em) FROM juntas
)
SELECT linha FROM saida ORDER BY parte, ordem, id;
SQL
)" || return 1
  linhas="${linhas//$'\r'/}"
  case "$linhas" in errada*)
    echo "A linha $(printf '%s\n' "$linhas" | sed -n '1s/errada //p') da lista está errada: precisa de id, criado_em e excluido_em, com as datas em milissegundos." >&2
    return 1 ;;
  esac
  # Grava ao lado e troca no fim: se faltar luz no meio, a lista antiga continua inteira.
  printf '%s\n' "$linhas" | awk 'BEGIN { printf "[\n" } NR > 1 { printf ",\n" } { printf "%s", $0 } END { printf "\n]\n" }' >"$lista.parcial" || return 1
  mv "$lista.parcial" "$lista" || return 1
  echo "Contas excluídas na lista: $(printf '%s\n' "$linhas" | grep -c '^{' || true) ($lista). Guarde a lista junto das cópias: ela não tem nome nem e-mail."
}

codigo=0
gerar_copia || { codigo=1; echo "O backup falhou e não foi guardado." >&2; }
# Depois da cópia, para quem excluiu a conta enquanto ela era feita entrar na lista. E mesmo que a cópia falhe: num banco estragado, a lista ainda pode sair.
guardar_excluidas || { codigo=1; echo "ATENÇÃO: a lista de contas excluídas (excluidas.json) não foi atualizada. Resolva o motivo acima e rode de novo: a restauração precisa dela." >&2; }
exit "$codigo"
