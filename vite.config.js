import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { liveSocketPath } from './src/live/multiplayer/rules.mjs';
import { controlDenied } from './server/control-access.mjs';

const apiTarget = `http://127.0.0.1:${process.env.RESENHA_DEV_API_PORT || '4175'}`;

export default defineConfig({
  build: { rollupOptions: { input: { main: resolve('index.html'), indicacoes: resolve('indicacoes/index.html'), indicacoesLegado: resolve('indicacoes.html'), votacao: resolve('votacao/index.html'), organizacao: resolve('organizacao/index.html'), live: resolve('live/index.html'), liveControl: resolve('live/controle/index.html') } } },
  server: { proxy: {
    '/api': { target: apiTarget, changeOrigin: false, configure(proxy) { proxy.on('proxyReq', (proxyReq, req) => proxyReq.setHeader('host', req.headers.host)); } },
    [liveSocketPath]: { target: apiTarget, ws: true, changeOrigin: false },
  } },
  plugins: [react(), tailwindcss(), {
    name: 'copy-resenha-assets',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        let pathname;
        try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.statusCode = 400; res.end(); return; }
        if (['/live/controle', '/live/controle/', '/live/controle/index.html'].includes(pathname.toLowerCase())) {
          try {
            const access = await fetch(apiTarget + '/api/live/control-access', {
              headers: { cookie: req.headers.cookie ?? '', host: req.headers.host ?? '' },
              signal: AbortSignal.timeout(1700),
            });
            if (!access.ok) return controlDenied(req, res, access.status, Boolean((await access.json()).localDirector));
            res.setHeader('Cache-Control', 'no-store');
          } catch { return controlDenied(req, res, 503); }
        }
        if (/^\/data(?:\/|$)/i.test(pathname) || /\.(?:sqlite|sqlite3|db)(?:-(?:wal|shm))?$/i.test(pathname)) { res.statusCode = 403; res.end('Forbidden'); return; }
        next();
      });
    },
    closeBundle() {
      cpSync(resolve('assets'), resolve('dist/assets'), { recursive: true });
    },
  }],
});
