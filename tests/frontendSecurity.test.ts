import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  isSafeHttpUrl,
  isTrustedVimeoOrigin,
  isTrustedYouTubeOrigin,
  openSafeExternalUrl,
  resolveTrustedEmbedTargetOrigin,
  sanitizeMailtoHref,
  sanitizeSafeHref,
  sanitizeTelHref,
} from '../src/utils/safeHelpers';
import {
  extractYouTubeChannelId,
  extractYouTubeVideoId,
  normalizeExternalStreamUrl,
  resolveExternalStreamSource,
} from '../src/utils/streamEmbed';
import {
  PASSWORD_MAX_LENGTH,
  sanitizeDisplayNameInput,
  scrubSensitiveAuthStorage,
  validateEmailAddress,
  validateStrongPassword,
} from '../src/utils/authSecurity';
import {
  STRICT_PERMISSIONS_POLICY,
  buildContentSecurityPolicy,
} from '../src/utils/securityHeaders';
import { createExpressApp } from '../server';
import { handleWorkerRequest } from '../worker';

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function createMockStorage(initial: Record<string, string>) {
  const store = new Map(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(k: string) {
      return store.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      store.set(k, v);
    },
    removeItem(k: string) {
      store.delete(k);
    },
  } as unknown as Storage;
}

