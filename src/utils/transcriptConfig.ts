import {
  Course,
  IssuedTranscript,
  TranscriptCourseEntry,
  TranscriptType,
  TranscriptUnitGradeEntry,
} from '../types';
import { ACADEMY_CERTIFICATE_THEMES } from './certificateConfig';
import {
  LearnerCourseReport,
  percentageToGradeLetter,
} from './learnerProgressReporting';
import { getSiteOrigin } from './siteOrigin';

export const TRANSCRIPT_GPA_SCALE = '4.00 Scale';

export const TRANSCRIPT_GRADING_LEGEND = [
  { grade: 'A', range: '85–100%', points: '4.00', label: 'Distinction' },
  { grade: 'B', range: '70–84%', points: '3.00', label: 'Merit / Honours' },
  { grade: 'C', range: '55–69%', points: '2.00', label: 'Credit' },
  { grade: 'D', range: '40–54%', points: '1.00', label: 'Pass' },
  { grade: 'F', range: '0–39%', points: '0.00', label: 'Below Standard' },
  { grade: 'P', range: 'Ungraded', points: '—', label: 'Module Completed (Credit)' },
];

export function scoreToGradePoint(scorePercent: number | null | undefined): number | undefined {
  if (scorePercent === null || scorePercent === undefined || !Number.isFinite(scorePercent)) {
    return undefined;
  }
  const letter = percentageToGradeLetter(scorePercent);
  switch (letter) {
    case 'A':
      return 4.0;
    case 'B':
      return 3.0;
    case 'C':
      return 2.0;
    case 'D':
      return 1.0;
    case 'F':
      return 0.0;
    default:
      return undefined;
  }
}

export function gradePointToStanding(gpa: number | null | undefined): string {
  if (gpa === null || gpa === undefined || !Number.isFinite(gpa)) {
    return 'Credit / Progress Record';
  }
  if (gpa >= 3.6) return 'First Class Standing';
  if (gpa >= 3.0) return 'Second Class Upper Standing';
  if (gpa >= 2.0) return 'Good Academic Standing';
  if (gpa >= 1.0) return 'Pass Standing';
  return 'Academic Probation';
}

