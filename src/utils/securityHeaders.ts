/**
 * Shared Browser Security Headers & Content Security Policy (CSP) definitions
 * Compatible with Cloudflare Workers (worker.ts), Cloudflare Pages (public/_headers),
 * and Express (server.ts).
 */

export function buildContentSecurityPolicy(options: { isDev?: boolean } = {}): string {
  const isDev = Boolean(options.isDev);

  const scriptSrc = isDev
    ? "'self' 'unsafe-inline' 'unsafe-eval' blob: https://www.google.com https://www.gstatic.com https://*.gstatic.com https://apis.google.com https://accounts.google.com https://www.recaptcha.net"
    : "'self' https://www.google.com https://www.gstatic.com https://*.gstatic.com https://apis.google.com https://accounts.google.com https://www.recaptcha.net";

  const connectSrc = [
    "'self'",
    'blob:',
    'data:',
    'https://*.googleapis.com',
    'https://*.gstatic.com',
    'https://*.google.com',
    'https://*.googleusercontent.com',
    'https://apis.google.com',
    'https://accounts.google.com',
    'https://*.firebaseio.com',
    'https://*.firebaseapp.com',
    'https://*.firebasestorage.app',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://firestore.googleapis.com',
    'https://firebaseinstallations.googleapis.com',
    'https://firebaseappcheck.googleapis.com',
    'https://firebasestorage.googleapis.com',
    'https://www.google.com',
    'https://www.recaptcha.net',
    'https://sportech-innovations-final.sportechinnovationsug.workers.dev',
    'https://open.er-api.com',
    'https://cdn.jsdelivr.net',
    'https://latest.currency-api.pages.dev',
    'https://www.youtube.com',
    'https://www.youtube-nocookie.com',
    'https://*.googlevideo.com',
    'https://*.ytimg.com',
    'https://meet.jit.si',
    'wss://*.firebaseio.com',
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
    "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ];

  return directives.join('; ');
}

export const STRICT_PERMISSIONS_POLICY = 'camera=(self), microphone=(self), geolocation=()';
