import { getSiteOrigin } from './siteOrigin';

export function normalizeTranscriptId(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';

  if (trimmed.includes('verifyTranscript=') || trimmed.includes('verify=')) {
    try {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://verify.local/${trimmed}`);
      const qVal = parsed.searchParams.get('verifyTranscript') || parsed.searchParams.get('verify');
      if (qVal) {
        return qVal.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      }
    } catch {
      const match = trimmed.match(/(?:verifyTranscript|verify)=([a-zA-Z0-9_-]+)/i);
      if (match?.[1]) {
        return match[1].toUpperCase();
      }
    }
  }

  return trimmed.toUpperCase().replace(/\s+/g, '');
}

export function isTranscriptCredentialId(rawInput: string): boolean {
  const clean = normalizeTranscriptId(rawInput);
  return clean.startsWith('SPT-TRN-');
}

export function buildTranscriptVerifyUrl(verificationId: string): string {
  const cleanId = normalizeTranscriptId(verificationId);
  const origin = getSiteOrigin();
  return `${origin}/?verifyTranscript=${encodeURIComponent(cleanId)}`;
}
