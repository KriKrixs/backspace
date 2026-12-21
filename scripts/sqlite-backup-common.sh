#!/usr/bin/env bash

# The existing container's configuration controls both a live backup and the
# backend that will start after a restore. Print only the backend, never the URL.
sqlite_backup_backend() {
  "$@" inspect --type container --format '{{range .Config.Env}}{{if ge (len .) 13}}{{if eq (slice . 0 13) "DATABASE_URL="}}{{println (slice . 13)}}{{end}}{{end}}{{end}}' backspace |
    awk '/[^[:space:]]/ { postgres = 1 } END { print postgres ? "postgresql" : "sqlite" }'
}

sqlite_backup_snapshot() {
  "$@" exec -w /app/packages/server backspace node --import tsx/esm src/scripts/snapshot.ts
}
