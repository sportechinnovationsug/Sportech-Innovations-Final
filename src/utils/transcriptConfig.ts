import { getSiteOrigin } from './siteOrigin';

export const TRANSCRIPT_GRADING_LEGEND = [
  { grade: 'A', range: '85–100%', points: '4.00', label: 'Distinction' },
  { grade: 'B', range: '70–84%', points: '3.00', label: 'Merit / Honours' },
  { grade: 'C', range: '55–69%', points: '2.00', label: 'Credit' },
  { grade: 'D', range: '40–54%', points: '1.00', label: 'Pass' },
  { grade: 'F', range: '0–39%', points: '0.00', label: 'Below Standard' },
  { grade: 'P', range: 'Ungraded', points: '—', label: 'Module Completed (Credit)' },
];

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
