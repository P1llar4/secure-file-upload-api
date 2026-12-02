import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';

let server, base, pool, dir, app;
const ids = [];
async function start() {
  server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  base = 'http://127.0.0.1:' + server.address().port;
}
async function stop() { await new Promise((resolve,reject) => server.close(e=>e?reject(e):resolve())); }
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'upload-test-'));
  process.env.STORAGE_DIR = dir;
  process.env.MAX_FILE_BYTES = '1024';
  ({ pool } = await import('../src/database.js'));
  await (await import('../src/database.js')).migrate();
  await (await import('../src/storage.js')).initStorage();
  ({ app } = await import('../src/app.js'));
  await start();
});
after(async () => {
  if (pool) {
    for (const id of ids) await pool.query('DELETE FROM files WHERE id=$1',[id]);
    await pool.end();
  }
  if (server?.listening) await stop();
  if (dir) await rm(dir,{recursive:true,force:true});
});
async function upload(bytes, type='text/plain', name='hello.txt') {
  const form = new FormData();
  form.append('file', new Blob([bytes],{type}),name);
  return fetch(base+'/files',{method:'POST',body:form});
}
test('upload, metadata, byte-identical stream, pagination, restart and deletion', async () => {
  const bytes = Buffer.from('CareerVerse test file\n');
  const r = await upload(bytes);
  assert.equal(r.status,201);
  const file = await r.json();
  ids.push(file.id);
  assert.equal(file.originalFilename,'hello.txt');
  assert.equal(file.contentType,'text/plain');
  assert.equal(file.size,bytes.length);
  assert.equal(file.checksum,createHash('sha256').update(bytes).digest('hex'));
  await stop();
  await start();
  const d = await fetch(base+'/files/'+file.id);
  assert.equal(d.status,200);
  assert.equal(d.headers.get('content-type').split(';')[0].trim(),'text/plain');
  assert.equal(Number(d.headers.get('content-length')),bytes.length);
  assert.deepEqual(Buffer.from(await d.arrayBuffer()),bytes);
  const list = await (await fetch(base+'/files?page=1&limit=1')).json();
  assert.equal(list.files.length,1);
  assert.equal(list.pagination.limit,1);
  assert.equal((await fetch(base+'/files/'+file.id,{method:'DELETE'})).status,204);
  assert.equal((await fetch(base+'/files/'+file.id)).status,404);
});
test('size, declared MIME and signature validation', async () => {
  assert.equal((await upload('a'.repeat(1025))).status,413);
  assert.equal((await upload('hello','application/x-msdownload','bad.exe')).status,415);
  assert.equal((await upload('not a PNG','image/png','fake.png')).status,415);
  assert.equal((await upload(Buffer.from([0,255,0]),'text/plain')).status,415);
});
test('missing file and invalid pagination', async () => {
  assert.equal((await fetch(base+'/files/'+randomUUID())).status,404);
  assert.equal((await fetch(base+'/files?limit=0')).status,400);
  assert.equal((await fetch(base+'/files',{method:'POST',body:new FormData()})).status,400);
});
