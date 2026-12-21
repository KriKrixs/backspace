#!/usr/bin/env bash
# Create a manual SQLite backup inside the running Backspace container.
set -euo pipefail
cd "$(dirname "$0")"
source ./scripts/sqlite-backup-common.sh

if ! backend="$(sqlite_backup_backend docker)"; then
  echo "Error: could not determine the Backspace database backend." >&2
  exit 1
fi
if [[ "$backend" == postgresql ]]; then
  echo "SQLite backup requires a SQLite deployment. Use PostgreSQL backup tooling for this instance." >&2
  exit 1
fi

sqlite_backup_snapshot docker
