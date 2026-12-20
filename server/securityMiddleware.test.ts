import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createSensitivePathGuard, isProtectedSensitivePath } from './securityMiddleware.js';

const REPO_ROOT = path.resolve(process.cwd());

test('isProtectedSensitivePath blocks .env, .env.*, case variations, URL-encoded forms, and backend dirs', () => {
  const blockedCases = [
    '/.env',
    '/.ENV',
    '/.EnV',
    '/.env.local',
    '/.ENV.LOCAL',
    '/.env.production',
    '/.env.example',
    '/.env.development.local',
    '/%2eenv',
    '/%2eENV',
    '/%2eenv.example',
    '/.env/',
    '/.env?raw=1',
    '/nested/.env',
    '/nested/.env.local',
    '/data',
    '/data/',
    '/DATA/medivision-store.json',
    '/data/medivision-store.json',
    '/data/medivision-store.lastgood.json',
    '/data/backups/',
    '/server',
    '/server/auth.ts',
    '/SERVER/store.ts',
    '/ml',
    '/ml/README.md',
    '/.git',
    '/.git/config',
    '/.git/HEAD',
    `/@fs${REPO_ROOT}/data/medivision-store.json`,
    `/@fs${REPO_ROOT}/server/auth.ts`,
    `/@fs${REPO_ROOT}/ml/README.md`,
    `/@fs${REPO_ROOT}/.env`,
    `/@fs${REPO_ROOT}/.env.example`,
  ];

  for (const target of blockedCases) {
    assert.equal(
      isProtectedSensitivePath(target, REPO_ROOT),
      true,
      `Expected sensitive path to be blocked: ${target}`,
    );
  }
});

test('isProtectedSensitivePath allows legitimate frontend paths including /src/data/platformData.ts', () => {
  const allowedCases = [
    '/',
    '/login',
    '/login/admin',
    '/login/professional',
    '/login/user',
    '/dashboard/admin',
    '/modules/analytics',
    '/modules/preventive',
    '/src/App.tsx',
    '/src/data/platformData.ts',
    '/src/data/anatomyData.ts',
    '/src/data/evidenceSources.ts',
    `/@fs${REPO_ROOT}/src/data/platformData.ts`,
    '/environment-notes',
    '/env-info',
    '/assets/environment.js',
  ];

  for (const target of allowedCases) {
    assert.equal(
      isProtectedSensitivePath(target, REPO_ROOT),
      false,
      `Expected legitimate frontend path to remain allowed: ${target}`,
    );
  }
});

test('isProtectedSensitivePath normalizes Windows /@fs/, /@fsC:\\..., traversal, encoding, and root boundaries', () => {
  const winRoot = 'C:\\medivision-ai';
  const blockedWinCases = [
    '/@fs/C:/medivision-ai/data/medivision-store.json',
    '/@fsC:\\medivision-ai\\data\\medivision-store.json',
    '/@fsC:/medivision-ai/server/auth.ts',
    '/@FS/c:/medivision-ai/ML/README.md',
    '/@FsC:\\medivision-ai\\.git\\HEAD',
    '/@fsC:\\medivision-ai\\src\\..\\data\\medivision-store.json',
    '/@fsC:\\medivision-ai\\..\\..\\medivision-ai\\data\\medivision-store.json',
    '/@fs/C:/medivision-ai/src/../../medivision-ai/server/store.ts',
    '/%40fsC%3A%5Cmedivision-ai%5Cdata%5Cmedivision-store.json',
    '/@fs/C%3A/medivision-ai/.env.local',
    '/foo/../@fsC:\\medivision-ai\\data\\medivision-store.json',
  ];

  for (const target of blockedWinCases) {
    assert.equal(
      isProtectedSensitivePath(target, winRoot),
      true,
      `Expected Windows /@fs sensitive path to be blocked: ${target}`,
    );
  }

  const allowedWinCases = [
    '/@fs/C:/medivision-ai/src/data/platformData.ts',
    '/@fsC:\\medivision-ai\\src\\data\\platformData.ts',
    '/@fsC:\\medivision-ai\\src\\data\\platformData.ts?import',
    '/@fs/C:/medivision-ai/data_public/helper.ts',
    '/@fsC:\\medivision-ai-sibling\\data\\public.json',
  ];

  for (const target of allowedWinCases) {
    assert.equal(
      isProtectedSensitivePath(target, winRoot),
      false,
      `Expected Windows /@fs non-protected path to remain allowed: ${target}`,
    );
  }
});

test('Express + SPA fallback + Vite middleware returns 403 for /.env, /.ENV, /.env.*, and /data/* while serving / and /src/data/platformData.ts', async () => {
  const app = express();
  app.use(createSensitivePathGuard(REPO_ROOT));

  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: false },
    appType: 'spa',
    logLevel: 'silent',
  });
  app.use(vite.middlewares);

  // Also test simulated production fallback behavior after middleware
  app.get('*', (_req, res) => {
    res.status(200).send('<html>SPA_FALLBACK</html>');
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const shouldBe403 = [
      '/.env',
      '/.ENV',
      '/.env.local',
      '/.env.production',
      '/.env.example',
      '/%2eenv',
      '/%2eENV',
      '/data/medivision-store.json',
      '/DATA/medivision-store.json',
      '/data/backups/',
      '/server/auth.ts',
      '/ml/README.md',
      '/.git/HEAD',
    ];

    for (const p of shouldBe403) {
      const res = await fetch(`${baseUrl}${p}`);
      assert.equal(res.status, 403, `Expected HTTP 403 for ${p}, got ${res.status}`);
      const body = await res.text();
      assert.equal(
        body.includes('<html'),
        false,
        `Protected path ${p} must never fall back to SPA index.html`,
      );
    }

    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200, 'Expected HTTP 200 for /');

    const platformDataRes = await fetch(`${baseUrl}/src/data/platformData.ts`);
    assert.equal(
      platformDataRes.status,
      200,
      'Expected HTTP 200 for legitimate frontend module /src/data/platformData.ts',
    );

    const spaRouteRes = await fetch(`${baseUrl}/login/admin`);
    assert.equal(spaRouteRes.status, 200, 'Expected HTTP 200 for legitimate SPA route /login/admin');
  } finally {
    await vite.close();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
