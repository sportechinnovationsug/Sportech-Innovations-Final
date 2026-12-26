// Task 9.12: this PDF is an archived audit of the original Firebase prototype (before the move to
// Supabase). Its wording is kept as it was; the admin button and the cover say it is archived.
import { jsPDF } from 'jspdf';
import { LivePlatformSnapshot } from './softwareManualBuilder';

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
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ReadinessScoreItem {
  domain: string;
  score: number;
  maxScore: number;
  status: string;
  summary: string;
}

export const READINESS_SCORE_BREAKDOWN: ReadinessScoreItem[] = [
  {
    domain: 'Product & Multi-App Completeness',
    score: 18,
    maxScore: 20,
    status: 'Strong',
    summary:
      'Unified Sportech Innovations landing hub, Education 4-Academy LMS, Podcast broadcasts, Shop storefront, live service carousels, and full Admin CMS.',
  },
  {
    domain: 'Frontend Security & Input Safety',
    score: 9,
    maxScore: 10,
    status: 'Hardened',
    summary:
      'React JSX escaping, SVG script/handler stripping on uploads, safe HTTP/HTTPS external navigation & stream URL validation.',
  },
  {
    domain: 'Authentication & Role Access (RBAC)',
    score: 8,
    maxScore: 10,
    status: 'Strong',
    summary:
      'Firebase Auth, email verification gates, verified-email Super Admin rules, and multi-role separation (Super Admin, Admin, Educator, Learner).',
  },
  {
    domain: 'Database Security Rules & Validation',
    score: 11,
    maxScore: 15,
    status: 'Hardened / Hybrid',
    summary:
      'Catch-all deny rule, grade-forgery lock on submissions, schema-checked enquiries, and educator credential read isolation; payments still client-driven.',
  },
  {
    domain: 'Backend APIs, Edge Worker & Headers',
    score: 8,
    maxScore: 10,
    status: 'Hardened',
    summary:
      'Allowlisted YouTube SSRF probe, origin-scoped CORS, redacted error telemetry, X-Content-Type-Options, Referrer-Policy, Permissions-Policy & HSTS.',
  },
  {
    domain: 'Payment Settlement & Financial Integrity',
    score: 2,
    maxScore: 10,
    status: 'Critical Gap',
    summary:
      'Shop checkout and course tuition enrolments record status client-side without server-side payment gateway webhooks or atomic verification.',
  },
  {
    domain: 'Media Storage & Performance Scalability',
    score: 4,
    maxScore: 7,
    status: 'Action Needed',
    summary:
      'Image/audio compression works inside 1MB Firestore limits, but production traffic should store media binaries in Firebase Storage or Cloudflare R2.',
  },
  {
    domain: 'Custom Domain, SEO & Compliance',
    score: 7,
    maxScore: 8,
    status: 'Ready for DNS',
    summary:
      'Multi-platform OpenGraph/HTML metadata, robots.txt, Privacy & Terms modals, and security headers configured; add sitemap.xml & canonical URL upon domain cutover.',
  },
  {
    domain: 'Dependency & Operational Hygiene',
    score: 7,
    maxScore: 10,
    status: 'Monitor',
    summary:
      '11 transitive advisories identified in upstream packages (firebase/jspdf); requires scheduled dependency upgrades and uptime/quota alerting.',
  },
];

export const OVERALL_READINESS_SCORE = READINESS_SCORE_BREAKDOWN.reduce(
  (acc, item) => acc + item.score,
  0
);

class AuditPdfCursor {
  doc: jsPDF;
  y: number;

  constructor(doc: jsPDF) {
    this.doc = doc;
    this.y = TOP_START_Y;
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
    this.doc.setFillColor(239, 246, 255);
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
      this.doc.rect(MARGIN_X, this.y, CONTENT_W, rowH, 'S');

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.8);
      this.doc.setTextColor(30, 41, 59);

      let x = MARGIN_X + 2;
      cellWrapped.forEach((lines, cIdx) => {
        lines.forEach((ln: string, lIdx: number) => {
          this.doc.text(ln, x, this.y + 4.5 + lIdx * lineH);
        });
        x += colWidths[cIdx];
      });

      this.y += rowH;
    });

    this.y += 5;
  }
}

