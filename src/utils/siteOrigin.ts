/**
 * Public address of the site, used for certificate/transcript verification
 * links, QR codes and share cards.
 *
 * In the browser the page's own address is used, so links always point to
 * the site the visitor is on. PUBLIC_SITE_ORIGIN is the fallback when there
 * is no page (e.g. tests or server-side code). Change it here when the site
 * moves to its own domain.
 */
export const PUBLIC_SITE_ORIGIN =
  'https://sportech-innovations-final.sportechinnovationsug.workers.dev';

export function getSiteOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return PUBLIC_SITE_ORIGIN;
}

/** Host shown on share cards, e.g. "sportech-innovations-final.….workers.dev". */
export function getSiteHostLabel(path = ''): string {
  return new URL(getSiteOrigin()).host + path;
}
