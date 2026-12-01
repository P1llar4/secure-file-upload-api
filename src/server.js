import { app } from './app.js';
import { pool, migrate } from './database.js';
import { config } from './config.js';
import { initStorage } from './storage.js';
await initStorage();
await migrate();
const server = app.listen(config.port, '0.0.0.0', () => console.log('Listening on', server.address().port));
server.requestTimeout = 120000;
server.headersTimeout = 30000;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
}
