import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { rename } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { pool, metadata } from './database.js';
import { allowed, staging, blobPath, discard, promote, validate, problem, openBlob } from './storage.js';

export const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  next();
});
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function idFrom(req) {
  if (!uuidPattern.test(req.params.id)) throw problem(404, 'File not found');
  return req.params.id.toLowerCase();
}
const upload = multer({
  storage: multer.diskStorage({
    destination: staging,
    filename: (req, file, cb) => cb(null, randomUUID())
  }),
  limits: { fileSize: config.maxBytes, files: 1, fields: 0, parts: 2 },
  fileFilter: (req, file, cb) => {
    if (!allowed.has(file.mimetype)) return cb(problem(415, 'Unsupported content type'));
    cb(null, true);
  }
});
app.get('/', (req, res) => res.json({ service: 'secure-file-upload-api', maxFileBytes: config.maxBytes, allowedTypes: [...allowed] }));
app.get('/health', async (req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch { res.status(503).json({ status: 'unavailable' }); }
});
app.post('/files', upload.single('file'), async (req, res) => {
  if (!req.file) throw problem(400, 'Multipart field file is required');
  const file = req.file;
  const id = randomUUID();
  let promoted = false;
  let committed = false;
  try {
    const checksum = await validate(file);
    await promote(file.path, id);
    promoted = true;
    const result = await pool.query(
      'INSERT INTO files (id, original_filename, size, content_type, checksum) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [id, file.originalname, file.size, file.mimetype, checksum]
    );
    committed = true;
    res.location('/files/' + id).status(201).json(metadata(result.rows[0]));
  } finally {
    if (!committed) await discard(promoted ? blobPath(id) : file.path);
  }
});
function integer(value, fallback, min, max) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw problem(400, 'Invalid pagination');
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw problem(400, 'Invalid pagination');
  return n;
}
app.get('/files', async (req, res) => {
  const page = integer(req.query.page, 1, 1, 1000000);
  const limit = integer(req.query.limit, 20, 1, 100);
  const offset = integer(req.query.offset, (page-1)*limit, 0, 100000000);
  const [rows, count] = await Promise.all([
    pool.query('SELECT * FROM files ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2', [limit, offset]),
    pool.query('SELECT COUNT(*) AS total FROM files')
  ]);
  const total = Number(count.rows[0].total);
  res.json({ files: rows.rows.map(metadata), pagination: { page: Math.floor(offset/limit)+1, limit, offset, total, totalPages: Math.ceil(total/limit) } });
});
app.get('/files/:id', async (req, res) => {
  const id = idFrom(req);
  const { rows } = await pool.query('SELECT * FROM files WHERE id=$1', [id]);
  if (!rows.length) throw problem(404, 'File not found');
  let handle;
  try { handle = await openBlob(id); }
  catch (e) { if (e.code === 'ENOENT') throw problem(404, 'File not found'); throw e; }
  res.set({
    'Content-Type': rows[0].content_type,
    'Content-Length': String(rows[0].size),
    'Content-Disposition': 'attachment; filename="' + id + '"'
  });
  if (req.method === 'HEAD') { await handle.close(); return res.end(); }
  await pipeline(handle.createReadStream(), res);
});
app.delete('/files/:id', async (req, res) => {
  const id = idFrom(req);
  const client = await pool.connect();
  const trash = path.join(staging, 'deleted-' + id);
  let moved = false;
  let committed = false;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT id FROM files WHERE id=$1 FOR UPDATE', [id]);
    if (!rows.length) throw problem(404, 'File not found');
    try { await rename(blobPath(id), trash); moved = true; }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    await client.query('DELETE FROM files WHERE id=$1', [id]);
    await client.query('COMMIT');
    committed = true;
    if (moved) await discard(trash);
    res.status(204).end();
  } catch (e) {
    if (!committed) {
      await client.query('ROLLBACK');
      if (moved) await rename(trash, blobPath(id));
    }
    throw e;
  } finally { client.release(); }
});
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  let status = err.status || 500;
  if (err instanceof multer.MulterError) status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  if (/Unexpected end of form|Multipart: Boundary not found/.test(err.message)) status = 400;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
});
