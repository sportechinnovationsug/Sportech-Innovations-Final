import { certificateSubcategory } from './educationLevels';
import { jsPDF } from 'jspdf';
import { Course, IssuedCertificate } from '../types';
import {
  BrandingConfig,
  ServiceBranding,
  clampLogoOffset,
  clampLogoScale,
} from './branding';
import {
  buildCertificateVerificationId,
  buildCertificateVerifyUrl,
  certificateWords,
  formatSportDisciplineLabel,
  resolveCertificateBranding,
} from './certificateConfig';
import { generateCertificateQrDataUrl } from './qrCodeHelper';
import { safeFormatDate } from './safeHelpers';

export interface CertificateAwardPdfInput {
  module?: Pick<IssuedCertificate, 'moduleTitle' | 'moduleCode' | 'moduleTerm'> | null;
  course: Course;
  recipientName: string;
  recipientEmail?: string;
  userId: string;
  completedUnitsCount?: number;
  totalUnitsCount?: number;
  approvedScorePercent?: number | null;
  approvedGradeLetter?: string | null;
  issuedAtIso?: string;
  brandingOverride?: BrandingConfig;
  verificationIdOverride?: string;
  registryStatus?: 'active' | 'revoked';
  securityFingerprint?: string;
  isPreviewSample?: boolean;
}

function sanitizePdfText(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '|')
    .replace(/·/g, '|')
    .replace(/›/g, '>')
    .replace(/—/g, '-')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => {
      reject(new Error('Image load timeout'));
    }, 6000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Failed to load logo image'));
    };
    img.src = src;
  });
}