function fnv1a32(input: string, seedOffset = 0x811c9dc5): number {
  let hash = seedOffset >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function canonicalSerializeTranscriptCourses(courses: TranscriptCourseEntry[]): string {
  return courses
    .map((c) => {
      const unitsSig = (c.units || [])
        .map(
          (u) =>
            `${u.lessonId}:${u.unitNumber}:${u.isCompleted ? 1 : 0}:${
              u.scorePercent ?? 'N'
            }:${u.gradeLetter}:${u.gradePoint ?? 'N'}`
        )
        .join(',');
      return `${c.courseId}|${c.completedUnits}/${c.totalUnits}|${
        c.courseGpa ?? 'N'
      }|[${unitsSig}]`;
    })
    .join(';');
}

export function buildTranscriptVerificationId(input: {
  transcriptType: TranscriptType;
  userId: string;
  scopeCourseId?: string;
  courses: TranscriptCourseEntry[];
}): string {
  const typeTag = input.transcriptType === 'full' ? 'FUL' : 'PRT';
  const cleanUid = (input.userId || 'SCHOLAR').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanScope = (input.scopeCourseId || 'ALLCOURSES')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();

  const uidPart = cleanUid.slice(0, 4).padEnd(4, 'X');
  const scopePart = cleanScope.slice(0, 4).padEnd(4, 'A');

  const snapshotSeed = `${typeTag}::${input.userId}::${
    input.scopeCourseId || 'ALL'
  }::${canonicalSerializeTranscriptCourses(input.courses)}`;
  const digestA = fnv1a32(snapshotSeed, 0x811c9dc5)
    .toString(36)
    .toUpperCase()
    .padStart(6, '0')
    .slice(0, 4);
  const digestB = fnv1a32(`SPT-TRN-SEAL::${snapshotSeed}`, 0x9e3779b9)
    .toString(36)
    .toUpperCase()
    .padStart(6, '0')
    .slice(0, 4);

  return `SPT-TRN-${typeTag}-${uidPart}${scopePart}-${digestA}${digestB}`;
}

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

export function isValidTranscriptIdFormat(transcriptId: string): boolean {
  const clean = normalizeTranscriptId(transcriptId);
  return /^SPT-TRN-(PRT|FUL)-[A-Z0-9]{6,12}-[A-Z0-9]{4,12}$/.test(clean) && clean.length <= 64;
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

export function computeTranscriptSecurityFingerprint(input: {
  verificationId: string;
  userId: string;
  transcriptType: TranscriptType;
  studentName: string;
  issuedAt: string;
  cgpa?: number;
  courses: TranscriptCourseEntry[];
}): string {
  const canonical = [
    normalizeTranscriptId(input.verificationId),
    (input.userId || '').trim(),
    input.transcriptType,
    (input.studentName || '').trim().toUpperCase(),
    (input.issuedAt || '').trim(),
    input.cgpa !== undefined ? input.cgpa.toFixed(2) : 'NONE',
    canonicalSerializeTranscriptCourses(input.courses),
  ].join('|');

  const p1 = fnv1a32(canonical, 0x811c9dc5).toString(16).toUpperCase().padStart(8, '0');
  const p2 = fnv1a32(`TRN-SIG2::${canonical}`, 0x050c5d1f)
    .toString(16)
    .toUpperCase()
    .padStart(8, '0');
  return `${p1}-${p2}`;
}

export function buildAcademicTranscriptDraft(params: {
  userId: string;
  studentName: string;
  courseReports: LearnerCourseReport[];
  coursesMap?: Record<string, Course>;
  scopeCourseId?: string;
}): IssuedTranscript | null {
  const { userId, studentName, courseReports, coursesMap = {}, scopeCourseId } = params;

  const scopedReports = scopeCourseId
    ? courseReports.filter((r) => r.courseId === scopeCourseId && r.enrolmentStatus !== 'cancelled')
    : courseReports.filter((r) => r.enrolmentStatus !== 'cancelled' && r.completedUnits > 0);

  if (scopedReports.length === 0) return null;

  const transcriptCourses: TranscriptCourseEntry[] = scopedReports
    .slice(0, 50)
    .map((report) => {
      const courseMeta = coursesMap[report.courseId];
      const units: TranscriptUnitGradeEntry[] = report.units.slice(0, 400).map((u) => {
        const hasScore = u.averageGradePercent !== null && Number.isFinite(u.averageGradePercent);
        const letter = hasScore
          ? percentageToGradeLetter(u.averageGradePercent)
          : u.isCompleted
          ? 'P'
          : 'IP';
        const gp = hasScore ? scoreToGradePoint(u.averageGradePercent) : undefined;
        const termLabel = [u.year, u.semester].filter(Boolean).join(' · ') || undefined;

        const completionLabel = u.isCompleted
          ? hasScore
            ? 'Completed & Graded'
            : 'Completed (Credit)'
          : u.materialsCompleted > 0 || u.assessmentsSubmitted > 0
          ? 'In Progress'
          : 'Enrolled';

        return {
          lessonId: u.lessonId,
          unitNumber: u.unitNumber,
          ...(u.numberLabel ? { numberLabel: u.numberLabel } : {}),
          ...(u.moduleLabel ? { moduleLabel: u.moduleLabel } : {}),
          unitTitle: u.unitTitle,
          ...(termLabel ? { termLabel } : {}),
          isCompleted: u.isCompleted,
          completionLabel,
          ...(u.completedAt ? { completedAt: u.completedAt } : {}),
          assessmentsSubmitted: u.assessmentsSubmitted,
          assessmentsGraded: u.assessmentsGraded,
          ...(hasScore ? { scorePercent: Math.round(u.averageGradePercent!) } : {}),
          gradeLetter: letter,
          ...(gp !== undefined ? { gradePoint: gp } : {}),
        };
      });

      const gradedUnits = units.filter((u) => u.gradePoint !== undefined);
      let courseGpa: number | undefined;
      let courseAvgPercent: number | undefined;
      let courseGradeLetter = 'P';

      if (gradedUnits.length > 0) {
        const gpaSum = gradedUnits.reduce((sum, u) => sum + (u.gradePoint ?? 0), 0);
        courseGpa = Number((gpaSum / gradedUnits.length).toFixed(2));
        const pctSum = gradedUnits.reduce((sum, u) => sum + (u.scorePercent ?? 0), 0);
        courseAvgPercent = Math.round(pctSum / gradedUnits.length);
        courseGradeLetter = percentageToGradeLetter(courseAvgPercent);
      } else if (report.averageGradePercent !== null && Number.isFinite(report.averageGradePercent)) {
        courseAvgPercent = Math.round(report.averageGradePercent);
        courseGradeLetter = percentageToGradeLetter(courseAvgPercent);
        courseGpa = scoreToGradePoint(courseAvgPercent);
      } else if (report.completedUnits === 0) {
        courseGradeLetter = 'IP';
      }

      return {
        courseId: report.courseId,
        courseTitle: report.courseTitle,
        serviceId: report.serviceId,
        ...(report.category ? { category: report.category } : {}),
        ...(courseMeta?.instructorName ? { instructorName: courseMeta.instructorName } : {}),
        completedUnits: report.completedUnits,
        totalUnits: report.totalUnits,
        completionPercent: report.completionPercent,
        gradedUnitsCount: gradedUnits.length > 0 ? gradedUnits.length : courseGpa !== undefined ? 1 : 0,
        ...(courseAvgPercent !== undefined ? { courseAveragePercent: courseAvgPercent } : {}),
        courseGradeLetter,
        ...(courseGpa !== undefined ? { courseGpa } : {}),
        courseStanding: gradePointToStanding(courseGpa),
        units,
      };
    });

  const completedUnitsTotal = transcriptCourses.reduce((sum, c) => sum + c.completedUnits, 0);
  const totalUnitsAcrossScope = transcriptCourses.reduce((sum, c) => sum + c.totalUnits, 0);

  if (completedUnitsTotal < 1) {
    return null;
  }

  const isFullCompletion =
    totalUnitsAcrossScope > 0 && completedUnitsTotal >= totalUnitsAcrossScope;
  const transcriptType: TranscriptType = isFullCompletion ? 'full' : 'partial';

  // Aggregate GPA points across all graded unit entries; fall back to course-level GPAs if units lacked individual tags
  const allUnitGradePoints = transcriptCourses.flatMap((c) =>
    c.units
      .filter((u) => u.gradePoint !== undefined)
      .map((u) => ({
        gp: u.gradePoint as number,
        pct: u.scorePercent as number,
      }))
  );

  let cgpa: number | undefined;
  let overallAveragePercent: number | undefined;
  let gradedUnitsCount = allUnitGradePoints.length;

  if (allUnitGradePoints.length > 0) {
    const gpSum = allUnitGradePoints.reduce((sum, x) => sum + x.gp, 0);
    const pctSum = allUnitGradePoints.reduce((sum, x) => sum + x.pct, 0);
    cgpa = Number((gpSum / allUnitGradePoints.length).toFixed(2));
    overallAveragePercent = Math.round(pctSum / allUnitGradePoints.length);
  } else {
    const courseGpaEntries = transcriptCourses.filter((c) => c.courseGpa !== undefined);
    if (courseGpaEntries.length > 0) {
      gradedUnitsCount = courseGpaEntries.length;
      const gpSum = courseGpaEntries.reduce((sum, c) => sum + (c.courseGpa ?? 0), 0);
      cgpa = Number((gpSum / courseGpaEntries.length).toFixed(2));
      const pctEntries = courseGpaEntries.filter((c) => c.courseAveragePercent !== undefined);
      if (pctEntries.length > 0) {
        overallAveragePercent = Math.round(
          pctEntries.reduce((sum, c) => sum + (c.courseAveragePercent ?? 0), 0) / pctEntries.length
        );
      }
    }
  }

  const overallGradeLetter =
    overallAveragePercent !== undefined ? percentageToGradeLetter(overallAveragePercent) : 'P';

  const verificationId = buildTranscriptVerificationId({
    transcriptType,
    userId,
    scopeCourseId,
    courses: transcriptCourses,
  });

  const cleanStudentName = (studentName || 'Sportech Scholar').trim().slice(0, 120);
  const issuedAt = new Date().toISOString();
  const singleCourse = transcriptCourses.length === 1 ? transcriptCourses[0] : null;
  const scopeLabel = singleCourse
    ? `${ACADEMY_CERTIFICATE_THEMES[singleCourse.serviceId]?.academyDefaultName || 'Sportech Academy'} — ${singleCourse.courseTitle}`
    : `Sportech Education Multi-Course Academic Record (${transcriptCourses.length} Courses)`;

  const securityFingerprint = computeTranscriptSecurityFingerprint({
    verificationId,
    userId,
    transcriptType,
    studentName: cleanStudentName,
    issuedAt,
    cgpa,
    courses: transcriptCourses,
  });

  return {
    id: verificationId,
    verificationId,
    userId,
    studentName: cleanStudentName,
    transcriptType,
    ...(scopeCourseId ? { scopeCourseId } : {}),
    scopeLabel: scopeLabel.slice(0, 220),
    courses: transcriptCourses,
    totalCoursesCount: transcriptCourses.length,
    completedUnitsTotal,
    totalUnitsAcrossScope,
    gradedUnitsCount,
    ...(overallAveragePercent !== undefined ? { overallAveragePercent } : {}),
    overallGradeLetter,
    ...(cgpa !== undefined ? { cgpa } : {}),
    gpaScale: TRANSCRIPT_GPA_SCALE,
    academicStanding: gradePointToStanding(cgpa),
    status: 'active',
    issuedAt,
    issuedBy: 'system_transcript',
    issuedByUid: userId,
    securityFingerprint,
  };
}
