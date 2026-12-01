# Secure File Upload API

CareerVerse backend engineering project. Node.js + Express + Multer + PostgreSQL. No frontend.

## Start from a clean clone

```sh
git clone https://github.com/P1llar4/secure-file-upload-api.git
cd secure-file-upload-api
docker compose up --build
```

API: http://localhost:3000 . Docker Compose uses separate named volumes for blobs and PostgreSQL. Do not use `docker compose down -v` if you want to preserve data.

For native Node 22 development, start PostgreSQL, copy .env.example to .env, run npm install, and use `node --env-file=.env src/server.js`. On Termux, use a reachable PostgreSQL instance if local containers are unavailable.

## Routes

| Method | Route | Result |
|---|---|---|
| POST | /files | 201, id and metadata |
| GET | /files | 200, paginated metadata |
| GET | /files/:id | 200, streamed binary file |
| DELETE | /files/:id | 204, removed file |
| GET | /health | 200 or 503 |
| GET | / | service configuration |

The multipart field is named file. Default maximum: 10 MiB (configurable via MAX_FILE_BYTES). Allowed MIME types: text/plain (UTF-8), image/png, image/jpeg, image/gif, image/webp and application/pdf. Size violations return 413; unsupported or mismatched types return 415. Unknown IDs return 404. Invalid requests return 400. Pagination supports page and limit, or offset and limit.

## curl examples

```sh
BASE=http://localhost:3000
printf 'hello world\n' > example.txt
curl -i -F 'file=@example.txt;type=text/plain' "$BASE/files"
# Set ID to the returned id:
ID=your-returned-id
curl -s "$BASE/files?page=1&limit=10"
curl -f "$BASE/files/$ID" -o downloaded.txt
sha256sum example.txt downloaded.txt
curl -i -X DELETE "$BASE/files/$ID"
curl -i "$BASE/files/$ID"
curl -i "$BASE/health"
curl -i "$BASE/"
```

## Storage and validation

Multer disk storage streams multipart bytes into staging on the mounted volume rather than retaining the full file in memory. The declared type is allowlisted before writing, and binary file signatures or streamed UTF-8 validation are checked before promotion. The original filename is stored as metadata only; random UUIDs control storage paths. SHA-256 is computed incrementally. PostgreSQL stores metadata using parameterized queries. Downloads use a file stream with accurate Content-Type and Content-Length and attachment disposition. Failed validation or database insertion cleans up staged or promoted files. Deletion locks the metadata row and moves the blob before committing the row deletion.

Signature checks are not malware scanning or full format parsing. Crash recovery between database and filesystem operations, quotas, authentication, rate limiting and backups are future production hardening. This public grading API intentionally has no authentication; never upload private files. Run only in a bounded, disposable grading environment.

## Tests

With a dedicated local test PostgreSQL database running (the Compose db service is sufficient for a disposable environment):

```sh
docker compose up -d db
npm install
DATABASE_URL=postgres://uploads:uploads@localhost:5432/uploads npm test
```

The tests cover upload, metadata, exact download bytes, pagination, restarting the HTTP listener, deletion, 404, 413 and 415. To verify actual container persistence, upload a file, run docker compose restart, and download the same ID again. A listener restart test alone does not prove process-restart durability.

## Public deployment

Use a Docker-capable host such as Railway with a PostgreSQL service and a persistent volume mounted at /data. Set DATABASE_URL to the database connection string, STORAGE_DIR=/data, MAX_FILE_BYTES=10485760, and let the host supply PORT. Ensure the container user (UID 1000) can write the volume. Configure /health as the health check, expose HTTPS, and run all curl checks using the public base URL. Persistent storage and deployment may incur charges. Do not use ephemeral filesystem storage.

## Submission

Repository: https://github.com/P1llar4/secure-file-upload-api

Live HTTPS URL: not deployed yet.

Capture 1–4 screenshots: successful upload, rejected size/type, matching file hashes and deletion followed by 404. Do not submit for grading until the public endpoint and persistence checks pass.
