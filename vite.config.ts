import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * 构建结束后，根据 dist 里实际产出的文件生成一个 Service Worker，
 * 让应用壳、图标、词库等静态资源可以离线使用。
 * 不引入额外依赖，便于这个单人项目长期维护。
 */
function pwaServiceWorker(): Plugin {
  return {
    name: 'japan-pwa-service-worker',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(process.cwd(), 'dist');
      if (!fs.existsSync(outDir)) return;

      const files: string[] = [];
      const walk = (dir: string, prefix: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
          else files.push(rel);
        }
      };
      walk(outDir, '');
      files.sort();

      const cacheFiles = files.filter((f) => f !== 'sw.js');
      const contentHash = crypto.createHash('sha256');
      for (const f of [...cacheFiles, 'index.html']) {
        contentHash.update(f);
        contentHash.update(fs.readFileSync(path.join(outDir, f)));
      }
      const version = contentHash.digest('hex').slice(0, 12);
      const precache = cacheFiles.map((f) => `./${f}`);

      const sw = `/* 自动生成，请勿手动修改 */
const VERSION = ${JSON.stringify(version)};
const PRECACHE = ${JSON.stringify(precache)};
const INDEX = new URL('./index.html', self.location.href).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(INDEX, copy));
          }
          return res;
        })
        .catch(() => caches.match(INDEX))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
`;
      fs.writeFileSync(path.join(outDir, 'sw.js'), sw, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), pwaServiceWorker()],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  build: { outDir: 'dist', target: 'es2022' },
});
