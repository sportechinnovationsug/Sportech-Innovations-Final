import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {syncSoftwareUserGuide} from './scripts/generate-manual.mjs';
import {buildServerMonitorUrl, probeYouTubeLiveStatus} from './src/utils/youtubeLiveProbe.ts';
import {EndpointRateLimiter, sanitizeLogText} from './src/utils/serverAuthGuard.ts';
import {validateApiOriginAndCsrf, verifyFirebaseIdToken} from './src/utils/backendSecurity.ts';

function autoSyncSoftwareManualPlugin() {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const shouldIgnore = (filePath: string) => {
    const normalized = filePath.replace(/\\/g, '/');
    return (
      normalized.endsWith('/SOFTWARE_USER_GUIDE.md') ||
      normalized.includes('/src/generated/') ||
      normalized.endsWith('/.manual-snapshot.json') ||
      normalized.endsWith('/.manual-changelog.json') ||
      normalized.includes('/node_modules/') ||
      normalized.includes('/dist/')
    );
  };

  return {
    name: 'auto-sync-software-manual',
    buildStart() {
      syncSoftwareUserGuide(process.cwd());
    },
    configureServer(server: any) {
      syncSoftwareUserGuide(process.cwd());
      if (server?.watcher) {
        const triggerSync = (filePath: string) => {
          if (!filePath || shouldIgnore(filePath)) return;
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            try {
              syncSoftwareUserGuide(process.cwd());
            } catch (err) {
              console.warn('Auto manual sync skipped:', err);
            }
          }, 250);
        };
        server.watcher.on('add', triggerSync);
        server.watcher.on('change', triggerSync);
        server.watcher.on('unlink', triggerSync);
      }
    },
  };
}

function youtubeLiveProbeMiddlewarePlugin() {
  const viteLimiter = new EndpointRateLimiter();
  const attachMiddleware = (middlewares: any) => {
    middlewares.use('/api/youtube-live-status', async (req: any, res: any) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const host = String(req.headers?.host || 'localhost:3000');
      const reqOrigin = `http://${host}`;
      const originCheck = validateApiOriginAndCsrf({
        method: req.method || 'GET',
        headers: req.headers || {},
        requestOrigin: reqOrigin,
        requireJsonOnMutation: false,
      });
      if (!originCheck.ok) {
        res.statusCode = originCheck.status;
        res.end(JSON.stringify({ ok: false, error: originCheck.error }));
        return;
      }

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET, OPTIONS');
        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
        return;
      }

      const clientIp = sanitizeLogText(req.socket?.remoteAddress || 'localhost', 64) || 'localhost';
      const rate = viteLimiter.check({
        ip: clientIp,
        route: 'vite-youtube-live-status',
        limit: 25,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(Math.max(1, rate.retryAfterSeconds)));
        res.statusCode = 429;
        res.end(JSON.stringify({ ok: false, status: 'error', isLiveNow: false, isUpcoming: false, error: 'Too many live status requests. Please wait briefly.' }));
        return;
      }

      const tokenRes = await verifyFirebaseIdToken(req.headers || {});
      if (!tokenRes.valid) {
        res.statusCode = 401;
        res.end(JSON.stringify({ ok: false, status: 'error', isLiveNow: false, isUpcoming: false, error: tokenRes.error }));
        return;
      }

      try {
        const parsed = new URL(req.url || '', 'http://localhost');
        const targetUrl = (parsed.searchParams.get('url') || '').trim();
        if (!targetUrl) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: 'Missing ?url= query parameter.',
            })
          );
          return;
        }
        if (targetUrl.length > 512 || !buildServerMonitorUrl(targetUrl)) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: 'Provide a valid HTTPS YouTube Channel URL (@handle, channel/UC...) or YouTube Live URL.',
            })
          );
          return;
        }
        const probeResult = await probeYouTubeLiveStatus(targetUrl);
        res.statusCode = 200;
        res.end(JSON.stringify(probeResult));
      } catch {
        res.statusCode = 500;
        res.end(
          JSON.stringify({
            ok: false,
            status: 'error',
            isLiveNow: false,
            isUpcoming: false,
            error: 'Unable to probe YouTube live status.',
          })
        );
      }
    });
  };

  return {
    name: 'youtube-live-probe-middleware',
    configureServer(server: any) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server: any) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), autoSyncSoftwareManualPlugin(), youtubeLiveProbeMiddlewarePlugin()],
    resolve: {
      alias: {
        '@': path.resolve('.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 3000,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-firebase',
                test: /node_modules[\\/](firebase|@firebase)[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-pdf',
                test: /node_modules[\\/](jspdf|html2canvas|dompurify|canvg)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-ui',
                test: /node_modules[\\/](lucide-react|motion|framer-motion)[\\/]/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
