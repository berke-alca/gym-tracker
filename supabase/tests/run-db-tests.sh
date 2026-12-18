#!/usr/bin/env bash
# Spielt alle Migrationen in eine frische lokale PostgreSQL-Datenbank ein
# und führt die RLS-/Funktionstests aus.
# Nutzung: PGHOST=/tmp/pg PGPORT=5433 PGUSER=postgres npm run test:db
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB="gym_tracker_test"
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/tests/supabase_stubs.sql"
for f in "$DIR"/migrations/*.sql; do
  echo "→ $(basename "$f")"
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/tests/rls_and_functions.test.sql"
