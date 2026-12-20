import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app.js';
import { exportStoreSnapshot, reloadStoreFromData } from './server/auth.js';
import { initPersistentStorage, shutdownPersistentStorage } from './server/postgresStore.js';
import { createSensitivePathGuard } from './server/securityMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const storageStatus = await initPersistentStorage({
    applyToMemory: reloadStoreFromData,
    getMemorySnapshot: exportStoreSnapshot,
  });
  console.log(
    `MediVision AI storage provider: ${storageStatus.provider} (${storageStatus.permanentRemoteConnected ? 'permanent PostgreSQL' : 'local JSON store'})`,
  );

  const app = createApiApp();

  // Never serve environment files, server source, data store, backups, git, or ML files via dev/static/SPA middleware
  app.use(createSensitivePathGuard(__dirname));

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`MediVision AI server listening on http://localhost:${port}`);
  });

  const handleShutdown = async () => {
    await shutdownPersistentStorage();
    server.close(() => process.exit(0));
  };
  process.once('SIGINT', () => void handleShutdown());
  process.once('SIGTERM', () => void handleShutdown());
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
