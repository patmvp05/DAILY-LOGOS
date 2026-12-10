import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'crypto';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Stamp __APP_VERSION__ from a deterministic hash of the app's own source files
// rather than `git rev-parse --short HEAD`. Daily devotional commits touch only
// `public/devotionals/`, so hashing app files keeps the version stable across
// content-only deploys and prevents unnecessary reloads on open.
const appVersion = (() => {
  try {
    const hash = createHash('sha256');
    const walk = (dir: string) => {
      const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          hash.update(path.relative(__dirname, full));
          hash.update(readFileSync(full));
        }
      }
    };
    walk(path.join(__dirname, 'src'));
    for (const file of ['index.html', 'package.json', 'vite.config.ts']) {
      const full = path.join(__dirname, file);
      hash.update(file);
      hash.update(readFileSync(full));
    }
    return hash.digest('hex').slice(0, 7);
  } catch {
    return 'dev';
  }
})();

export default defineConfig(() => {
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      react(), 
      tailwindcss(),
      VitePWA({
        // 'prompt', not 'autoUpdate'. autoUpdate's generated register code does
        // `wb.on('activated', () => location.reload())` with no way to intercept,
        // so a new deploy reloaded the page out from under whatever you were
        // reading. 'prompt' parks the new worker in `waiting` and hands us the
        // activate function; src/lib/appUpdate.ts applies it once no full-screen
        // surface is open (or the app is backgrounded). Still automatic - there
        // is no prompt - it just never interrupts.
        registerType: 'prompt',
        injectRegister: 'auto',
        includeAssets: ['icons/logo.svg'],
        manifestFilename: 'manifest.json',
        manifest: {
          name: 'The Daily Logos',
          short_name: 'Logos',
          description: 'Clean, modern daily Bible reading plan.',
          theme_color: '#FAFAFA',
          background_color: '#FAFAFA',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            { src: '/icons/logo.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
            { src: '/icons/logo-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/logo-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/logo-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: '/icons/logo-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ]
        },
        workbox: {
          // NO skipWaiting. It must stay absent for the deferral above to work at
          // all: skipWaiting activates the new worker at install time, so it never
          // enters `waiting`, the `waiting` event never fires, onNeedRefresh is
          // never called - and the new worker would claim the running page while
          // it still holds old chunk URLs that Firebase Hosting has already
          // deleted. clientsClaim is fine; it only applies once we do activate.
          clientsClaim: true,
          // Firebase Auth's sign-in pages (/__/auth/handler, /__/auth/iframe) are
          // served by Firebase Hosting on this same origin. Without this denylist
          // the service worker answers those navigations with the cached app shell,
          // which breaks Google sign-in (auth/internal-error / silent no-op).
          // /reset.html is the cache-repair escape hatch and must always hit the
          // network, never the cached shell.
          navigateFallbackDenylist: [/^\/__\//, /^\/reset\.html/],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          globIgnores: ['**/reset.html'],
          runtimeCaching: [
            {
              // Same-origin static Bible text (public/bible/**, optional ?b=
              // cache-bust). NetworkFirst — NOT CacheFirst — because a chapter's
              // file may not exist yet (Firebase's SPA rewrite would answer a
              // missing file with index.html); going to the network first means
              // that once the real JSON is deployed it's picked up immediately,
              // while the cache still serves it offline. The app's own
              // IndexedDB cache makes repeat reads instant regardless.
              urlPattern: /\/bible\/[A-Z]+\/\d+\/\d+\.json(\?.*)?$/,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'static-bible-text-v2',
                networkTimeoutSeconds: 8,
                expiration: {
                  maxEntries: 6000,
                  maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: /\/devotionals\/[a-z-]+\/\d{2}-\d{2}\.json(\?.*)?$/,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'static-devotional-text-v1',
                networkTimeoutSeconds: 8,
                expiration: {
                  maxEntries: 1200,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              // bible-api.com (public-domain texts + KJV fallback). Cache so a
              // re-read works offline; revalidate in the background when online.
              urlPattern: /^https:\/\/bible-api\.com\/.*/,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'bible-api-cache',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: {
                  maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
                }
              }
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {
                  maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            }
          ]
        }
      })
    ],
    build: {
      target: 'es2022',
      sourcemap: true,
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('firebase')) {
              return 'firebase';
            }
            if (id.includes('framer-motion') || id.includes('motion/react')) {
              return 'motion';
            }
            if (id.includes('lucide-react')) {
              return 'icons';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('date-fns') ||
              id.includes('clsx') ||
              id.includes('tailwind-merge') ||
              id.includes('idb-keyval')
            ) {
              return 'vendor';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
      dedupe: ['react', 'react-dom'],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
