import { jsPDF } from 'jspdf';
import { IssuedTranscript } from '../types';
import {
  BrandingConfig,
  ServiceBranding,
  clampLogoOffset,
  clampLogoScale,
} from './branding';
import {
  ACADEMY_CERTIFICATE_THEMES,
  resolveCertificateBranding,
} from './certificateConfig';
import { safeFormatDate } from './safeHelpers';
import {
  TRANSCRIPT_GRADING_LEGEND,
  buildTranscriptVerifyUrl,
} from './transcriptConfig';
import { generateTranscriptQrDataUrl } from './qrCodeHelper';

function sanitizePdfText(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '|')
    .replace(/·/g, '|')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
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

async function renderSquareCrestDataUrl(branding: ServiceBranding): Promise<string | null> {
  try {
    const src = branding.logoUrl?.trim();
    if (!src) return null;
    const img = await loadImageElement(src);
    const size = 240;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    const fit = branding.objectFit || 'contain';
    const scale = clampLogoScale(branding.logoScale, 1);
    const offsetX = clampLogoOffset(branding.offsetX, 0);
    const offsetY = clampLogoOffset(branding.offsetY, 0);

    const iw = img.naturalWidth || size;
    const ih = img.naturalHeight || size;
    const pad = fit === 'contain' ? 18 : 0;
    const box = size - pad * 2;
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
    }

    drawW *= scale;
    drawH *= scale;
    const shiftX = (offsetX / 100) * box;
    const shiftY = (offsetY / 100) * box;
    ctx.drawImage(img, size / 2 - drawW / 2 + shiftX, size / 2 - drawH / 2 + shiftY, drawW, drawH);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function downloadAcademicTranscriptPdf(
  transcript: IssuedTranscript,
  brandingOverride?: BrandingConfig
): Promise<void> {
  const primaryServiceId = transcript.courses[0]?.serviceId || 'coach-education';
  const resolved = resolveCertificateBranding(primaryServiceId, brandingOverride);
  const { global: globalBrand, academy: academyBrand, globalDisplayName } = resolved;

  const verifyUrl = buildTranscriptVerifyUrl(transcript.verificationId);
  const [globalPng, academyPng, qrDataUrl] = await Promise.all([
    renderSquareCrestDataUrl(globalBrand),
    transcript.courses.length === 1 ? renderSquareCrestDataUrl(academyBrand) : Promise.resolve(null),
    generateTranscriptQrDataUrl(transcript.verificationId, { width: 280 }).catch(() => null),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const W = 210;
  const H = 297;
  const M = 14;
  const contentW = W - M * 2;

  const navy: [number, number, number] = [15, 23, 42];
  const blue: [number, number, number] = [29, 78, 216];
  const slate: [number, number, number] = [71, 85, 105];
  const muted: [number, number, number] = [100, 116, 139];
  const gold: [number, number, number] = [180, 131, 44];

  const drawPageFrame = (pageNum: number) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, W, H, 'F');
    doc.setDrawColor(navy[0], navy[1], navy[2]);
    doc.setLineWidth(0.7);
    doc.rect(8, 8, W - 16, H - 16, 'S');
    doc.setDrawColor(gold[0], gold[1], gold[2]);
    doc.setLineWidth(0.25);
    doc.rect(10, 10, W - 20, H - 20, 'S');

    if (pageNum > 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(navy[0], navy[1], navy[2]);
      doc.text(
        sanitizePdfText(
          `${globalDisplayName.toUpperCase()} — TRANSCRIPT ${transcript.verificationId}`
        ),
        M,
        16
      );
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text(`${sanitizePdfText(transcript.studentName).slice(0, 48)} | Page ${pageNum}`, W - M, 16, {
        align: 'right',
      });
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(M, 18.5, W - M, 18.5);
    }
  };

  let pageNumber = 1;
  drawPageFrame(pageNumber);

  // Header Band
  doc.setFillColor(248, 250, 252);
  doc.rect(M, 13, contentW, 29, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.rect(M, 13, contentW, 29, 'S');

  if (globalPng) {
    doc.addImage(globalPng, 'PNG', M + 3, 15.5, 19, 19);
  }
  if (academyPng) {
    doc.addImage(academyPng, 'PNG', W - M - 22, 15.5, 19, 19);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(gold[0], gold[1], gold[2]);
  doc.text('OFFICE OF THE ACADEMIC REGISTRAR  |  SPORTECH INNOVATIONS', W / 2, 19, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(navy[0], navy[1], navy[2]);
  doc.text(sanitizePdfText(globalDisplayName).toUpperCase(), W / 2, 25.5, {
    align: 'center',
  });

  const typeBadge =
    transcript.transcriptType === 'full'
      ? 'OFFICIAL FULL ACADEMIC TRANSCRIPT'
      : 'OFFICIAL PARTIAL ACADEMIC TRANSCRIPT';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(blue[0], blue[1], blue[2]);
  doc.text(typeBadge, W / 2, 32, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(slate[0], slate[1], slate[2]);
  doc.text(
    sanitizePdfText(
      `Transcript ID: ${transcript.verificationId}  |  Issued: ${safeFormatDate(
        transcript.issuedAt,
        'en-GB',
        transcript.issuedAt.slice(0, 10)
      )}`
    ),
    W / 2,
    38,
    { align: 'center' }
  );

  // Revoked warning banner
  let y = 46;
  if (transcript.status === 'revoked') {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.5);
    doc.rect(M, y, contentW, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(185, 28, 28);
    doc.text('REVOKED IN OFFICIAL REGISTRY — NOT VALID FOR ACADEMIC STANDING', W / 2, y + 5.3, {
      align: 'center',
    });
    y += 11;
  }

  // Student Profile & Cumulative Summary Grid
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.rect(M, y, contentW, 25, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  doc.text('STUDENT NAME', M + 4, y + 5.2);
  doc.text('ACADEMIC STANDING', M + 76, y + 5.2);
  doc.text('PARTS COMPLETED', M + 122, y + 5.2);
  doc.text('CUMULATIVE CGPA', W - M - 4, y + 5.2, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(navy[0], navy[1], navy[2]);
  doc.text(sanitizePdfText(transcript.studentName), M + 4, y + 10.8, { maxWidth: 72 });

  doc.setFontSize(9);
  doc.setTextColor(blue[0], blue[1], blue[2]);
  doc.text(sanitizePdfText(transcript.academicStanding), M + 76, y + 10.8, { maxWidth: 46 });

  doc.setFontSize(10);
  doc.setTextColor(navy[0], navy[1], navy[2]);
  doc.text(
    `${transcript.completedUnitsTotal} / ${transcript.totalUnitsAcrossScope}`,
    M + 122,
    y + 10.8
  );

  doc.setFontSize(12);
  doc.setTextColor(blue[0], blue[1], blue[2]);
  doc.text(
    transcript.cgpa !== undefined ? `${transcript.cgpa.toFixed(2)} / 4.00` : 'Credit Pass',
    W - M - 4,
    y + 11.2,
    { align: 'right' }
  );

  doc.setDrawColor(226, 232, 240);
  doc.line(M + 4, y + 14.2, W - M - 4, y + 14.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(slate[0], slate[1], slate[2]);
  const summaryFooter = [
    `Scope: ${transcript.scopeLabel}`,
    transcript.overallAveragePercent !== undefined
      ? `Weighted Score: ${transcript.overallAveragePercent}% (${transcript.overallGradeLetter})`
      : `Overall Grade: ${transcript.overallGradeLetter}`,
    `Parts with a mark: ${transcript.gradedUnitsCount}`,
  ].join('  |  ');
  doc.text(sanitizePdfText(summaryFooter), M + 4, y + 19.6, { maxWidth: contentW - 8 });

  y += 30;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > H - 46) {
      doc.addPage();
      pageNumber += 1;
      drawPageFrame(pageNumber);
      y = 24;
    }
  };

  // Courses & Course Units Grade Tables
  transcript.courses.forEach((course) => {
    ensureSpace(28);
    const academyName =
      ACADEMY_CERTIFICATE_THEMES[course.serviceId]?.academyDefaultName || 'Sportech Academy';

    // Course Header Block
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.rect(M, y, contentW, 13, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(navy[0], navy[1], navy[2]);
    doc.text(sanitizePdfText(course.courseTitle), M + 3.5, y + 5.4, { maxWidth: 120 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(slate[0], slate[1], slate[2]);
    doc.text(
      sanitizePdfText(
        `${academyName}${course.category ? ` | ${course.category}` : ''}${
          course.instructorName ? ` | Lead: ${course.instructorName}` : ''
        }`
      ),
      M + 3.5,
      y + 10.2,
      { maxWidth: 125 }
    );

    const courseGpaStr =
      course.courseGpa !== undefined ? `Course GPA: ${course.courseGpa.toFixed(2)}` : 'GPA: Credit';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(blue[0], blue[1], blue[2]);
    doc.text(courseGpaStr, W - M - 3.5, y + 5.6, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(slate[0], slate[1], slate[2]);
    doc.text(
      `Completed: ${course.completedUnits}/${course.totalUnits} (${course.completionPercent}%) | Grade: ${course.courseGradeLetter}`,
      W - M - 3.5,
      y + 10.2,
      { align: 'right' }
    );

    y += 14.5;

    // Table Header
    const drawUnitTableHeader = () => {
      doc.setFillColor(15, 23, 42);
      doc.rect(M, y, contentW, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(255, 255, 255);
      doc.text('#', M + 2.5, y + 4.3);
      doc.text('PART OF THE COURSE', M + 13, y + 4.3);
      doc.text('TERM', M + 95, y + 4.3);
      doc.text('STATUS', M + 123, y + 4.3);
      doc.text('SCORE', M + 154, y + 4.3, { align: 'right' });
      doc.text('GRADE', M + 167, y + 4.3, { align: 'center' });
      doc.text('GP', W - M - 2.5, y + 4.3, { align: 'right' });
      y += 6.5;
    };

    drawUnitTableHeader();

    course.units.forEach((unit, idx) => {
      const heading = unit.moduleLabel && unit.moduleLabel !== course.units[idx - 1]?.moduleLabel ? unit.moduleLabel : '';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      const titleLines: string[] = doc.splitTextToSize(sanitizePdfText(unit.unitTitle), 79);
      const rowH = 6.8 + (titleLines.length - 1) * 3.2;
      if (y + rowH + (heading ? 7 : 0) > H - 46) {
        doc.addPage();
        pageNumber += 1;
        drawPageFrame(pageNumber);
        y = 24;
        drawUnitTableHeader();
      }
      if (heading) {
        doc.setFillColor(238, 242, 255);
        doc.rect(M, y, contentW, 6.6, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(navy[0], navy[1], navy[2]);
        doc.text(sanitizePdfText(heading), M + 2.5, y + 4.4, { maxWidth: contentW - 5 });
        y += 6.6;
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(M, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(M, y + rowH, W - M, y + rowH);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(slate[0], slate[1], slate[2]);
      doc.text(unit.numberLabel || String(unit.unitNumber).padStart(2, '0'), M + 2.5, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(navy[0], navy[1], navy[2]);
      titleLines.forEach((line, n) => doc.text(line, M + 13, y + 4.5 + n * 3.2));

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(muted[0], muted[1], muted[2]);
      doc.text(sanitizePdfText(unit.termLabel || 'Core Term').slice(0, 26), M + 95, y + 4.5);

      doc.setTextColor(unit.isCompleted ? 5 : 100, unit.isCompleted ? 150 : 116, unit.isCompleted ? 105 : 139);
      doc.text(sanitizePdfText(unit.completionLabel), M + 123, y + 4.5, { maxWidth: 25 });

      doc.setTextColor(navy[0], navy[1], navy[2]);
      doc.text(
        unit.scorePercent !== undefined ? `${unit.scorePercent}%` : '—',
        M + 154,
        y + 4.5,
        { align: 'right' }
      );

      doc.setFont('helvetica', 'bold');
      doc.text(unit.gradeLetter, M + 167, y + 4.5, { align: 'center' });

      doc.text(
        unit.gradePoint !== undefined ? unit.gradePoint.toFixed(2) : '—',
        W - M - 2.5,
        y + 4.5,
        { align: 'right' }
      );

      y += rowH;
    });

    y += 5;
  });

  // Ensure Authentication & Grading Key Footer fits comfortably on the final page
  ensureSpace(44);

  // Grading Key Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.rect(M, y, contentW, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(navy[0], navy[1], navy[2]);
  const keyText =
    'GRADING SCALE (4.00): ' +
    TRANSCRIPT_GRADING_LEGEND.map((g) => `${g.grade} (${g.range}) = ${g.points}`).join('   |   ');
  doc.text(sanitizePdfText(keyText), W / 2, y + 5, { align: 'center', maxWidth: contentW - 6 });
  y += 12;

  // Verification Ledger & QR Code Block at Bottom
  const footerTop = Math.max(y, H - 44);
  doc.setDrawColor(gold[0], gold[1], gold[2]);
  doc.setLineWidth(0.4);
  doc.line(M, footerTop, W - M, footerTop);

  const ledgerRightEdge = qrDataUrl ? W - M - 24 : W - M;
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(navy[0], navy[1], navy[2]);
  doc.text(`Transcript Verification ID: ${transcript.verificationId}`, M, footerTop + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(slate[0], slate[1], slate[2]);
  doc.text(
    sanitizePdfText(`Security Checksum: ${transcript.securityFingerprint}`),
    M,
    footerTop + 11
  );
  doc.text(
    sanitizePdfText(`Verify Online: ${verifyUrl}`),
    M,
    footerTop + 15.5,
    { maxWidth: ledgerRightEdge - M - 4 }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(navy[0], navy[1], navy[2]);
  doc.text('Office of the Academic Registrar — Sportech Education', M, footerTop + 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  doc.text(
    'Check this transcript in the Sportech register: scan the code or type its number. Only the register shows whether it is genuine and still valid.',
    M,
    footerTop + 27,
    { maxWidth: ledgerRightEdge - M - 4 }
  );

  if (qrDataUrl) {
    const qrSize = 19;
    const qrX = W - M - qrSize;
    const qrY = footerTop + 3.5;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(gold[0], gold[1], gold[2]);
    doc.setLineWidth(0.35);
    doc.rect(qrX, qrY, qrSize, qrSize, 'FD');
    doc.addImage(qrDataUrl, 'PNG', qrX + 1, qrY + 1, qrSize - 2, qrSize - 2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.2);
    doc.setTextColor(navy[0], navy[1], navy[2]);
    doc.text('SCAN TO VERIFY', qrX + qrSize / 2, qrY + qrSize + 3.2, { align: 'center' });
  }

  const cleanStudent = (transcript.studentName || 'student')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const typeTag = transcript.transcriptType === 'full' ? 'Full' : 'Partial';
  doc.save(`Sportech_${typeTag}_Transcript_${cleanStudent}_${transcript.verificationId}.pdf`);
}
