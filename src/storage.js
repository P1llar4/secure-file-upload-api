import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, open } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileTypeFromFile } from 'file-type';
import { config } from './config.js';

export const allowed = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain'
]);
export const staging = path.join(config.storage, 'staging');
export const blobs = path.join(config.storage, 'blobs');
export async function initStorage() {
  await Promise.all([mkdir(staging, { recursive: true }), mkdir(blobs, { recursive: true })]);
}
export const blobPath = id => path.join(blobs, id);
export const discard = p => rm(p, { force: true });
export async function promote(temp, id) { await rename(temp, blobPath(id)); }
export function problem(status, message) { return Object.assign(new Error(message), { status }); }
export async function validate(file) {
  // Inspect actual file bytes, not just the filename or declared type.
  const detected = await fileTypeFromFile(file.path).catch(e => {
    if (e.name === 'EndOfStreamError') return undefined;
    throw e;
  });
  if (file.mimetype === 'text/plain') {
    if (detected) throw problem(415, 'Binary content cannot be uploaded as text/plain');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    try {
      for await (const chunk of createReadStream(file.path)) {
        if (chunk.includes(0)) throw problem(415, 'NUL bytes are not permitted in text');
        decoder.decode(chunk, { stream: true });
      }
      decoder.decode();
    } catch (e) {
      if (e instanceof TypeError) throw problem(415, 'Text must be valid UTF-8');
      throw e;
    }
  } else if (detected?.mime !== file.mimetype) {
    throw problem(415, 'File signature does not match declared content type');
  }
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file.path)) hash.update(chunk);
  return hash.digest('hex');
}
export async function openBlob(id) { return open(blobPath(id), 'r'); }
