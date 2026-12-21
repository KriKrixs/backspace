#!/usr/bin/env bash
# Compatibility entry point for SQLite backup.
exec "$(dirname "$0")/sqlite-backup.sh" "$@"
