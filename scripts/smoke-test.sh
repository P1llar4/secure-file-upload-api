#!/usr/bin/env bash
set -euo pipefail
BASE="${1:-http://localhost:3000}"
BASE="${BASE%/}"
MODE="${2:-}"
TMP=$(mktemp -d)
ID=""
cleanup() {
  if [[ -n "$ID" ]]; then curl -sS --max-time 10 -X DELETE "$BASE/files/$ID" >/dev/null || true; fi
  rm -rf "$TMP"
}
trap cleanup EXIT
ready() {
  for i in $(seq 1 30); do
    if curl -fsS --max-time 5 "$BASE/health" >/dev/null; then return 0; fi
    sleep 2
  done
  echo "API health check failed" >&2; return 1
}
expect() {
  local want="$1"; shift
  local got
  got=$(curl -sS --max-time 120 -o "$TMP/response" -w '%{http_code}' "$@")
  if [[ "$got" != "$want" ]]; then
    echo "Expected $want, received $got" >&2
    head -c 500 "$TMP/response" >&2; return 1
  fi
  echo "PASS HTTP $want"
}
ready
printf 'CareerVerse persistence smoke test\n' > "$TMP/original.txt"
expect 201 -F "file=@$TMP/original.txt;type=text/plain" "$BASE/files"
ID=$(node -e "const a=JSON.parse(require('fs').readFileSync(process.argv[1])); if(!a.id||a.originalFilename!=='original.txt'||a.contentType!=='text/plain') process.exit(1); console.log(a.id)" "$TMP/response")
echo "Uploaded ID: $ID"
if [[ "$MODE" == "--restart" ]]; then
  docker compose restart
  ready
fi
curl -fsS -D "$TMP/headers" "$BASE/files/$ID" -o "$TMP/download.txt"
cmp "$TMP/original.txt" "$TMP/download.txt"
grep -qi '^content-type: text/plain' "$TMP/headers"
grep -qi "^content-length: $(wc -c < "$TMP/original.txt" | tr -d ' ')" "$TMP/headers"
sha256sum "$TMP/original.txt" "$TMP/download.txt"
echo "PASS byte-identical download and headers"
expect 200 "$BASE/files?page=1&limit=1"
node -e "const a=JSON.parse(require('fs').readFileSync(process.argv[1])); if(a.pagination.limit!==1||a.files.length!==1) process.exit(1)" "$TMP/response"
expect 415 -F "file=@$TMP/original.txt;type=image/png" "$BASE/files"
expect 415 -F "file=@$TMP/original.txt;type=application/x-msdownload" "$BASE/files"
MAX=$(curl -fsS "$BASE/" | node -e "let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>console.log(JSON.parse(s).maxFileBytes))")
if [[ "$MAX" =~ ^[0-9]+$ ]] && (( MAX <= 20971520 )); then
  head -c "$((MAX+1))" /dev/zero | tr '\000' 'a' > "$TMP/large.txt"
  expect 413 -F "file=@$TMP/large.txt;type=text/plain" "$BASE/files"
else
  echo "FAIL: unexpected or excessive maxFileBytes for this smoke test"; exit 1
fi
expect 204 -X DELETE "$BASE/files/$ID"
expect 404 "$BASE/files/$ID"
ID=""
echo "All smoke checks passed."
