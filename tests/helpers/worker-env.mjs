import fs from 'node:fs';
import { Miniflare } from 'miniflare';

export const createTestWorkerEnv = async ({
  adminPassword = 'test-admin-password',
  onBeforeMigration,
} = {}) => {
  const mf = new Miniflare({
    workers: [
      {
        config: {
          name: 'test-worker',
          compatibilityDate: '2026-12-01',
          env: { DB: { type: 'd1' } },
          manifest: {
            mainModule: 'index.mjs',
            modules: {
              'index.mjs': {
                type: 'esm',
                contents: 'export default { fetch() { return new Response("ok"); } };',
              },
            },
          },
        },
      },
    ],
  });

  const db = await mf.getD1Database('DB', 'test-worker');
  const migrationsDir = new URL('../../worker/migrations/', import.meta.url);
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    if (onBeforeMigration) await onBeforeMigration(file, db);
    const migrationSql = fs.readFileSync(new URL(file, migrationsDir), 'utf8');
    const cleanedSql = migrationSql.replace(/--.*$/gm, '');
    const migrationStatements = cleanedSql
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean)
      .map((statement) => db.prepare(statement));
    if (migrationStatements.length) await db.batch(migrationStatements);
  }

  const assetsCalls = [];
  const env = {
    DB: db,
    ADMIN_PASSWORD: adminPassword,
    SITE_URL: 'https://metro.example.test',
    ALLOWED_ORIGINS: '',
    ASSETS: {
      fetch: async (request) => {
        assetsCalls.push(new URL(request.url).pathname);
        return new Response('<html><body>SPA index</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      },
    },
  };

  const ctx = {
    waitUntil: (promise) => Promise.resolve(promise).catch(() => {}),
    passThroughOnException: () => {},
  };

  return {
    mf,
    db,
    env,
    ctx,
    assetsCalls,
    dispose: () => mf.dispose(),
  };
};
