# Deployment and grading readiness

## CI
GitHub Actions runs Node integration tests against PostgreSQL, builds Docker Compose, and executes a smoke test including a full API and database container restart. Test results must be green before submission.

## Railway
1. Create a project and add PostgreSQL.
2. Add the GitHub repository P1llar4/secure-file-upload-api as a service on main.
3. Attach a persistent volume to the API at /data. Retain the database's own volume.
4. Set API variables DATABASE_URL to the PostgreSQL service reference, STORAGE_DIR=/data, MAX_FILE_BYTES=10485760, RAILWAY_RUN_UID=0 (entrypoint initializes volume ownership and drops to node). Railway supplies PORT.
5. Deploy using the included Dockerfile and railway.toml. Healthcheck is /health.
6. Generate a public HTTPS domain in the API service's networking settings. Do not expose the database publicly.
7. Verify with: bash scripts/smoke-test.sh https://YOUR-DOMAIN
8. For actual hosted persistence verification, upload a non-sensitive file, redeploy, download by the same ID, compare SHA-256 and delete.

Review billing and set appropriate usage controls before provisioning. The public grading API has no authentication; use only a short-lived disposable service with no private files. Remove public access when grading finishes.

## Evidence
Capture up to four authentic screenshots: successful upload with ID, HTTP 413/415 validation, matching checksums after restart, and deletion followed by 404. Do not submit a placeholder URL or fabricated screenshots.
