#!/bin/sh
set -eu
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$STORAGE_DIR/staging" "$STORAGE_DIR/blobs"
  chown node:node "$STORAGE_DIR" "$STORAGE_DIR/staging" "$STORAGE_DIR/blobs"
  exec gosu node "$@"
fi
exec "$@"
