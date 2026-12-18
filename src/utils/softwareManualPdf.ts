import { jsPDF } from 'jspdf';
import {
  buildLiveManualData,
  LiveManualDocument,
  LivePlatformSnapshot,
} from './softwareManualBuilder';

const PAGE_W = 210; // A4 width mm
const PAGE_H = 297; // A4 height mm
const MARGIN_X = 16;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_START_Y = 22;
const BOTTOM_LIMIT_Y = 278;

function sanitizePdfText(value: string | undefined | null): string {
  if (!value) return '';
  return String(value)
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/•/g, ' - ')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/✓/g, '[OK]')
    .replace(/👍/g, '(Thumbs Up)')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

class PdfCursor {
  doc: jsPDF;
  y: number;
  meta: LiveManualDocument;

  constructor(doc: jsPDF, meta: LiveManualDocument) {
    this.doc = doc;
    this.y = TOP_START_Y;
    this.meta = meta;
  }

  ensureSpace(neededHeight: number) {
    if (this.y + neededHeight > BOTTOM_LIMIT_Y) {
      this.doc.addPage();
      this.y = TOP_START_Y;
    }
  }

  addGap(mm: number) {
    this.y += mm;
  }

  drawSectionHeader(num: string, title: string, subtitle?: string) {
    this.ensureSpace(22);
    this.doc.setFillColor(239, 246, 255); // soft blue tint
    this.doc.setDrawColor(191, 219, 254);
    this.doc.roundedRect(MARGIN_X, this.y, CONTENT_W, subtitle ? 16 : 11, 2, 2, 'FD');

    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(11.5);
    this.doc.setTextColor(30, 64, 175);
    this.doc.text(sanitizePdfText(`${num}. ${title}`), MARGIN_X + 4, this.y + 7);

    if (subtitle) {
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(71, 85, 105);
      const subLines = this.doc.splitTextToSize(sanitizePdfText(subtitle), CONTENT_W - 8);
      this.doc.text(subLines[0] || '', MARGIN_X + 4, this.y + 12.8);
    }

    this.y += (subtitle ? 16 : 11) + 4;
  }

  drawSubHeading(text: string) {
    this.ensureSpace(10);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(10);
    this.doc.setTextColor(15, 23, 42);
    this.doc.text(sanitizePdfText(text), MARGIN_X, this.y);
    this.y += 5;
  }

  drawParagraph(text: string, fontSize = 9, color: [number, number, number] = [51, 65, 85]) {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(fontSize);
    this.doc.setTextColor(...color);
    const wrapped: string[] = this.doc.splitTextToSize(clean, CONTENT_W);
    const lineH = fontSize * 0.48;
    for (const line of wrapped) {
      this.ensureSpace(lineH + 2);
      this.doc.text(line, MARGIN_X, this.y);
      this.y += lineH;
    }
    this.y += 2;
  }

  drawBullet(text: string, indent = 4) {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(8.8);
    this.doc.setTextColor(51, 65, 85);
    const maxW = CONTENT_W - indent - 4;
    const wrapped: string[] = this.doc.splitTextToSize(clean, maxW);
    const lineH = 4.3;

    this.ensureSpace(lineH * Math.min(wrapped.length, 3) + 2);
    this.doc.setFillColor(36, 91, 255);
    this.doc.circle(MARGIN_X + indent - 1.5, this.y - 1.2, 0.7, 'F');

    wrapped.forEach((line, idx) => {
      if (idx > 0) this.ensureSpace(lineH + 1);
      this.doc.text(line, MARGIN_X + indent + 2, this.y);
      this.y += lineH;
    });
    this.y += 1.2;
  }

  drawTable(headers: string[], rows: string[][], colWidths: number[]) {
    const lineH = 3.8;
    const headerH = 8;

    const drawHeaderRow = () => {
      this.ensureSpace(headerH + 8);
      this.doc.setFillColor(15, 23, 42);
      this.doc.rect(MARGIN_X, this.y, CONTENT_W, headerH, 'F');
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(8);
      this.doc.setTextColor(255, 255, 255);

      let x = MARGIN_X + 2;
      headers.forEach((h, i) => {
        const w = colWidths[i] - 3;
        const txt = this.doc.splitTextToSize(sanitizePdfText(h), w)[0] || '';
        this.doc.text(txt, x, this.y + 5.3);
        x += colWidths[i];
      });
      this.y += headerH;
    };

    drawHeaderRow();

    rows.forEach((row, rIdx) => {
      const cellWrapped = row.map((cell, i) =>
        this.doc.splitTextToSize(sanitizePdfText(cell), colWidths[i] - 3.5)
      );
      const maxLines = Math.max(1, ...cellWrapped.map((c) => c.length));
      const rowH = Math.max(7, maxLines * lineH + 3.5);

      if (this.y + rowH > BOTTOM_LIMIT_Y) {
        this.doc.addPage();
        this.y = TOP_START_Y;
        drawHeaderRow();
      }

      if (rIdx % 2 === 0) {
        this.doc.setFillColor(248, 250, 252);
        this.doc.rect(MARGIN_X, this.y, CONTENT_W, rowH, 'F');
      }
      this.doc.setDrawColor(226, 232, 240);
      this.doc.line(MARGIN_X, this.y + rowH, MARGIN_X + CONTENT_W, this.y + rowH);

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.8);
      this.doc.setTextColor(30, 41, 59);

      let x = MARGIN_X + 2;
      cellWrapped.forEach((lines, i) => {
        lines.forEach((line: string, lIdx: number) => {
          this.doc.text(line, x, this.y + 4.5 + lIdx * lineH);
        });
        x += colWidths[i];
      });

      this.y += rowH;
    });

