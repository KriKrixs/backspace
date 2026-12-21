#!/usr/bin/env bash
# Compatibility entry point for SQLite backup restore.
exec "$(dirname "$0")/sqlite-restore.sh" "$@"