export function buildSecurityAndReadinessReportPdf(snapshot?: LivePlatformSnapshot): {
  doc: jsPDF;
  pageCount: number;
  filename: string;
  score: number;
} {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const c = new AuditPdfCursor(doc);
  const generatedAt = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // ---------------- PAGE 1: COVER & SCORECARD ----------------
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, PAGE_W, 66, 'F');

  doc.setFillColor(36, 91, 255);
  doc.rect(0, 64, PAGE_W, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(147, 197, 253);
  doc.text('SPORTECH INNOVATIONS  |  TECHNICAL AUDIT & LAUNCH READINESS REPORT', MARGIN_X, 18);

  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('Security, Quality & Domain Readiness Audit', MARGIN_X, 31);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'ARCHIVED: audit of the original Firebase prototype. Current status: docs/PRODUCTION_READINESS_AUDIT.md',
    MARGIN_X,
    40
  );

  // Score highlight pill on cover
  doc.setFillColor(30, 58, 138);
  doc.roundedRect(MARGIN_X, 47, CONTENT_W, 13, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `OVERALL COMPLETENESS SCORE: ${OVERALL_READINESS_SCORE} / 100 (${OVERALL_READINESS_SCORE}%)`,
    MARGIN_X + 4,
    55.5
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(191, 219, 254);
  doc.text(`Audit Date: ${generatedAt}`, PAGE_W - MARGIN_X - 38, 55.5);

  c.y = 75;

  c.drawParagraph(
    'Executive Verdict: Sportech Innovations is structurally mature for a controlled public pilot, content publishing, free/enrolled academy delivery, podcast broadcasting, and enquiry capture once connected to a custom domain with Firebase Authorized Domains and App Check enabled. Before processing real-money transactions in Sportech Shop or paid tuition on a public domain, server-side payment gateway webhooks and Cloud Storage migration must be completed.',
    9.2,
    [30, 41, 59]
  );

  if (snapshot) {
    const lessonsCount = Object.values(snapshot.courseLessonsMap || {}).reduce(
      (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
      0
    );
    const materialsCount = Array.isArray(snapshot.materials) ? snapshot.materials.length : 0;
    c.drawParagraph(
      `Live Catalog Snapshot Reviewed: ${snapshot.courses.length} courses, ${snapshot.categories.length} curriculum categories, ${lessonsCount} units/lessons, and ${materialsCount} learning materials.`,
      8.5,
      [71, 85, 105]
    );
  }

  c.drawSectionHeader(
    '1',
    'Weighted Completeness & Production Readiness Scorecard (100%)',
    `Itemized 0-100% grading across product architecture, security layers, and custom-domain operations.`
  );

  c.drawTable(
    ['Audit Dimension', 'Score', 'Status', 'Key Evaluation Summary'],
    READINESS_SCORE_BREAKDOWN.map((row) => [
      row.domain,
      `${row.score} / ${row.maxScore}`,
      row.status,
      row.summary,
    ]),
    [45, 20, 26, 87]
  );

  // ---------------- SECTION 2: FULL-STACK SECURITY FINDINGS ----------------
  c.drawSectionHeader(
    '2',
    'Security Review: Frontend, Auth, Database, Backend & Dependencies',
    'Summary of verified vulnerabilities remediated in code plus infrastructure actions required before full commercial launch.'
  );

  c.drawTable(
    ['Layer', 'Severity', 'Status', 'Finding & Remediation / Action Required'],
    [
      [
        'Database Rules (submissions)',
        'Critical',
        'Fixed in Code',
        'Blocked learners from self-grading assignments or forging admin grade approvals. Learners may now only create/resubmit pending work (or interactive quizzes without admin approval flags), while educators can stage pending_approval and only admins can finalize approved grades.',
      ],
      [
        'Auth & Directory (educators / users)',
        'High',
        'Fixed in Code',
        'Restricted /educators read & list queries to Admins and Educators only (no longer readable by all signed-in learners), stopped duplicating educator initialPassword onto /users/{uid}, and restricted directory password display in UI strictly to Admins.',
      ],
      [
        'Auth & RBAC (Super Admin)',
        'High',
        'Fixed in Code',
        'Added verified-email verification (request.auth.token.email_verified == true) inside isSuperAdmin() Firestore rules to prevent unverified email spoofing privilege escalation.',
      ],
      [
        'Database Rules (enquiries)',
        'Medium',
        'Fixed in Code',
        'Enforced strict document ID validation, required fields, field allowlist (hasOnly), and forced initial status to new on public visitor enquiries.',
      ],
      [
        'Frontend XSS (SVG & Streams)',
        'High',
        'Fixed in Code',
        'Sanitized uploaded SVG files in fileUpload.ts & siteContent.ts to strip <script>, <foreignObject>, inline event handlers, and javascript: URIs. Restricted streamEmbed.ts URL normalization & iframe fallback strictly to https/http and safe audio/video media.',
      ],
      [
        'Frontend Navigation',
        'Medium',
        'Fixed in Code',
        'Replaced direct window.open() calls in SportechInnovationsPage with openSafeExternalUrl() enforcing https/http protocols and opener clearing.',
      ],
      [
        'Backend & Edge Worker',
        'Medium',
        'Fixed in Code',
        'Removed wildcard Access-Control-Allow-Origin (*) in Cloudflare Worker and Vite dev middleware; added X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS, Express JSON size limits (64KB), and sanitized 500 error responses.',
      ],
      [
        'Payments & Shop Stock',
        'High (Launch Blocker)',
        'Action Required',
        'Course enrolments and Shop orders/stock decrements are currently recorded from the browser. Integrate Firebase Cloud Functions + payment webhooks (MTN MoMo, Airtel Money, Flutterwave, Stripe) before accepting real money online.',
      ],
      [
        'Credential Vaulting',
        'Medium',
        'Action Required',
        'Replace stored initialPassword / issuedPassword fields on educators & admin_credentials with email-delivered Firebase Password Reset links only.',
      ],
      [
        'Media Storage (Firestore 1MB)',
        'Medium',
        'Action Required',
        'Base64 images/audio in Firestore documents cap payload capacity and increase Firestore read bills. Migrate media uploads to Firebase Cloud Storage or Cloudflare R2.',
      ],
      [
        'Third-Party Packages',
        'Low (Maintained)',
        'Verified Clean',
        'firebase upgraded to ^13.5.0 with overrides for dompurify (^3.5.1) and websocket-driver (^0.8.3), plus unused SDK removal; bun audit reports 0 vulnerabilities. Re-run bun audit in CI on every release.',
      ],
    ],
    [32, 22, 24, 100]
  );

  // ---------------- SECTION 3: CUSTOM DOMAIN & PRODUCTION WAY FORWARD ----------------
  c.drawSectionHeader(
    '3',
    'Way Forward: Publishing Under a Real Domain',
    'Concrete phased roadmap from pilot deployment to full commercial production.'
  );

  c.drawSubHeading('Phase 1 — Domain, DNS & Pre-Launch Essentials (Target: 1-2 Days)');
  c.drawBullet(
    'Attach your custom domain in Cloudflare Pages/Workers (enforce HTTPS Always On, SSL/TLS Full Strict mode, and automatic www-to-apex or apex-to-www redirect).'
  );
  c.drawBullet(
    'Add the production custom domain to Firebase Authentication -> Settings -> Authorized Domains so Google Sign-In popups work on the live domain.'
  );
  c.drawBullet(
    'Enable Firebase App Check with reCAPTCHA Enterprise to protect Firestore reads/writes and Auth endpoints from automated scraping and bot abuse.'
  );
  c.drawBullet(
    'Set a real production <link rel="canonical"> URL, add /sitemap.xml generated from published courses/articles/products, and verify OpenGraph social preview cards.'
  );
  c.drawBullet(
    'Add a strict Content-Security-Policy (CSP) header in Cloudflare Pages _headers / worker.ts allowlisting only your own domain, Firebase Auth/Firestore hosts, Google Fonts, and approved YouTube/Vimeo embed frames.'
  );

  c.drawSubHeading('Phase 2 — Commercial Launch Requirements (Required Before Accepting Real Money)');
  c.drawBullet(
    'Deploy server-side Firebase Cloud Functions (or dedicated payment backend) for Course Tuition checkout and Sportech Shop checkout.'
  );
  c.drawBullet(
    'Verify payment provider webhooks (Flutterwave, MTN MoMo, Airtel Money, or Stripe) using cryptographic HMAC signatures server-side before activating enrolments, decrementing stockQuantity, or confirming orders.'
  );
  c.drawBullet(
    'Restrict /enrolments and /products stockQuantity client updates in firestore.rules once Cloud Functions own payment confirmation.'
  );
  c.drawBullet(
    'Switch Educator & Admin onboarding to short-lived password-setup email links only and remove stored initial/issued passwords from Firestore.'
  );

  c.drawSubHeading('Phase 3 — Scale, Observability & Governance');
  c.drawBullet(
    'Migrate uploaded course videos, PDFs, banners, and product photos from Firestore base64 strings to Firebase Cloud Storage or Cloudflare R2 behind CDN caching.'
  );
  c.drawBullet(
    'Add Cloudflare rate-limiting rules (e.g., 20 req/min per IP) on /api/youtube-live-status and /api/error-report, plus uptime monitoring and Firebase quota budget alerts.'
  );
  c.drawBullet(
    'Schedule automated dependency patching (bun update / bun audit) and quarterly security rule reviews before each academic term or major catalog expansion.'
  );

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(MARGIN_X, PAGE_H - 14, PAGE_W - MARGIN_X, PAGE_H - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Sportech Innovations Security & Production Readiness Audit  |  Score: ${OVERALL_READINESS_SCORE}/100`,
      MARGIN_X,
      PAGE_H - 9
    );
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X - 18, PAGE_H - 9);
  }

  return {
    doc,
    pageCount: totalPages,
    filename: 'Sportech-Security-And-Readiness-Audit-Report.pdf',
    score: OVERALL_READINESS_SCORE,
  };
}

export function downloadSecurityAndReadinessReportPdf(snapshot?: LivePlatformSnapshot): {
  filename: string;
  pageCount: number;
  score: number;
} {
  const { doc, pageCount, filename, score } = buildSecurityAndReadinessReportPdf(snapshot);
  doc.save(filename);
  return { filename, pageCount, score };
}
