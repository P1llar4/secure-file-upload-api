# Threat model

Trust boundary: unauthenticated HTTP clients, multipart parser, staging filesystem, permanent blob directory and PostgreSQL.

| Threat | Mitigation |
|---|---|
| Path traversal | UUID-only paths and validated route identifiers |
| Oversized single file | Multer streaming size limit |
| MIME spoofing | Declared type allowlist plus content signature or UTF-8 checks |
| Stored script execution | No HTML/SVG, attachment disposition, nosniff, CSP |
| SQL injection | Parameterized SQL |
| Filename collision | Random UUIDs |
| Corrupted transfer | SHA-256 and byte-identical retrieval checks |

Residual risks: unauthenticated reads/deletes, aggregate storage exhaustion, concurrent uploads, malicious content inside valid documents, partial crashes across database and filesystem commits, and lack of malware scanning. Use disposable deployment, host quotas and restricted data. Production use requires authorization, quotas, monitoring and reconciliation.
