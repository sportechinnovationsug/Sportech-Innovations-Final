import { formatUnitLabel } from './unitPricing';
import { jsPDF } from 'jspdf';
import {
  CohortSummaryMetrics,
  formatStudyDurationHuman,
  LearnerOverallReport,
  countedPartWord,
  percentageToGradeLetter,
} from './learnerProgressReporting';
import { safeFormatDate, safeFormatDateTime } from './safeHelpers';

const PAGE_W = 210;
const MARGIN_X = 15;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_START_Y = 20;
const BOTTOM_LIMIT_Y = 278;

function sanitizePdfText(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/•/g, '-')
    .replace(/→/g, '->')
    .replace(/✓/g, '[OK]')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

class ReportPdfCursor {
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

  drawSectionHeader(title: string, subtitle?: string) {
    this.ensureSpace(18);
    this.doc.setFillColor(239, 246, 255);
    this.doc.setDrawColor(191, 219, 254);
    this.doc.roundedRect(MARGIN_X, this.y, CONTENT_W, subtitle ? 14 : 10, 2, 2, 'FD');

    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(10.5);
    this.doc.setTextColor(30, 64, 175);
    this.doc.text(sanitizePdfText(title), MARGIN_X + 4, this.y + 6.5);

    if (subtitle) {
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8);
      this.doc.setTextColor(71, 85, 105);
      this.doc.text(sanitizePdfText(subtitle).slice(0, 110), MARGIN_X + 4, this.y + 11.5);
    }

    this.y += (subtitle ? 14 : 10) + 4;
  }

  drawTable(headers: string[], rows: string[][], colWidths: number[]) {
    const padX = 2.2;
    const lineH = 3.8;

    const renderHeader = () => {
      this.ensureSpace(12);
      this.doc.setFillColor(241, 245, 249);
      this.doc.setDrawColor(203, 213, 225);
      this.doc.rect(MARGIN_X, this.y, CONTENT_W, 7.5, 'FD');
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(7.8);
      this.doc.setTextColor(15, 23, 42);
      let x = MARGIN_X;
      headers.forEach((h, idx) => {
        this.doc.text(sanitizePdfText(h), x + padX, this.y + 5);
        x += colWidths[idx];
      });
      this.y += 7.5;
    };

    renderHeader();

    rows.forEach((row, rIdx) => {
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.6);
      const cellLines = row.map((cell, cIdx) =>
        this.doc.splitTextToSize(sanitizePdfText(cell), Math.max(8, colWidths[cIdx] - padX * 2))
      );
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      const rowH = maxLines * lineH + 3.2;

      if (this.y + rowH > BOTTOM_LIMIT_Y) {
        this.doc.addPage();
        this.y = TOP_START_Y;
        renderHeader();
      }

      if (rIdx % 2 === 1) {
        this.doc.setFillColor(248, 250, 252);
        this.doc.rect(MARGIN_X, this.y, CONTENT_W, rowH, 'F');
      }
      this.doc.setDrawColor(226, 232, 240);
      this.doc.rect(MARGIN_X, this.y, CONTENT_W, rowH, 'S');

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.6);
      this.doc.setTextColor(51, 65, 85);

      let x = MARGIN_X;
      cellLines.forEach((lines, cIdx) => {
        lines.forEach((ln: string, lIdx: number) => {
          this.doc.text(ln, x + padX, this.y + 4.3 + lIdx * lineH);
        });
        x += colWidths[cIdx];
      });

      this.y += rowH;
    });

    this.y += 4;
  }
}

function addFooters(doc: jsPDF, label: string, generatedAt: string) {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(MARGIN_X, 283, PAGE_W - MARGIN_X, 283);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(`${label} | Generated: ${generatedAt}`), MARGIN_X, 288);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X - 20, 288);
  }
}

