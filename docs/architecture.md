# Architecture

Client -> Express -> Multer (bounded disk stream) -> validation + SHA-256 -> persistent blob volume + PostgreSQL metadata.

GET /files/:id reads metadata and streams the binary from the volume. GET /files returns ordered, paginated metadata. DELETE moves the blob to staging, deletes metadata inside a transaction, then removes the staged blob. A single instance owns the volume; multiple replicas require shared object storage and coordinated cleanup.

PostgreSQL schema is initialized idempotently on startup. Both Compose services use named volumes. A public deployment must mount durable storage explicitly.
