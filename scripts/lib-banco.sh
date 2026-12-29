#!/usr/bin/env bash
# Funções dos scripts de backup e restauração (use com: source "$(dirname "${BASH_SOURCE[0]}")/lib-banco.sh").
# Separa o DATABASE_URL (postgres://usuario:senha@host:porta/banco?sslmode=...) nas variáveis PGHOST, PGPORT, PGUSER, PGPASSWORD,
# PGDATABASE e PGSSLMODE, que o pg_dump e o pg_restore leem sozinhos. Assim a senha nunca vai na linha de comando
# (ps, /proc/<pid>/cmdline e o Gerenciador de Tarefas mostram os argumentos, mas não o ambiente dos outros usuários).

_decodificar() { # %40 -> @ (o endereço do painel pode trazer a senha com %)
  local s="$1"
  printf '%b' "${s//%/\\x}"
}

# Uso: pg_ambiente_do_url "$DATABASE_URL"   (exporta as variáveis PG* e não escreve nada na tela)
pg_ambiente_do_url() {
  local url="$1" resto consulta autoridade info hostporta
  case "$url" in
    postgres://* | postgresql://*) resto="${url#*://}" ;;
    *) echo "O DATABASE_URL precisa começar com postgres:// ou postgresql://." >&2; return 1 ;;
  esac
  consulta=""
  case "$resto" in *\?*) consulta="${resto#*\?}"; resto="${resto%%\?*}" ;; esac
  autoridade="${resto%%/*}"
  local banco=""
  case "$resto" in */*) banco="${resto#*/}" ;; esac
  hostporta="${autoridade##*@}"
  if [ "$hostporta" != "$autoridade" ]; then
    info="${autoridade%@*}"
    local usuario="${info%%:*}"
    export PGUSER="$(_decodificar "$usuario")"
    case "$info" in *:*) export PGPASSWORD="$(_decodificar "${info#*:}")" ;; esac
  fi
  if [ -z "$hostporta" ]; then
    echo "O DATABASE_URL não tem o endereço do servidor." >&2
    return 1
  fi
  case "$hostporta" in
    *:*) export PGHOST="${hostporta%%:*}"; export PGPORT="${hostporta#*:}" ;;
    *) export PGHOST="$hostporta" ;;
  esac
  [ -n "$banco" ] && export PGDATABASE="$(_decodificar "$banco")"
  local par
  for par in ${consulta//&/ }; do
    case "$par" in sslmode=*) export PGSSLMODE="${par#sslmode=}" ;; esac
  done
  return 0
}
