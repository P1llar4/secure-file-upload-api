import pg from 'pg';
import { config } from './config.js';
export const pool = new pg.Pool({ connectionString: config.databaseUrl });
export async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS files (
      id UUID PRIMARY KEY,
      original_filename TEXT NOT NULL,
      size BIGINT NOT NULL CHECK (size >= 0),
      content_type TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS files_created_idx ON files(created_at DESC, id DESC);
  `);
}
export const metadata = row => ({
  id: row.id, originalFilename: row.original_filename,
  size: Number(row.size), contentType: row.content_type,
  createdAt: row.created_at, checksum: row.checksum
});
