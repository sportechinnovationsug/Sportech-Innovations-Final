/**
 * Shared Browser Security Headers & Content Security Policy (CSP) definitions
 * Compatible with Cloudflare Workers (worker.ts), Cloudflare Pages (public/_headers),
 * and Express (server.ts).
 */

export function buildContentSecurityPolicy(options: { isDev?: boolean } = {}): string {
  const isDev = Boolean(options.isDev);

  // Task 9.5: the site runs on Supabase, so the old Firebase and Google sign-in
  // hosts are no longer allowed. Google sign-in (when switched on) goes through
  // Supabase by full-page redirect, which this policy does not restrict.
  const scriptSrc = isDev ? "'self' 'unsafe-inline' 'unsafe-eval' blob:" : "'self'";

  const connectSrc = [
    "'self'",
    'blob:',
    'data:',
    'https://sportech-innovations-final.sportechinnovationsug.workers.dev',
    // Currency rates for prices shown in other currencies.
    'https://open.er-api.com',
    'https://cdn.jsdelivr.net',
    'https://latest.currency-api.pages.dev',
    // Podcast video and live lectures.
    'https://www.youtube.com',
    'https://www.youtube-nocookie.com',
    'https://*.googlevideo.com',
    'https://*.ytimg.com',
    'https://meet.jit.si',
    'wss://meet.jit.si',
    // Supabase backend (hosted projects: data API, auth, storage, realtime).
    'https://*.supabase.co',
    'wss://*.supabase.co',
    ...(isDev ? ['ws:', 'wss:', 'http://127.0.0.1:54321', 'http://localhost:54321'] : []),
  ].join(' ');

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: data: https:",
    `connect-src ${connectSrc}`,
    "frame-src 'self' data: blob: https:",
    "worker-src 'self' blob:",
    "frame-ancestors 'self'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ];

  return directives.join('; ');
}

export const STRICT_PERMISSIONS_POLICY = 'camera=(self), microphone=(self), geolocation=()';