test('A1. XSS URL & HREF sanitizers block active scripts, SVG data URIs, credentials, and control chars', () => {
  assert.equal(isSafeHttpUrl('https://sportech.ug/courses'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000/test'), true);

  // Blocked schemes & injection vectors
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('  JaVaScRiPt:alert(document.cookie)'), false);
  assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('https://user:pass@evil.example/phish'), false);
  assert.equal(isSafeHttpUrl('https://evil.example/\u0000path'), false);

  assert.equal(sanitizeSafeHref('javascript:alert(1)'), undefined);
  assert.equal(sanitizeSafeHref('data:image/svg+xml;base64,PHN2Zz4='), undefined);
  assert.equal(
    sanitizeSafeHref('data:image/svg+xml;base64,PHN2Zz4=', { allowSafeAttachmentDataUri: true }),
    undefined
  );
  assert.equal(
    sanitizeSafeHref('data:application/pdf;base64,JVBERi0xLjQ=', { allowSafeAttachmentDataUri: true }),
    'data:application/pdf;base64,JVBERi0xLjQ='
  );
  assert.equal(sanitizeSafeHref('/courses', { allowRelative: true }), '/courses');
  assert.equal(sanitizeSafeHref('//evil.example/steal', { allowRelative: true }), undefined);

  // Tel & mailto sanitizers
  assert.equal(sanitizeTelHref('+256 700 123 456'), 'tel:+256 700 123 456');
  assert.equal(sanitizeTelHref('javascript:alert(1)'), undefined);
  assert.equal(sanitizeMailtoHref('support@sportech.ug'), 'mailto:support@sportech.ug');
  assert.equal(sanitizeMailtoHref('bad?subject=<script>@x.com'), undefined);

  // Safe external window opening enforces noopener/noreferrer and rejects dangerous URLs
  let capturedArgs: unknown[] | null = null;
  const fakeWindow = {
    open: (...args: unknown[]) => {
      capturedArgs = args;
      return { opener: { dangerous: true } };
    },
  };
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = fakeWindow;
  try {
    assert.equal(openSafeExternalUrl('javascript:alert(1)'), false);
    assert.equal(capturedArgs, null);
    assert.equal(openSafeExternalUrl('https://sportech.ug'), true);
    assert.deepEqual(capturedArgs, ['https://sportech.ug', '_blank', 'noopener,noreferrer']);
  } finally {
    if (prevWin === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  }
});

test('A2. Embed URL parser prevents host-spoofing and active URI injection', () => {
  // Reject host-spoofing paths on attacker domains
  assert.equal(extractYouTubeVideoId('https://evil.com/youtube.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeVideoId('https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(extractYouTubeChannelId('https://evil.com/channel/UC12345678901234567890/live'), null);

  assert.equal(normalizeExternalStreamUrl('javascript:alert(1)'), '');
  assert.equal(normalizeExternalStreamUrl('data:text/html,<script>alert(1)</script>'), '');

  const spoofedVimeo = resolveExternalStreamSource('https://evil.com/vimeo.com/123456');
  assert.notEqual(spoofedVimeo.providerLabel, 'Vimeo Video');
  assert.equal(spoofedVimeo.src.includes('player.vimeo.com'), false);

  const spoofedSpotify = resolveExternalStreamSource('https://evil.com/open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk');
  assert.notEqual(spoofedSpotify.providerLabel, 'Spotify Podcast');

  const validYt = resolveExternalStreamSource('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(validYt.kind, 'iframe');
  assert.equal(validYt.isYouTube, true);
  assert.ok(validYt.src.startsWith('https://www.youtube.com/embed/dQw4w9WgXcQ'));
});

test('A3. postMessage iframe controls enforce exact player origins and zero wildcard targets', () => {
  assert.equal(isTrustedYouTubeOrigin('https://www.youtube.com'), true);
  assert.equal(isTrustedYouTubeOrigin('https://www.youtube-nocookie.com'), true);
  assert.equal(isTrustedYouTubeOrigin('https://youtube.com.evil.com'), false);
  assert.equal(isTrustedYouTubeOrigin('http://www.youtube.com'), false);

  assert.equal(isTrustedVimeoOrigin('https://player.vimeo.com'), true);
  assert.equal(isTrustedVimeoOrigin('https://vimeo.com.evil.com'), false);

  assert.equal(
    resolveTrustedEmbedTargetOrigin('https://www.youtube.com/embed/dQw4w9WgXcQ?enablejsapi=1'),
    'https://www.youtube.com'
  );
  assert.equal(
    resolveTrustedEmbedTargetOrigin('https://player.vimeo.com/video/123456'),
    'https://player.vimeo.com'
  );
  assert.equal(resolveTrustedEmbedTargetOrigin('https://evil.example/embed'), null);

  const embedFiles = [
    'src/components/education/StudyMaterialModal.tsx',
    'src/components/education/InAppMediaViewerModal.tsx',
    'src/components/live/LiveLectureClassroomModal.tsx',
  ];
  for (const file of embedFiles) {
    const content = readWorkspaceFile(file);
    assert.equal(content.includes("postMessage(") && content.includes("'*'"), false, `${file} must not use postMessage wildcard '*'`);
    assert.equal(content.includes('.origin.includes('), false, `${file} must not use substring .origin.includes() checks`);
  }

  const dangerousDomHits = [
    'src/pages/SportechInnovationsPage.tsx',
    'src/components/innovations/CompanyPortalView.tsx',
    'src/components/shop/ShopTopBanner.tsx',
  ];
  for (const file of dangerousDomHits) {
    const content = readWorkspaceFile(file);
    assert.equal(content.includes('dangerouslySetInnerHTML'), false, `${file} must not contain dangerouslySetInnerHTML`);
    assert.equal(/\bwindow\.open\s*\(/.test(content), false, `${file} must use openSafeExternalUrl instead of raw window.open`);
  }
});

test('B. Input validation bounds & maxLength protections are enforced across auth and enquiry forms', () => {
  assert.equal(validateEmailAddress('learner@sportech.ug').valid, true);
  assert.equal(validateEmailAddress('bad<script>@sportech.ug').valid, false);
  assert.equal(validateEmailAddress('a'.repeat(115) + '@x.com').valid, false);

  const nameRes = sanitizeDisplayNameInput('  Jane\u0000 <Doe>  ');
  assert.equal(nameRes.valid, true);
  assert.equal(nameRes.cleaned, 'Jane Doe');

  assert.equal(PASSWORD_MAX_LENGTH, 128);
  assert.equal(validateStrongPassword('A'.repeat(129) + 'a1!').valid, false);

  const authModal = readWorkspaceFile('src/components/AuthModal.tsx');
  assert.ok(authModal.includes('maxLength={80}'));
  assert.ok(authModal.includes('maxLength={120}'));
  assert.ok(authModal.includes('maxLength={PASSWORD_MAX_LENGTH}'));

  const enquiryModal = readWorkspaceFile('src/components/EnquiryModal.tsx');
  assert.ok(enquiryModal.includes('validateEmailAddress'));
  assert.ok(enquiryModal.includes('maxLength={2500}'));
});

test('D & F. Browser storage hygiene & log redaction remove PII and sensitive raw exceptions', () => {
  const localMock = createMockStorage({
    sportech_user_profile_u1: '{"email":"user@sportech.ug"}',
    sportech_shop_local_orders_v1: '[{"customerPhone":"+256700"}]',
    sportech_educators_cache: '[{"email":"ed@sportech.ug"}]',
    sportech_submissions_cache: '[{"studentEmail":"s@sportech.ug"}]',
    sportech_materials_cache: '[]',
    sportech_error_reports_cache: '[]',
    sportech_pending_error_reports_queue: '[]',
    sportech_admin_platform: 'hub',
    sportech_yt_studio_channel_url: 'https://youtube.com/@test',
    sportech_theme_preference: 'dark',
  });
  const sessionMock = createMockStorage({
    sportech_user_profile_u1: '{"uid":"u1"}',
  });

  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { localStorage: localMock, sessionStorage: sessionMock };
  try {
    const removed = scrubSensitiveAuthStorage('u1');
    assert.equal(removed, 10);
    assert.equal(localMock.getItem('sportech_shop_local_orders_v1'), null);
    assert.equal(localMock.getItem('sportech_educators_cache'), null);
    assert.equal(localMock.getItem('sportech_submissions_cache'), null);
    assert.equal(localMock.getItem('sportech_admin_platform'), null);
    assert.equal(localMock.getItem('sportech_theme_preference'), 'dark');
  } finally {
    if (prevWin === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  }

  // Verify services no longer persist orders/educators/submissions into localStorage
  const shopService = readWorkspaceFile('src/services/shop/shopProductsService.ts');
  assert.equal(shopService.includes('safeStorageSet(LOCAL_ORDERS_KEY'), false);

  const eduService = readWorkspaceFile('src/services/educationService.ts');
  assert.equal(eduService.includes("safeStorageSet('sportech_educators_cache'"), false);
  assert.equal(eduService.includes("safeStorageSet('sportech_submissions_cache'"), false);

  // Verify errorReportService omits userEmail and redacts Bearer tokens in local cache helper
  const errorSvc = readWorkspaceFile('src/services/errorReportService.ts');
  assert.ok(errorSvc.includes('Bearer [redacted]'));
  assert.ok(errorSvc.includes('userEmail: _omittedEmail'));

  // Verify AuthContext does not dump raw auth error messages or objects to console
  const authCtx = readWorkspaceFile('src/context/AuthContext.tsx');
  assert.equal(/console\.(?:warn|error|log)\([^)]*authErr\?\.message/.test(authCtx), false);
});

test('C. Browser security headers & CSP enforce strict policies across Express, Worker, and static _headers', async () => {
  const prodCsp = buildContentSecurityPolicy({ isDev: false });
  assert.ok(prodCsp.includes("object-src 'none'"));
  assert.ok(prodCsp.includes("base-uri 'self'"));
  assert.ok(prodCsp.includes("form-action 'self'"));
  assert.ok(prodCsp.includes("frame-ancestors 'self';"), 'only the site itself may embed it (task 9.5)');
  assert.equal(prodCsp.includes('aistudio'), false);
  assert.ok(prodCsp.includes('upgrade-insecure-requests'));

  const scriptDirective = prodCsp.split(';').find((d) => d.trim().startsWith('script-src')) || '';
  assert.equal(scriptDirective.includes("'unsafe-inline'"), false);
  assert.equal(scriptDirective.includes("'unsafe-eval'"), false);
  assert.ok(prodCsp.includes("frame-src 'self' data: blob: https:"));
  assert.ok(prodCsp.includes('https://open.er-api.com'));
  assert.ok(prodCsp.includes('https://*.supabase.co'));
  assert.equal(/firebase|identitytoolkit|securetoken|apis\.google\.com|recaptcha/.test(prodCsp), false, 'no Firebase or Google sign-in hosts (task 9.5)');
  assert.equal(scriptDirective.trim(), "script-src 'self'");

  // Verify CSP violation handler does not pop up blocking "Media Link Blocked" modals on button clicks
  const runtimeMonitorSrc = readWorkspaceFile('src/utils/runtimeMonitor.ts');
  assert.equal(runtimeMonitorSrc.includes('Media Link Blocked'), false);
  assert.equal(runtimeMonitorSrc.includes('MEDIA LINK BLOCKED'), false);

  // Verify static public/_headers matches exact production CSP
  const staticHeaders = readWorkspaceFile('public/_headers');
  assert.ok(staticHeaders.includes(`Content-Security-Policy: ${prodCsp}`));
  assert.ok(staticHeaders.includes(`Permissions-Policy: ${STRICT_PERMISSIONS_POLICY}`));
  assert.ok(staticHeaders.includes('Strict-Transport-Security: max-age=31536000; includeSubDomains; preload'));

  // Verify Express middleware attaches CSP + security headers on responses
  const app = createExpressApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/youtube-live-status`);
    assert.equal(res.status, 401);
    assert.ok((res.headers.get('content-security-policy') || '').includes("object-src 'none'"));
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('permissions-policy'), STRICT_PERMISSIONS_POLICY);
    assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
    assert.equal(res.headers.get('x-powered-by'), null);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // Verify Cloudflare Worker HTML & API responses attach matching security headers
  const workerRes = await handleWorkerRequest(
    new Request('https://sportech.ug/', { method: 'GET' }),
    {
      ASSETS: {
        fetch: async () =>
          new Response('<!doctype html><html><body>OK</body></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          }),
      },
    }
  );
  assert.equal(workerRes.status, 200);
  assert.equal(workerRes.headers.get('content-security-policy'), prodCsp);
  assert.equal(workerRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(workerRes.headers.get('permissions-policy'), STRICT_PERMISSIONS_POLICY);
  assert.equal(
    workerRes.headers.get('strict-transport-security'),
    'max-age=31536000; includeSubDomains; preload'
  );
});