    this.y += 5;
  }
}

export function downloadSoftwareUserGuidePdf(
  snapshot: LivePlatformSnapshot
): { filename: string; pageCount: number } {
  const data = buildLiveManualData(snapshot);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cursor = new PdfCursor(doc, data);

  // ---------------- PAGE 1: COVER & LIVE SNAPSHOT ----------------
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, PAGE_W, 56, 'F');

  doc.setFillColor(36, 91, 255);
  doc.rect(0, 54, PAGE_W, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(147, 197, 253);
  doc.text('AUTO-SYNCHRONIZED SOFTWARE MANUAL & GOVERNANCE GUIDE', MARGIN_X, 17);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(data.globalBrandName), MARGIN_X, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(226, 232, 240);
  const sloganLines = doc.splitTextToSize(sanitizePdfText(data.globalBrandSlogan), CONTENT_W);
  doc.text(sloganLines.slice(0, 2), MARGIN_X, 37);

  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    sanitizePdfText(
      `Generated: ${data.generatedAtReadable}   |   Sync Fingerprint: ${data.manifest.fingerprint}`
    ),
    MARGIN_X,
    49
  );

  cursor.y = 66;

  // 4 Live KPI boxes (non-overlapping single row)
  const kpiW = (CONTENT_W - 9) / 4;
  const kpis = [
    { label: 'LIVE COURSES', value: String(snapshot.courses.length), sub: `${data.totalUnits} Syllabus Units` },
    { label: 'CATEGORIES', value: String(snapshot.categories.length), sub: `${data.totalSubcategories} Subcategories` },
    { label: 'BRAND LOGOS', value: String(data.activePartnerLogosCount + data.activeSportLogosCount), sub: `${data.activePartnerLogosCount} Partners / ${data.activeSportLogosCount} Sports` },
    { label: 'APPROVAL QUEUE', value: String(snapshot.pendingApprovalsCount), sub: `${data.manifest.adminTabs.length} Console Modules` },
  ];

  kpis.forEach((k, idx) => {
    const x = MARGIN_X + idx * (kpiW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, cursor.y, kpiW, 22, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, cursor.y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, x + 3, cursor.y + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdfText(k.sub), x + 3, cursor.y + 18.8);
  });

  cursor.y += 30;

  // Live Academies table on Cover
  cursor.drawSubHeading('Active Academies & Portal Tracks');
  cursor.drawTable(
    ['Academy ID', 'Portal Name', 'Courses', 'Active Slogan / Tagline'],
    data.academyBrands.map((ab) => [
      ab.serviceId,
      ab.name,
      String(ab.courseCount),
      ab.slogan,
    ]),
    [34, 48, 18, CONTENT_W - 100]
  );

  // Table of Contents Summary
  cursor.drawSubHeading('Contents Overview');
  const tocItems = [
    '01. Platform Overview & Four Academies',
    '02. Gateway, Navigation & Landing Page Features',
    '03. Learner Guide: Studying, Timers, Assessments & Instructor Q&A',
    '04. Educator / Instructor Guide (Strictly Scoped + Approval Gate)',
    '05. Administrator Guide: Governance, Catalog & Approval Gate',
    '06. Role-Based Access Control (RBAC) Matrix',
    '07. Live Platform Catalog & Configuration Snapshot',
    '08. Automatically Detected Modules, Firestore Collections & Change Log',
  ];
  tocItems.forEach((item) => cursor.drawBullet(item, 4));

  // ---------------- SECTION PAGES ----------------
  doc.addPage();
  cursor.y = TOP_START_Y;

  for (const section of data.sections) {
    cursor.drawSectionHeader(
      section.number,
      section.title,
      `Target Audience: ${section.audience}  -  ${section.summary}`
    );

    for (const step of section.steps) {
      cursor.drawSubHeading(step.heading);
      for (const detail of step.details) {
        cursor.drawBullet(detail);
      }
      cursor.addGap(2);
    }
    cursor.addGap(3);
  }

  // Section 06: RBAC Matrix
  cursor.drawSectionHeader(
    '06',
    'Role-Based Access Control (RBAC) Matrix',
    'Strict enforcement across UI views, Educator staging, Approval Gate, and Firestore security rules.'
  );
  cursor.drawTable(
    ['Capability', 'Learner', 'Educator', 'Administrator'],
    data.roleMatrix.map((r) => [r.capability, r.learner, r.educator, r.admin]),
    [48, 42, 46, CONTENT_W - 136]
  );

  // Section 07: Live Catalog Snapshot
  cursor.drawSectionHeader(
    '07',
    'Live Platform Catalog & Configuration Snapshot',
    `Reflects live Firestore records and branding state as of ${data.generatedAtReadable}.`
  );

  const catDetails = snapshot.categories.length > 0
    ? snapshot.categories.map(
        (c) => `${c.name}: ${(c.subcategories || []).map((s) => s.name).join(', ') || 'No subcategories yet'}`
      )
    : ['Default categories ready to seed.'];

  cursor.drawSubHeading(`Academic Categories & Subcategories (${snapshot.categories.length})`);
  catDetails.forEach((line) => cursor.drawBullet(line));
  cursor.addGap(2);

  if (snapshot.courses.length > 0) {
    cursor.drawSubHeading(`Live Courses Directory (showing ${Math.min(snapshot.courses.length, 35)} of ${snapshot.courses.length})`);
    cursor.drawTable(
      ['Course Title', 'Academy', 'Category / Subcategory', 'Year / Sem', 'Status'],
      snapshot.courses.slice(0, 35).map((c) => [
        c.title,
        c.serviceId,
        c.subcategory ? `${c.category} / ${c.subcategory}` : c.category,
        `${c.year || 'Year 1'} / ${c.semester || 'Sem 1'}`,
        c.publicationStatus,
      ]),
      [58, 32, 44, 26, CONTENT_W - 160]
    );
  }

  if (snapshot.partnerLogos.length > 0 || snapshot.sportLogos.length > 0) {
    cursor.drawSubHeading('Homepage Logo Marquees Inventory');
    if (snapshot.partnerLogos.length > 0) {
      cursor.drawBullet(
        `Partner & Benchmark Organization Logos (${snapshot.partnerLogos.length}): ${snapshot.partnerLogos
          .map((l) => `${l.name}${l.isActive ? '' : ' (hidden)'}`)
          .join(', ')}`
      );
    }
    if (snapshot.sportLogos.length > 0) {
      cursor.drawBullet(
        `Our Sports Offer Logos (${snapshot.sportLogos.length}): ${snapshot.sportLogos
          .map((l) => `${l.name}${l.isActive ? '' : ' (hidden)'}`)
          .join(', ')}`
      );
    }
    cursor.addGap(2);
  }

  // Section 08: Auto-Detected Architecture & Change History
  cursor.drawSectionHeader(
    '08',
    'Auto-Detected Modules, Collections & Change History',
    `Automatically detected from codebase scan (${data.manifest.pages.length} pages, ${data.manifest.components.length} components, ${data.manifest.collections.length} collections).`
  );

  cursor.drawSubHeading('Admin & Educator Console Modules');
  cursor.drawTable(
    ['Tab ID', 'Module Label', 'Audience', 'Purpose'],
    data.manifest.adminTabs.map((t) => [t.id, t.label, t.audience, t.summary]),
    [28, 38, 36, CONTENT_W - 102]
  );

  cursor.drawSubHeading('Cloud Firestore Collections & Schemas');
  cursor.drawTable(
    ['Collection Path', 'Entity Model', 'Description'],
    data.manifest.collections.map((col) => [col.path, col.entity, col.description]),
    [54, 34, CONTENT_W - 88]
  );

  if (data.runtimeEvents.length > 0) {
    cursor.drawSubHeading('Recent Runtime Catalog & Branding Updates Detected');
    data.runtimeEvents.forEach((ev) => {
      cursor.drawBullet(`${ev.timestamp.slice(0, 16).replace('T', ' ')}: ${ev.summary}`);
    });
    cursor.addGap(2);
  }

  cursor.drawSubHeading('Codebase Feature Detection Changelog');
  data.manifest.detectedChanges.slice(0, 12).forEach((ch) => {
    const extra = ch.addedItems.length > 0 ? ` | Added: ${ch.addedItems.slice(0, 5).join(', ')}` : '';
    cursor.drawBullet(`${ch.date} [${ch.fingerprint}] ${ch.summary}${extra}`);
  });

  // Stamp running header and footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (p > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        sanitizePdfText(`${data.globalBrandName} — Complete Software User Guide`),
        MARGIN_X,
        12
      );
      doc.setDrawColor(226, 232, 240);
      doc.line(MARGIN_X, 14.5, PAGE_W - MARGIN_X, 14.5);
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(MARGIN_X, PAGE_H - 13, PAGE_W - MARGIN_X, PAGE_H - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(
        `Auto-Updated Manual  -  Code Sync: ${data.manifest.fingerprint}  -  ${data.generatedAtReadable}`
      ),
      MARGIN_X,
      PAGE_H - 8.5
    );
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 8.5, { align: 'right' });
  }

  const filename = 'Sportech-Education-User-Guide.pdf';
  doc.save(filename);
  return { filename, pageCount: totalPages };
}