export function downloadLearnerProgressReportPdf(
  report: LearnerOverallReport,
  brandName = 'Sportech Education'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedReadable = safeFormatDateTime(report.generatedAtIso, 'en-GB', safeFormatDateTime(new Date()));

  // Top Cover / Official Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, PAGE_W, 44, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 44, PAGE_W, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(147, 197, 253);
  doc.text(sanitizePdfText(brandName.toUpperCase()), MARGIN_X, 14);

  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('OFFICIAL LEARNER PROGRESS REPORT', MARGIN_X, 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    sanitizePdfText(
      `Learner: ${report.learnerName} (${report.learnerEmail}) | Standing: ${report.standingStatus}`
    ),
    MARGIN_X,
    31
  );
  doc.setFontSize(8.5);
  doc.text(sanitizePdfText(`Report Date: ${generatedReadable}`), MARGIN_X, 37.5);

  const cursor = new ReportPdfCursor(doc);
  cursor.y = 54;

  // Summary KPI Strip (4 boxes)
  const boxW = (CONTENT_W - 9) / 4;
  const kpis = [
    {
      label: 'Overall Completion',
      value: `${report.overallCompletionPercent}%`,
      sub: `${report.completedUnitsTotal}/${report.totalUnitsAcrossCourses} ${countedPartWord(report.courses)}`,
    },
    {
      label: 'Approved Grade Avg',
      value:
        report.overallAverageGradePercent !== null
          ? `${report.overallAverageGradePercent}% (${report.overallGradeLetter})`
          : 'Pending',
      sub: `${report.gradedAssessments}/${report.totalAssessments} Graded`,
    },
    {
      label: 'Study Materials',
      value: `${report.completedStudyMaterials}/${report.totalStudyMaterials}`,
      sub: 'Verified Completed',
    },
    {
      label: 'Active Study Time',
      value: formatStudyDurationHuman(report.totalStudyTimeSeconds),
      sub: `${report.activeCoursesCount} Active Course${report.activeCoursesCount === 1 ? '' : 's'}`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = MARGIN_X + idx * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, cursor.y, boxW, 20, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(kpi.label.toUpperCase()), x + 3, cursor.y + 5.5);

    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfText(kpi.value), x + 3, cursor.y + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdfText(kpi.sub), x + 3, cursor.y + 17.5);
  });

  cursor.y += 26;

  // Course Summary Table
  cursor.drawSectionHeader(
    '1. Course Enrolment & Academic Standing Summary',
    'Overview of completion rate, material mastery, released grades, and active study duration.'
  );

  if (report.courses.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No course enrolments recorded for this learner.', MARGIN_X, cursor.y);
    cursor.y += 8;
  } else {
    cursor.drawTable(
      ['Course Title', 'Academy', 'Done', 'Completion', 'Materials', 'Avg Grade', 'Study Time', 'Status'],
      report.courses.map((c) => [
        c.courseTitle,
        c.serviceId,
        `${c.completedUnits}/${c.totalUnits}`,
        `${c.completionPercent}%`,
        `${c.completedStudyMaterials}/${c.totalStudyMaterials}`,
        c.averageGradePercent !== null ? `${c.averageGradePercent}% (${c.gradeLetter})` : 'Pending',
        formatStudyDurationHuman(c.totalStudyTimeSeconds),
        c.status,
      ]),
      [48, 24, 14, 18, 18, 22, 18, 18]
    );
  }

  // Unit-by-Unit Detailed Breakdown
  report.courses.forEach((course, cIdx) => {
    cursor.drawSectionHeader(
      `${cIdx + 2}. Module-by-Module Milestone Breakdown: ${course.courseTitle}`,
      `Access: ${course.accessScope === 'partial_units' ? 'Partial Modules' : 'Full Course'} | Enrolled: ${safeFormatDate(course.enrolledAt)}`
    );

    if (course.units.length === 0) {
      cursor.ensureSpace(10);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text('No syllabus modules configured yet for this course.', MARGIN_X, cursor.y);
      cursor.y += 7;
    } else {
      cursor.drawTable(
        ['Module', 'Academic Term', 'Ownership', 'Materials', 'Assessments', 'Grade Avg', 'Study Time', 'Status'],
        course.units.map((u) => [
          [u.moduleLabel, formatUnitLabel(u.unitNumber - 1, u.unitTitle, u.numberLabel)].filter(Boolean).join('\n'),
          `${u.year} / ${u.semester}`,
          u.isOwned ? 'Unlocked' : 'Locked Fee',
          `${u.materialsCompleted}/${u.materialsTotal}`,
          `${u.assessmentsSubmitted}/${u.assessmentsTotal}`,
          u.averageGradePercent !== null
            ? `${u.averageGradePercent}% (${percentageToGradeLetter(u.averageGradePercent)})`
            : '-',
          formatStudyDurationHuman(u.timeSpentSeconds),
          u.isCompleted ? 'Completed' : u.isOwned ? 'In Progress' : 'Not Unlocked',
        ]),
        [46, 26, 18, 16, 19, 19, 17, 19]
      );
    }
  });

  addFooters(doc, `${brandName} Official Academic Progress Report`, generatedReadable);

  const slug = (report.learnerName || 'learner')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`Sportech-Progress-Report-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function downloadCohortProgressSummaryPdf(
  reports: LearnerOverallReport[],
  summary: CohortSummaryMetrics,
  scopeTitle = 'All Academies',
  brandName = 'Sportech Education'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedReadable = safeFormatDateTime(new Date());

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, PAGE_W, 42, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 42, PAGE_W, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(167, 243, 208);
  doc.text(sanitizePdfText(brandName.toUpperCase()), MARGIN_X, 13);

  doc.setFontSize(16.5);
  doc.setTextColor(255, 255, 255);
  doc.text('COHORT PROGRESS TRACKING & REPORTING', MARGIN_X, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    sanitizePdfText(`Scope: ${scopeTitle} | Learners Tracked: ${summary.totalLearners}`),
    MARGIN_X,
    30
  );
  doc.setFontSize(8.5);
  doc.text(sanitizePdfText(`Generated: ${generatedReadable}`), MARGIN_X, 36.5);

  const cursor = new ReportPdfCursor(doc);
  cursor.y = 52;

  const boxW = (CONTENT_W - 9) / 4;
  const kpis = [
    {
      label: 'Tracked Learners',
      value: `${summary.totalLearners}`,
      sub: `${summary.totalEnrolments} Active Enrolments`,
    },
    {
      label: 'Cohort Completion',
      value: `${summary.avgCompletionPercent}%`,
      sub: `${summary.completedCoursesCount} Completed Courses`,
    },
    {
      label: 'Cohort Grade Avg',
      value:
        summary.avgApprovedGradePercent !== null
          ? `${summary.avgApprovedGradePercent}% (${percentageToGradeLetter(summary.avgApprovedGradePercent)})`
          : 'Pending',
      sub: 'Released Faculty Marks',
    },
    {
      label: 'Needs Attention',
      value: `${summary.needsAttentionCount}`,
      sub: `${formatStudyDurationHuman(summary.totalStudyTimeSeconds)} Total Study`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = MARGIN_X + idx * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, cursor.y, boxW, 20, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(kpi.label.toUpperCase()), x + 3, cursor.y + 5.5);

    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfText(kpi.value), x + 3, cursor.y + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdfText(kpi.sub), x + 3, cursor.y + 17.5);
  });

  cursor.y += 26;

  cursor.drawSectionHeader(
    'Learner Cohort Progress Roster',
    'Sorted by most recent study engagement. Includes modules completed, verified materials, approved average, and study time.'
  );

  if (reports.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No learners match the current filter criteria.', MARGIN_X, cursor.y);
  } else {
    cursor.drawTable(
      ['Learner', 'Email', 'Courses', 'Done', 'Completion', 'Materials', 'Avg Grade', 'Study Time', 'Standing'],
      reports.map((r) => [
        r.learnerName,
        r.learnerEmail,
        `${r.activeCoursesCount}`,
        `${r.completedUnitsTotal}/${r.totalUnitsAcrossCourses}`,
        `${r.overallCompletionPercent}%`,
        `${r.completedStudyMaterials}/${r.totalStudyMaterials}`,
        r.overallAverageGradePercent !== null
          ? `${r.overallAverageGradePercent}% (${r.overallGradeLetter})`
          : 'Pending',
        formatStudyDurationHuman(r.totalStudyTimeSeconds),
        r.standingStatus,
      ]),
      [30, 38, 13, 15, 18, 17, 19, 15, 15]
    );
  }

  addFooters(doc, `${brandName} Cohort Progress Report (${scopeTitle})`, generatedReadable);

  const slugScope = scopeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  doc.save(`Sportech-Cohort-Progress-${slugScope}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