async function renderCircularLogoToPngDataUrl(
  branding: ServiceBranding,
  ringStartHex: string,
  ringEndHex: string
): Promise<string | null> {
  try {
    const src = branding.logoUrl?.trim();
    if (!src) return null;

    const img = await loadImageElement(src);
    const size = 360;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = size / 2 - 4;
    const innerRadius = outerRadius - 10;

    // Subtle elevation halo & gradient circular border
    const grad = ctx.createLinearGradient(0, size, size, 0);
    grad.addColorStop(0, ringStartHex);
    grad.addColorStop(0.55, '#38BDF8');
    grad.addColorStop(1, ringEndHex);

    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner white disc
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    const fit = branding.objectFit || 'contain';
    const scale = clampLogoScale(branding.logoScale, 1);
    const offsetX = clampLogoOffset(branding.offsetX, 0);
    const offsetY = clampLogoOffset(branding.offsetY, 0);

    const iw = img.naturalWidth || size;
    const ih = img.naturalHeight || size;
    const pad = fit === 'contain' ? Math.round(innerRadius * 0.18) : 0;
    const box = innerRadius * 2 - pad * 2;

    let drawW = box;
    let drawH = box;

    if (fit === 'contain') {
      const ratio = Math.min(box / iw, box / ih);
      drawW = iw * ratio;
      drawH = ih * ratio;
    } else if (fit === 'cover') {
      const ratio = Math.max(box / iw, box / ih);
      drawW = iw * ratio;
      drawH = ih * ratio;
    } else {
      drawW = box;
      drawH = box;
    }

    drawW *= scale;
    drawH *= scale;
    const shiftX = (offsetX / 100) * box;
    const shiftY = (offsetY / 100) * box;

    ctx.drawImage(img, cx - drawW / 2 + shiftX, cy - drawH / 2 + shiftY, drawW, drawH);
    ctx.restore();

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function drawSignatureFlourish(
  doc: jsPDF,
  cx: number,
  y: number,
  strokeRgb: [number, number, number],
  variant: 'left' | 'right'
) {
  doc.setDrawColor(strokeRgb[0], strokeRgb[1], strokeRgb[2]);
  doc.setLineWidth(0.45);

  if (variant === 'left') {
    doc.line(cx - 18, y + 1, cx - 10, y - 5);
    doc.line(cx - 10, y - 5, cx - 6, y + 2);
    doc.line(cx - 6, y + 2, cx + 4, y - 4);
    doc.line(cx + 4, y - 4, cx + 10, y + 1);
    doc.line(cx + 10, y + 1, cx + 22, y - 1);
  } else {
    doc.line(cx - 20, y, cx - 12, y - 4.5);
    doc.line(cx - 12, y - 4.5, cx - 4, y + 2.5);
    doc.line(cx - 4, y + 2.5, cx + 5, y - 5);
    doc.line(cx + 5, y - 5, cx + 13, y + 1.5);
    doc.line(cx + 13, y + 1.5, cx + 21, y - 1.5);
  }
}

function drawCornerOrnament(
  doc: jsPDF,
  x: number,
  y: number,
  dx: number,
  dy: number,
  goldRgb: [number, number, number],
  navyRgb: [number, number, number]
) {
  doc.setDrawColor(goldRgb[0], goldRgb[1], goldRgb[2]);
  doc.setLineWidth(0.55);
  doc.line(x, y, x + dx * 12, y);
  doc.line(x, y, x, y + dy * 12);

  doc.setDrawColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.setLineWidth(0.45);
  doc.line(x + dx * 2.5, y + dy * 2.5, x + dx * 9.5, y + dy * 2.5);
  doc.line(x + dx * 2.5, y + dy * 2.5, x + dx * 2.5, y + dy * 9.5);

  doc.setFillColor(goldRgb[0], goldRgb[1], goldRgb[2]);
  doc.circle(x + dx * 2.5, y + dy * 2.5, 0.9, 'F');
}

export async function downloadCertificateAwardPdf(
  input: CertificateAwardPdfInput
): Promise<void> {
  const {
    course,
    recipientName,
    userId,
    completedUnitsCount,
    totalUnitsCount,
    approvedScorePercent,
    approvedGradeLetter,
    issuedAtIso,
    brandingOverride,
    verificationIdOverride,
    registryStatus,
    securityFingerprint,
    isPreviewSample = false,
  } = input;

  const verificationId =
    verificationIdOverride || buildCertificateVerificationId(course.serviceId, userId, course.id);
  const verifyUrl = buildCertificateVerifyUrl(verificationId);

  const resolved = resolveCertificateBranding(course.serviceId, brandingOverride);
  const { global: globalBrand, academy: academyBrand, theme, globalDisplayName, academyDisplayName } =
    resolved;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const W = 297;
  const H = 210;
  const navyRgb: [number, number, number] = [15, 23, 42];
  const slateRgb: [number, number, number] = [71, 85, 105];
  const mutedRgb: [number, number, number] = [100, 116, 139];

  const words = certificateWords(theme, course.title, input.module);

  // 1. Archival Cream Parchment Canvas
  doc.setFillColor(252, 251, 247);
  doc.rect(0, 0, W, H, 'F');

  // Subtle top & bottom academy accent header ribbons inside border
  doc.setFillColor(theme.tintBgRgb[0], theme.tintBgRgb[1], theme.tintBgRgb[2]);
  doc.rect(12, 12, W - 24, 34, 'F');

  // 2. Architectural Double Frame + Corner Filigree
  doc.setDrawColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.setLineWidth(1.4);
  doc.rect(8, 8, W - 16, H - 16, 'S');

  doc.setDrawColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
  doc.setLineWidth(0.5);
  doc.rect(11, 11, W - 22, H - 22, 'S');

  doc.setDrawColor(theme.accentRgb[0], theme.accentRgb[1], theme.accentRgb[2]);
  doc.setLineWidth(0.25);
  doc.rect(12.8, 12.8, W - 25.6, H - 25.6, 'S');

  drawCornerOrnament(doc, 14, 14, 1, 1, theme.goldRgb, navyRgb);
  drawCornerOrnament(doc, W - 14, 14, -1, 1, theme.goldRgb, navyRgb);
  drawCornerOrnament(doc, 14, H - 14, 1, -1, theme.goldRgb, navyRgb);
  drawCornerOrnament(doc, W - 14, H - 14, -1, -1, theme.goldRgb, navyRgb);

  // 3. Dual-Crest Masthead & Verification QR Generation
  const [globalPng, academyPng, qrDataUrl] = await Promise.all([
    renderCircularLogoToPngDataUrl(globalBrand, '#1D4ED8', '#DC2626'),
    renderCircularLogoToPngDataUrl(academyBrand, theme.accentHex, '#B4832C'),
    generateCertificateQrDataUrl(verificationId, { width: 320 }).catch(() => null),
  ]);

  const crestSize = 23;
  const leftCrestCenterX = 36;
  const rightCrestCenterX = W - 36;
  const crestY = 15.5;

  // Left Crest (General Institution - Sportech Education)
  if (globalPng) {
    doc.addImage(globalPng, 'PNG', leftCrestCenterX - crestSize / 2, crestY, crestSize, crestSize);
  } else {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(theme.accentRgb[0], theme.accentRgb[1], theme.accentRgb[2]);
    doc.circle(leftCrestCenterX, crestY + crestSize / 2, crestSize / 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
    doc.text('SE', leftCrestCenterX, crestY + crestSize / 2 + 2.5, { align: 'center' });
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.text(sanitizePdfText(globalDisplayName).toUpperCase(), leftCrestCenterX, 41.5, {
    align: 'center',
    maxWidth: 46,
  });
  doc.setFont('times', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(185, 28, 28);
  doc.text(sanitizePdfText(globalBrand.slogan).slice(0, 48), leftCrestCenterX, 44.8, {
    align: 'center',
    maxWidth: 48,
  });

  // Right Crest (Course Academy App Logo)
  if (academyPng) {
    doc.addImage(academyPng, 'PNG', rightCrestCenterX - crestSize / 2, crestY, crestSize, crestSize);
  } else {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
    doc.circle(rightCrestCenterX, crestY + crestSize / 2, crestSize / 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(theme.accentRgb[0], theme.accentRgb[1], theme.accentRgb[2]);
    doc.text(theme.shortCode, rightCrestCenterX, crestY + crestSize / 2 + 2.5, { align: 'center' });
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(theme.accentDarkRgb[0], theme.accentDarkRgb[1], theme.accentDarkRgb[2]);
  doc.text(sanitizePdfText(academyDisplayName).toUpperCase(), rightCrestCenterX, 41.5, {
    align: 'center',
    maxWidth: 46,
  });
  doc.setFont('times', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(185, 28, 28);
  doc.text(sanitizePdfText(academyBrand.slogan).slice(0, 48), rightCrestCenterX, 44.8, {
    align: 'center',
    maxWidth: 48,
  });

  // Center Masthead Institution & Faculty Declaration
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
  doc.text('SPORTECH INNOVATIONS  |  KAMPALA, UGANDA', W / 2, 21.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.text(sanitizePdfText(globalDisplayName).toUpperCase(), W / 2, 27.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(theme.accentRgb[0], theme.accentRgb[1], theme.accentRgb[2]);
  doc.text(sanitizePdfText(theme.academyDefaultName), W / 2, 33.4, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(slateRgb[0], slateRgb[1], slateRgb[2]);
  doc.text(sanitizePdfText(theme.facultyTitle), W / 2, 38.6, { align: 'center', maxWidth: 145 });

  // Horizontal Masthead Rule
  doc.setDrawColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
  doc.setLineWidth(0.4);
  doc.line(22, 47.5, W - 22, 47.5);

  // 4. Certificate Title & Credential Classification
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(theme.accentRgb[0], theme.accentRgb[1], theme.accentRgb[2]);
  doc.text(sanitizePdfText(theme.credentialClassification).toUpperCase(), W / 2, 56, {
    align: 'center',
  });

  doc.setFont('times', 'bold');
  doc.setFontSize(26.5);
  doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.text(sanitizePdfText(words.heading).toUpperCase(), W / 2, 66.5, { align: 'center' });

  // Decorative Gold Hairline Flanking Diamond
  doc.setDrawColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
  doc.setLineWidth(0.45);
  doc.line(W / 2 - 48, 70.5, W / 2 - 6, 70.5);
  doc.line(W / 2 + 6, 70.5, W / 2 + 48, 70.5);
  doc.setFillColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
  doc.circle(W / 2, 70.5, 1.1, 'F');

  // 5. Conferral Prose & Honoree Name
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(slateRgb[0], slateRgb[1], slateRgb[2]);
  doc.text('This is to proudly certify that', W / 2, 79.5, { align: 'center' });

  const displayRecipient = sanitizePdfText(recipientName || 'Sportech Scholar');
  const nameFontSize = displayRecipient.length > 34 ? 22 : displayRecipient.length > 24 ? 25 : 28;
  doc.setFont('times', 'bolditalic');
  doc.setFontSize(nameFontSize);
  doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.text(displayRecipient, W / 2, 92.5, { align: 'center', maxWidth: 230 });

  // Elegant underline under Recipient Name
  doc.setDrawColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
  doc.setLineWidth(0.5);
  doc.line(W / 2 - 68, 96.5, W / 2 + 68, 96.5);

  // 6. Course Fulfillment & Course Citation Matching Exact Course & Academy
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(slateRgb[0], slateRgb[1], slateRgb[2]);
  doc.text(
    words.statement,
    W / 2,
    104.5,
    { align: 'center', maxWidth: 225 }
  );

  const courseTitleText = sanitizePdfText(words.title);
  const titleLines = doc.splitTextToSize(courseTitleText, 215);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleLines.length > 1 ? 14 : 15.5);
  doc.setTextColor(theme.accentDarkRgb[0], theme.accentDarkRgb[1], theme.accentDarkRgb[2]);
  titleLines.slice(0, 2).forEach((ln: string, idx: number) => {
    doc.text(ln, W / 2, 114 + idx * 6.5, { align: 'center' });
  });

  let metaStartY = titleLines.length > 1 ? 126.5 : 122.5;
  if (words.partOf) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(slateRgb[0], slateRgb[1], slateRgb[2]);
    const partLines: string[] = words.partOf.split('\n').flatMap((line) => doc.splitTextToSize(sanitizePdfText(line), 225) as string[]).slice(0, 3);
    partLines.forEach((ln, i) => doc.text(ln, W / 2, metaStartY - 1.5 + i * 4.4, { align: 'center' }));
    metaStartY += 4.5 + (partLines.length - 1) * 4.4;
  }
  const sportLabel = formatSportDisciplineLabel(course.sportId);
  const categoryLine = certificateSubcategory(course)
    ? `${course.category} > ${course.subcategory}`
    : course.category;

  const metaParts: string[] = [
    theme.academyDefaultName,
    categoryLine,
    sportLabel ? `Sport: ${sportLabel}` : '',
    course.level ? `Level: ${course.level}` : '',
    course.duration && !words.partOf ? `Duration: ${course.duration}` : '',
  ].filter(Boolean);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(slateRgb[0], slateRgb[1], slateRgb[2]);
  doc.text(sanitizePdfText(metaParts.join('  |  ')), W / 2, metaStartY, {
    align: 'center',
    maxWidth: 240,
  });

  // Academic Performance / Units Completed Subline
  const recordParts: string[] = [];
  if (typeof completedUnitsCount === 'number' && typeof totalUnitsCount === 'number' && totalUnitsCount > 0) {
    recordParts.push(`Parts completed: ${completedUnitsCount} of ${totalUnitsCount}`);
  }
  if (!words.partOf && (course.year || course.semester)) {
    recordParts.push([course.year, course.semester].filter(Boolean).join(' '));
  }
  if (typeof approvedScorePercent === 'number' && Number.isFinite(approvedScorePercent)) {
    recordParts.push(
      approvedGradeLetter
        ? `Approved Standing: ${approvedScorePercent}% (Grade ${approvedGradeLetter})`
        : `Approved Standing: ${approvedScorePercent}%`
    );
  }
  if (recordParts.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(theme.accentRgb[0], theme.accentRgb[1], theme.accentRgb[2]);
    doc.text(sanitizePdfText(recordParts.join('  |  ')), W / 2, metaStartY + 5.5, {
      align: 'center',
      maxWidth: 235,
    });
  }

  // 7. Signatures & Center Embossed Seal
  const sigLineY = 157;
  const leftSigX = 64;
  const rightSigX = W - 64;

  // Left Signature: Course Instructor / Faculty Lead
  drawSignatureFlourish(doc, leftSigX, sigLineY - 5, navyRgb, 'left');
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(leftSigX - 34, sigLineY, leftSigX + 34, sigLineY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.text(sanitizePdfText(course.instructorName || 'Sportech Academic Faculty'), leftSigX, sigLineY + 4.8, {
    align: 'center',
    maxWidth: 74,
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
  doc.text(
    sanitizePdfText(course.instructorRole || `Lead Instructor, ${theme.academyDefaultName}`),
    leftSigX,
    sigLineY + 9,
    { align: 'center', maxWidth: 74 }
  );

  // Right Signature: Academic Registrar / Sportech Education Director
  drawSignatureFlourish(doc, rightSigX, sigLineY - 5, navyRgb, 'right');
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(rightSigX - 34, sigLineY, rightSigX + 34, sigLineY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.text('Office of the Academic Registrar', rightSigX, sigLineY + 4.8, {
    align: 'center',
    maxWidth: 74,
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
  doc.text(sanitizePdfText(`${globalDisplayName} | Kampala, Uganda`), rightSigX, sigLineY + 9, {
    align: 'center',
    maxWidth: 74,
  });

  // Center Gold & Academy Embossed Seal
  const sealX = W / 2;
  const sealY = 152;
  // Ribbon tails
  doc.setFillColor(theme.accentRgb[0], theme.accentRgb[1], theme.accentRgb[2]);
  doc.triangle(sealX - 7, sealY + 7, sealX - 11, sealY + 17, sealX - 3, sealY + 14, 'F');
  doc.triangle(sealX + 7, sealY + 7, sealX + 11, sealY + 17, sealX + 3, sealY + 14, 'F');

  doc.setFillColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
  doc.circle(sealX, sealY, 11.6, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.45);
  doc.circle(sealX, sealY, 9.6, 'S');
  doc.setFillColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.circle(sealX, sealY, 7.8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(253, 230, 138);
  doc.text('VERIFIED', sealX, sealY - 2, { align: 'center' });
  doc.setFontSize(6.6);
  doc.setTextColor(255, 255, 255);
  doc.text(theme.shortCode, sealX, sealY + 1.8, { align: 'center' });
  doc.setFontSize(4.4);
  doc.setTextColor(203, 213, 225);
  doc.text('SPORTECH', sealX, sealY + 4.8, { align: 'center' });

  // 8. Quiet Archival Verification Ledger Bar + Scannable QR Code at Bottom
  const formattedIssueDate = safeFormatDate(
    issuedAtIso || new Date(),
    'en-GB',
    new Date().toLocaleDateString('en-GB')
  );

  const ledgerRightEdge = qrDataUrl ? 243 : W - 22;

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(22, 173.5, ledgerRightEdge, 173.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
  doc.text(`Certificate ID: ${verificationId}`, 22, 178.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(slateRgb[0], slateRgb[1], slateRgb[2]);
  doc.text(`Conferred: ${formattedIssueDate}`, ledgerRightEdge, 178.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
  const securityLine = securityFingerprint
    ? `Verify online: ${verifyUrl}  |  Checksum: ${securityFingerprint}`
    : `Verify online: ${verifyUrl}`;
  doc.text(sanitizePdfText(securityLine), 22, 183.2, { maxWidth: ledgerRightEdge - 24 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
  doc.text(sanitizePdfText(theme.credentialNote), 22, 188.5, {
    maxWidth: ledgerRightEdge - 24,
  });

  // Scannable QR Verification Card (Bottom-Right inside filigree clearance)
  if (qrDataUrl) {
    const qrBoxX = 248.5;
    const qrBoxY = 172.5;
    const qrBoxSize = 18.5;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(theme.goldRgb[0], theme.goldRgb[1], theme.goldRgb[2]);
    doc.setLineWidth(0.45);
    doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 1.2, 1.2, 'FD');

    doc.addImage(qrDataUrl, 'PNG', qrBoxX + 1, qrBoxY + 1, qrBoxSize - 2, qrBoxSize - 2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.2);
    doc.setTextColor(navyRgb[0], navyRgb[1], navyRgb[2]);
    doc.text(
      isPreviewSample ? 'PREVIEW SAMPLE QR' : 'SCAN QR TO VERIFY',
      qrBoxX + qrBoxSize / 2,
      qrBoxY + qrBoxSize + 3.2,
      { align: 'center' }
    );
  }

  // Official Revocation Seal Overlay if Revoked
  if (registryStatus === 'revoked') {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.8);
    doc.roundedRect(W / 2 - 44, 49, 88, 9, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(185, 28, 28);
    doc.text('CREDENTIAL REVOKED IN REGISTRY', W / 2, 54.8, { align: 'center' });
  }

  const safeFileCourse = (words.title || 'course')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 38);
  doc.save(`Sportech_${words.partOf ? 'Module_' : ''}Certificate_${theme.shortCode}_${safeFileCourse}.pdf`);
}
