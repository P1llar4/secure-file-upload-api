import path from 'node:path';

export const config = {
  port: Number(process.env.PORT || 3000),
  storage: path.resolve(process.env.STORAGE_DIR || './storage'),
  maxBytes: Number(process.env.MAX_FILE_BYTES || 10 * 1024 * 1024),
  databaseUrl: process.env.DATABASE_URL,
};
if (!config.databaseUrl) throw new Error('DATABASE_URL is required');
if (!Number.isSafeInteger(config.maxBytes) || config.maxBytes < 1)
  throw new Error('MAX_FILE_BYTES must be a positive integer');
