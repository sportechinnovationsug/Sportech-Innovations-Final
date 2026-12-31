import { getSiteOrigin } from './siteOrigin';
import { GRADES, PASS_MARK } from './gradeScale';

export const TRANSCRIPT_GRADING_LEGEND = [
  ...GRADES.map((g) => ({ grade: g.grade as string, range: g.grade === 'F' ? `below ${PASS_MARK}%` : `${g.from}–${g.to}%`, points: g.points.toFixed(1), label: g.meaning })),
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
