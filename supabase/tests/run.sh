#!/usr/bin/env bash
# Spins up a throwaway Postgres 16, applies the migrations on top of a Supabase stub, runs the RLS tests.
# Usage: bash supabase/tests/run.sh   (run as a normal user; if root it switches to the "postgres" user)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; MIG="$HERE/../migrations"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"; DIR="${PGTEST_DIR:-/tmp/pgtest-hance}"; PORT=54329
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
rm -rf "$DIR"; mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
cp -r "$HERE/.." "$DIR/src"; chmod -R a+rX "$DIR/src"
run "$PGBIN/initdb -D $DIR/data -A trust >/dev/null"
run "$PGBIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR -c listen_addresses=' -l $DIR/log -w start >/dev/null"
trap 'run "$PGBIN/pg_ctl -D $DIR/data -m immediate stop >/dev/null" || true' EXIT
P="$PGBIN/psql -h $DIR -p $PORT -d postgres -v ON_ERROR_STOP=1 -q"
run "$P -f $DIR/src/tests/00_supabase_stub.sql"
for f in 0001_schema 0002_rls 0003_storage 0004_waitlist; do echo "applying $f"; run "$P -f $DIR/src/migrations/$f.sql"; done
run "$PGBIN/psql -h $DIR -p $PORT -d postgres -q -f $DIR/src/tests/rls_test.sql" 2>&1 | tee "$DIR/result.txt"
echo; echo "PASS: $(grep -c '^PASS' "$DIR/result.txt")   FAIL: $(grep -c '^FAIL' "$DIR/result.txt")   ERRORS: $(grep -c 'ERROR' "$DIR/result.txt")"
