import QRCode from 'qrcode';
import { buildCertificateVerifyUrl, normalizeCertificateId } from './certificateConfig';
import { buildTranscriptVerifyUrl, normalizeTranscriptId } from './transcriptConfig';

const qrCache = new Map<string, string>();

export async function generateQrDataUrlForUrl(
  targetUrl: string,
  options?: {
    darkColor?: string;
    lightColor?: string;
    width?: number;
  }
): Promise<string> {
  const darkColor = options?.darkColor || '#0F172A';
  const lightColor = options?.lightColor || '#FFFFFF';
  const width = options?.width || 320;
  const cacheKey = `${targetUrl}|${darkColor}|${lightColor}|${width}`;

  const cached = qrCache.get(cacheKey);
  if (cached) return cached;

  const dataUrl = await QRCode.toDataURL(targetUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width,
    color: {
      dark: darkColor,
      light: lightColor,
    },
  });

  qrCache.set(cacheKey, dataUrl);
  return dataUrl;
}

export async function generateCertificateQrDataUrl(
  verificationId: string,
  options?: {
    darkColor?: string;
    lightColor?: string;
    width?: number;
  }
): Promise<string> {
  const normalizedId = normalizeCertificateId(verificationId) || 'SPT-PREVIEW';
  const targetUrl = buildCertificateVerifyUrl(normalizedId);
  return generateQrDataUrlForUrl(targetUrl, options);
}

export async function generateTranscriptQrDataUrl(
  verificationId: string,
  options?: {
    darkColor?: string;
    lightColor?: string;
    width?: number;
  }
): Promise<string> {
  const normalizedId = normalizeTranscriptId(verificationId) || 'SPT-TRN-PREVIEW';
  const targetUrl = buildTranscriptVerifyUrl(normalizedId);
  return generateQrDataUrlForUrl(targetUrl, options);
}

