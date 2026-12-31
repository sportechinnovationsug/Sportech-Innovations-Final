import { courseModuleTasks } from './studyParts';
import { moduleGroups, moduleTitle, unitNumber } from './academicStructure';
import {
  Course,
  Enrolment,
  LearningMaterial,
  Lesson,
  Progress,
  ServiceId,
  Submission,
  UserProfile,
} from '../types';
import { isGradeApprovedForLearner, isMaterialVisibleToLearner } from './approvalHelpers';
import { learningSessionTracker } from './learningSessionTracker';
import { getEnrolmentUnitAccess } from './unitPricing';
import { safeFormatDate, safeParseJson, safeStorageGet, sanitizeDownloadFilename } from './safeHelpers';

export type CourseProgressStatus =
  | 'Completed'
  | 'In Progress'
  | 'Just Started'
  | 'At Risk'
  | 'Unenrolled';

export interface UnitProgressDetail {
  lessonId: string;
  unitNumber: number;
  /** Its number in the course: "2.1" for a sub-module, "3" for a module. */
  numberLabel?: string;
  /** "Module 1: Computer Literacy", when it is a sub-module. */
  moduleLabel?: string;
  unitTitle: string;
  year: string;
  semester: string;
  isOwned: boolean;
  isCompleted: boolean;
  completedAt?: string;
  lastStudiedAt?: string;
  materialsTotal: number;
  materialsCompleted: number;
  assessmentsTotal: number;
  assessmentsSubmitted: number;
  assessmentsGraded: number;
  averageGradePercent: number | null;
  timeSpentSeconds: number;
}

export interface LearnerCourseReport {
  enrolmentId: string;
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  category: string;
  enrolmentStatus: Enrolment['status'];
  accessScope: 'full' | 'partial_units' | 'none';
  enrolledAt: string;
  cancelledAt?: string;
  totalUnits: number;
  ownedUnits: number;
  completedUnits: number;
  completionPercent: number;
  /** Every part is complete, and the assessments of the whole modules are handed in. */
  isComplete: boolean;
  totalStudyMaterials: number;
  completedStudyMaterials: number;
  totalAssessments: number;
  submittedAssessments: number;
  gradedAssessments: number;
  pendingGradeApprovals: number;
  averageGradePercent: number | null;
  gradeLetter: 'A' | 'B' | 'C' | 'D' | 'F' | 'N/A';
  totalStudyTimeSeconds: number;
  lastStudiedAt?: string;
  lastMaterialTitle?: string;
  status: CourseProgressStatus;
  units: UnitProgressDetail[];
}

export interface LearnerOverallReport {
  userId: string;
  learnerName: string;
  learnerEmail: string;
  learnerTrack?: string;
  generatedAtIso: string;
  totalEnrolledCourses: number;
  activeCoursesCount: number;
  completedCoursesCount: number;
  totalUnitsAcrossCourses: number;
  completedUnitsTotal: number;
  overallCompletionPercent: number;
  totalStudyMaterials: number;
  completedStudyMaterials: number;
  totalAssessments: number;
  submittedAssessments: number;
  gradedAssessments: number;
  pendingGradeApprovals: number;
  overallAverageGradePercent: number | null;
  overallGradeLetter: 'A' | 'B' | 'C' | 'D' | 'F' | 'N/A';
  totalStudyTimeSeconds: number;
  lastActivityAt?: string;
  standingStatus: 'Completed' | 'On Track' | 'Needs Attention' | 'Just Started';
  courses: LearnerCourseReport[];
}

export interface CohortSummaryMetrics {
  totalLearners: number;
  totalEnrolments: number;
  completedCoursesCount: number;
  avgCompletionPercent: number;
  avgApprovedGradePercent: number | null;
  needsAttentionCount: number;
  totalStudyTimeSeconds: number;
}

export function percentageToGradeLetter(
  percentage: number | null | undefined
): 'A' | 'B' | 'C' | 'D' | 'F' | 'N/A' {
  if (percentage === null || percentage === undefined || Number.isNaN(percentage)) {
    return 'N/A';
  }
  if (percentage >= 85) return 'A';
  if (percentage >= 70) return 'B';
  if (percentage >= 55) return 'C';
  if (percentage >= 40) return 'D';
  return 'F';
}

export function formatStudyDurationHuman(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s === 0) return '0m';
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return `${secs}s`;
}

function isAssessmentMaterialItem(m: LearningMaterial): boolean {
  if (m.isGradable === true) return true;
  if (m.isGradable === false) return false;
  return m.type === 'assignment' || m.type === 'quiz' || m.type === 'test' || m.type === 'project';
}

function readLocalCompletionSets(userId: string): {
  readIds: Set<string>;
  watchedIds: Set<string>;
} {
  const readIds = new Set<string>();
  const watchedIds = new Set<string>();
  if (typeof window === 'undefined' || !userId) {
    return { readIds, watchedIds };
  }
  const parsedReads = safeParseJson<unknown[]>(safeStorageGet(`sportech_read_materials_${userId}`), []);
  if (Array.isArray(parsedReads)) parsedReads.forEach((id) => readIds.add(String(id)));
  const parsedWatched = safeParseJson<unknown[]>(safeStorageGet(`sportech_watched_videos_${userId}`), []);
  if (Array.isArray(parsedWatched)) parsedWatched.forEach((id) => watchedIds.add(String(id)));
  return { readIds, watchedIds };
}

function computeSubmissionPercentage(sub: Submission): number | null {
  if (typeof sub.percentage === 'number' && Number.isFinite(sub.percentage)) {
    return Math.max(0, Math.min(100, Math.round(sub.percentage)));
  }
  if (typeof sub.score === 'number' && typeof sub.maxScore === 'number' && sub.maxScore > 0) {
    return Math.max(0, Math.min(100, Math.round((sub.score / sub.maxScore) * 100)));
  }
  return null;
}

function maxIsoDate(dates: (string | undefined)[]): string | undefined {
  const valid = dates.filter((d): d is string => Boolean(d && !Number.isNaN(Date.parse(d))));
  if (valid.length === 0) return undefined;
  return valid.sort((a, b) => Date.parse(b) - Date.parse(a))[0];
}

export interface BuildLearnerReportParams {
  userId: string;
  learnerName: string;
  learnerEmail: string;
  learnerTrack?: string;
  enrolments: Enrolment[];
  coursesMap: Record<string, Course>;
  lessonsMap: Record<string, Lesson[]>;
  progressRecords: Progress[];
  materials: LearningMaterial[];
  submissions: Submission[];
  includeCancelledEnrolments?: boolean;
  includeLocalBrowserTracking?: boolean;
  filterServiceId?: ServiceId | 'all';
}

export function buildLearnerProgressReport(
  params: BuildLearnerReportParams
): LearnerOverallReport {
  const {
    userId,
    learnerName,
    learnerEmail,
    learnerTrack,
    enrolments,
    coursesMap,
    lessonsMap,
    progressRecords,
    materials,
    submissions,
    includeCancelledEnrolments = false,
    includeLocalBrowserTracking = false,
    filterServiceId = 'all',
  } = params;

  const userEnrolments = enrolments.filter(
    (e) =>
      e.userId === userId &&
      e.status !== 'pending_payment' && // a payment request is not an enrolment yet (task 4.1)
      (includeCancelledEnrolments || e.status !== 'cancelled') &&
      (filterServiceId === 'all' || e.serviceId === filterServiceId)
  );

  const userProgress = progressRecords.filter((p) => p.userId === userId);
  const userSubmissions = submissions.filter((s) => s.userId === userId);
  const localSets = includeLocalBrowserTracking
    ? readLocalCompletionSets(userId)
    : { readIds: new Set<string>(), watchedIds: new Set<string>() };

  // Pre-collect completed material IDs synced in Firestore progress records
  const firestoreReadIds = new Set<string>();
  const firestoreWatchedIds = new Set<string>();
  userProgress.forEach((p) => {
    p.completedMaterialIds?.forEach((id) => firestoreReadIds.add(id));
    p.watchedVideoIds?.forEach((id) => firestoreWatchedIds.add(id));
  });

  const mergedReadIds = new Set([...firestoreReadIds, ...localSets.readIds]);
  const mergedWatchedIds = new Set([...firestoreWatchedIds, ...localSets.watchedIds]);

  const courseReports: LearnerCourseReport[] = userEnrolments.map((enrolment) => {
    const course = coursesMap[enrolment.courseId];
    const courseLessons = [...(lessonsMap[enrolment.courseId] || [])].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    const courseProgress = userProgress.filter((p) => p.courseId === enrolment.courseId);
    const accessInfo = getEnrolmentUnitAccess(enrolment, courseLessons, false);

    // Visible published + approved materials for this course
    const courseMaterials = materials.filter(
      (m) => m.courseId === enrolment.courseId && isMaterialVisibleToLearner(m)
    );
    const courseStudyMaterials = courseMaterials.filter((m) => !isAssessmentMaterialItem(m));
    const courseAssessments = courseMaterials.filter((m) => isAssessmentMaterialItem(m));
    const courseSubmissions = userSubmissions.filter((s) => s.courseId === enrolment.courseId);

    const groups = moduleGroups(courseLessons, course);
    // The database leaves out the name of a part that the learner may not see yet. Such a part counts, but is not listed.
    const units: UnitProgressDetail[] = courseLessons.flatMap((lesson, idx) => {
      if (!lesson.title) return [];
      const prog = courseProgress.find((p) => p.lessonId === lesson.id);
      const unitMats = courseStudyMaterials.filter((m) => m.lessonId === lesson.id);
      const unitAssessments = courseAssessments.filter((m) => m.lessonId === lesson.id);

      const unitMatCompletedCount = unitMats.filter((m) =>
        m.type === 'video' ? mergedWatchedIds.has(m.id) : mergedReadIds.has(m.id)
      ).length;

      const unitAssessmentIds = new Set(unitAssessments.map((a) => a.id));
      const unitSubs = courseSubmissions.filter(
        (s) => s.lessonId === lesson.id || unitAssessmentIds.has(s.materialId)
      );
      const submittedUnitMatIds = new Set(unitSubs.map((s) => s.materialId));
      const approvedGradedSubs = unitSubs.filter((s) => isGradeApprovedForLearner(s));
      const gradePercents = approvedGradedSubs
        .map(computeSubmissionPercentage)
        .filter((v): v is number => v !== null);

      const avgUnitGrade =
        gradePercents.length > 0
          ? Math.round(gradePercents.reduce((sum, v) => sum + v, 0) / gradePercents.length)
          : null;

      // Compute unit study time from Firestore map + timeSpentSeconds + localStorage tracking
      let firestoreUnitSeconds = 0;
      if (prog?.materialTimeSeconds) {
        firestoreUnitSeconds = Object.values(prog.materialTimeSeconds).reduce(
          (sum, val) => sum + (Number.isFinite(val) ? val : 0),
          0
        );
      }
      firestoreUnitSeconds = Math.max(firestoreUnitSeconds, prog?.timeSpentSeconds || 0);

      let localUnitSeconds = 0;
      if (includeLocalBrowserTracking) {
        unitMats.forEach((m) => {
          const mp = learningSessionTracker.getMaterialProgress(userId, enrolment.courseId, m.id);
          localUnitSeconds += mp.timeSpentSeconds || 0;
        });
      }

      const unitSeconds = Math.max(firestoreUnitSeconds, localUnitSeconds);

      return {
        lessonId: lesson.id,
        unitNumber: idx + 1,
        numberLabel: unitNumber(lesson.id, courseLessons, course),
        moduleLabel: groups.filter((g) => g.units.some((u) => u.unit.id === lesson.id)).map((g) => moduleTitle(g, course))[0] || '',
        unitTitle: lesson.title,
        year: lesson.year || course?.year || 'Year 1',
        semester: lesson.semester || course?.semester || 'Semester 1',
        isOwned: accessInfo.ownedUnitIds.has(lesson.id),
        isCompleted: prog?.completionStatus === 'completed',
        completedAt: prog?.completedAt,
        lastStudiedAt: prog?.lastStudiedAt || prog?.updatedAt,
        materialsTotal: unitMats.length,
        materialsCompleted: unitMatCompletedCount,
        assessmentsTotal: unitAssessments.length,
        assessmentsSubmitted: submittedUnitMatIds.size,
        assessmentsGraded: approvedGradedSubs.length,
        averageGradePercent: avgUnitGrade,
        timeSpentSeconds: unitSeconds,
      };
    });

    const totalUnits = courseLessons.length;
    const completedUnits = units.filter((u) => u.isCompleted).length;
    const completionPercent =
      totalUnits > 0 ? Math.min(100, Math.round((completedUnits / totalUnits) * 100)) : 0;

    const moduleTasks = courseModuleTasks(course, { courseId: enrolment.courseId, lessons: courseLessons, materials: courseAssessments, submissions: courseSubmissions, userId });
    const isComplete = completionPercent >= 100 && moduleTasks.done >= moduleTasks.total;

    const completedStudyMaterials = courseStudyMaterials.filter((m) =>
      m.type === 'video' ? mergedWatchedIds.has(m.id) : mergedReadIds.has(m.id)
    ).length;

    const submittedMatIds = new Set(courseSubmissions.map((s) => s.materialId));
    const approvedCourseGrades = courseSubmissions.filter((s) => isGradeApprovedForLearner(s));
    const pendingGradeApprovals = courseSubmissions.filter(
      (s) => s.status === 'graded' && s.gradeApprovalStatus === 'pending_approval'
    ).length;

    const courseGradePercents = approvedCourseGrades
      .map(computeSubmissionPercentage)
      .filter((v): v is number => v !== null);

    const averageGradePercent =
      courseGradePercents.length > 0
        ? Math.round(
            courseGradePercents.reduce((sum, v) => sum + v, 0) / courseGradePercents.length
          )
        : null;

    const totalStudyTimeSeconds = units.reduce((sum, u) => sum + u.timeSpentSeconds, 0);

    const lastStudiedAt = maxIsoDate([
      ...courseProgress.map((p) => p.lastStudiedAt || p.completedAt || p.updatedAt),
      ...courseSubmissions.map((s) => s.submittedAt),
    ]);

    const latestProgressWithMat = [...courseProgress]
      .filter((p) => Boolean(p.lastMaterialTitle))
      .sort((a, b) =>
        (b.lastStudiedAt || b.updatedAt || '').localeCompare(a.lastStudiedAt || a.updatedAt || '')
      )[0];

    const daysSinceLastActivity = lastStudiedAt
      ? (Date.now() - Date.parse(lastStudiedAt)) / (1000 * 60 * 60 * 24)
      : (Date.now() - Date.parse(enrolment.enrolledAt || new Date().toISOString())) /
        (1000 * 60 * 60 * 24);

    let status: CourseProgressStatus = 'Just Started';
    if (enrolment.status === 'cancelled') {
      status = 'Unenrolled';
    } else if (isComplete) {
      status = 'Completed';
    } else if (
      (averageGradePercent !== null && averageGradePercent < 50) ||
      (daysSinceLastActivity > 14 && completionPercent < 100)
    ) {
      status = 'At Risk';
    } else if (
      completedUnits > 0 ||
      completedStudyMaterials > 0 ||
      submittedMatIds.size > 0 ||
      totalStudyTimeSeconds > 60
    ) {
      status = 'In Progress';
    }

    return {
      enrolmentId: enrolment.id,
      courseId: enrolment.courseId,
      courseTitle: course?.title || enrolment.courseTitle || 'Sportech Course',
      serviceId: (course?.serviceId || enrolment.serviceId) as ServiceId,
      category: course?.category || 'Academy Curriculum',
      enrolmentStatus: enrolment.status,
      accessScope: accessInfo.accessScope,
      enrolledAt: enrolment.enrolledAt,
      cancelledAt: enrolment.cancelledAt,
      totalUnits,
      ownedUnits: accessInfo.ownedUnitIds.size,
      completedUnits,
      completionPercent,
      isComplete,
      totalStudyMaterials: courseStudyMaterials.length,
      completedStudyMaterials,
      totalAssessments: courseAssessments.length,
      submittedAssessments: submittedMatIds.size,
      gradedAssessments: approvedCourseGrades.length,
      pendingGradeApprovals,
      averageGradePercent,
      gradeLetter: percentageToGradeLetter(averageGradePercent),
      totalStudyTimeSeconds,
      lastStudiedAt,
      lastMaterialTitle: latestProgressWithMat?.lastMaterialTitle,
      status,
      units,
    };
  });

  const activeCourses = courseReports.filter((c) => c.enrolmentStatus !== 'cancelled');
  const completedCoursesCount = activeCourses.filter((c) => c.isComplete).length;
  const totalUnitsAcrossCourses = activeCourses.reduce((sum, c) => sum + c.totalUnits, 0);
  const completedUnitsTotal = activeCourses.reduce((sum, c) => sum + c.completedUnits, 0);

  const overallCompletionPercent =
    activeCourses.length > 0
      ? Math.round(
          activeCourses.reduce((sum, c) => sum + c.completionPercent, 0) / activeCourses.length
        )
      : 0;

  const totalStudyMaterials = activeCourses.reduce((sum, c) => sum + c.totalStudyMaterials, 0);
  const completedStudyMaterials = activeCourses.reduce(
    (sum, c) => sum + c.completedStudyMaterials,
    0
  );
  const totalAssessments = activeCourses.reduce((sum, c) => sum + c.totalAssessments, 0);
  const submittedAssessments = activeCourses.reduce((sum, c) => sum + c.submittedAssessments, 0);
  const gradedAssessments = activeCourses.reduce((sum, c) => sum + c.gradedAssessments, 0);
  const pendingGradeApprovals = activeCourses.reduce((sum, c) => sum + c.pendingGradeApprovals, 0);

  const courseGradeAverages = activeCourses
    .map((c) => c.averageGradePercent)
    .filter((v): v is number => v !== null);
  const overallAverageGradePercent =
    courseGradeAverages.length > 0
      ? Math.round(
          courseGradeAverages.reduce((sum, v) => sum + v, 0) / courseGradeAverages.length
        )
      : null;

  const totalStudyTimeSeconds = courseReports.reduce((sum, c) => sum + c.totalStudyTimeSeconds, 0);
  const lastActivityAt = maxIsoDate(courseReports.map((c) => c.lastStudiedAt));

  let standingStatus: LearnerOverallReport['standingStatus'] = 'Just Started';
  if (activeCourses.length > 0 && completedCoursesCount === activeCourses.length) {
    standingStatus = 'Completed';
  } else if (activeCourses.some((c) => c.status === 'At Risk')) {
    standingStatus = 'Needs Attention';
  } else if (overallCompletionPercent > 0 || completedStudyMaterials > 0 || submittedAssessments > 0) {
    standingStatus = 'On Track';
  }

  return {
    userId,
    learnerName,
    learnerEmail,
    learnerTrack,
    generatedAtIso: new Date().toISOString(),
    totalEnrolledCourses: courseReports.length,
    activeCoursesCount: activeCourses.length,
    completedCoursesCount,
    totalUnitsAcrossCourses,
    completedUnitsTotal,
    overallCompletionPercent,
    totalStudyMaterials,
    completedStudyMaterials,
    totalAssessments,
    submittedAssessments,
    gradedAssessments,
    pendingGradeApprovals,
    overallAverageGradePercent,
    overallGradeLetter: percentageToGradeLetter(overallAverageGradePercent),
    totalStudyTimeSeconds,
    lastActivityAt,
    standingStatus,
    courses: courseReports,
  };
}

export interface BuildCohortReportsParams {
  users: UserProfile[];
  enrolments: Enrolment[];
  courses: Course[];
  lessonsMap: Record<string, Lesson[]>;
  progressRecords: Progress[];
  materials: LearningMaterial[];
  submissions: Submission[];
  allowedServices?: ServiceId[] | 'all';
  includeCancelledEnrolments?: boolean;
}

export function buildCohortProgressReports(
  params: BuildCohortReportsParams
): {
  learnerReports: LearnerOverallReport[];
  summary: CohortSummaryMetrics;
} {
  const {
    users,
    enrolments,
    courses,
    lessonsMap,
    progressRecords,
    materials,
    submissions,
    allowedServices = 'all',
    includeCancelledEnrolments = false,
  } = params;

  const coursesMap: Record<string, Course> = {};
  courses.forEach((c) => {
    coursesMap[c.id] = c;
  });

  const usersMap: Record<string, UserProfile> = {};
  users.forEach((u) => {
    usersMap[u.uid] = u;
  });

  const visibleServiceSet =
    allowedServices === 'all' ? null : new Set<ServiceId>(allowedServices);

  // Collect all unique learner IDs who have enrolments in allowed services & scoped courses
  const relevantEnrolments = enrolments.filter(
    (e) =>
      e.status !== 'pending_payment' &&
      (includeCancelledEnrolments || e.status !== 'cancelled') &&
      (!visibleServiceSet || visibleServiceSet.has(e.serviceId)) &&
      Boolean(coursesMap[e.courseId])
  );

  const learnerIds = Array.from(new Set(relevantEnrolments.map((e) => e.userId)));

  const learnerReports: LearnerOverallReport[] = learnerIds
    .map((uid) => {
      const u = usersMap[uid];
      // Look up best fallback name/email from submissions if user profile wasn't fetched
      const sampleSub = submissions.find((s) => s.userId === uid);
      const learnerName =
        u?.displayName ||
        sampleSub?.learnerName ||
        u?.email?.split('@')[0] ||
        `Learner (${uid.slice(0, 6)})`;
      const learnerEmail = u?.email || sampleSub?.learnerEmail || '—';

      const scopedEnrolments = relevantEnrolments.filter((e) => e.userId === uid);

      return buildLearnerProgressReport({
        userId: uid,
        learnerName,
        learnerEmail,
        learnerTrack: u?.learnerCategories,
        enrolments: scopedEnrolments,
        coursesMap,
        lessonsMap,
        progressRecords,
        materials,
        submissions,
        includeCancelledEnrolments,
        includeLocalBrowserTracking: false,
      });
    })
    .filter((r) => r.courses.length > 0)
    .sort((a, b) => {
      const actDiff = (b.lastActivityAt || '').localeCompare(a.lastActivityAt || '');
      if (actDiff !== 0) return actDiff;
      return b.overallCompletionPercent - a.overallCompletionPercent;
    });

  const allCourseRows = learnerReports.flatMap((r) =>
    r.courses.filter((c) => c.enrolmentStatus !== 'cancelled')
  );
  const gradeVals = allCourseRows
    .map((c) => c.averageGradePercent)
    .filter((v): v is number => v !== null);

  const summary: CohortSummaryMetrics = {
    totalLearners: learnerReports.length,
    totalEnrolments: allCourseRows.length,
    completedCoursesCount: allCourseRows.filter((c) => c.isComplete).length,
    avgCompletionPercent:
      allCourseRows.length > 0
        ? Math.round(
            allCourseRows.reduce((sum, c) => sum + c.completionPercent, 0) / allCourseRows.length
          )
        : 0,
    avgApprovedGradePercent:
      gradeVals.length > 0
        ? Math.round(gradeVals.reduce((sum, v) => sum + v, 0) / gradeVals.length)
        : null,
    needsAttentionCount: learnerReports.filter((r) => r.standingStatus === 'Needs Attention')
      .length,
    totalStudyTimeSeconds: learnerReports.reduce((sum, r) => sum + r.totalStudyTimeSeconds, 0),
  };

  return { learnerReports, summary };
}

export function escapeCsvCell(val: string | number | null | undefined): string {
  const raw = val === null || val === undefined ? '' : String(val);
  const formulaSafe = /^[\s\u0000-\u001f]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

function triggerCsvDownload(filename: string, headers: string[], rows: (string | number | null)[][]) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeDownloadFilename(filename, 'sportech-report.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadLearnerProgressCsv(report: LearnerOverallReport): void {
  const headers = [
    'Learner Name',
    'Email',
    'Course Title',
    'Academy',
    'Category',
    'Enrolment Status',
    'Access Scope',
    'Modules or Sub-modules Completed',
    'Total Modules or Sub-modules',
    'Completion %',
    'Study Materials Completed',
    'Total Study Materials',
    'Assessments Submitted',
    'Approved Graded Count',
    'Average Grade %',
    'Grade Letter',
    'Study Time',
    'Status',
    'Last Activity',
  ];

  const rows = report.courses.map((c) => [
    report.learnerName,
    report.learnerEmail,
    c.courseTitle,
    c.serviceId,
    c.category,
    c.enrolmentStatus,
    c.accessScope === 'partial_units' ? 'Partial Modules' : 'Full Course',
    c.completedUnits,
    c.totalUnits,
    `${c.completionPercent}%`,
    c.completedStudyMaterials,
    c.totalStudyMaterials,
    c.submittedAssessments,
    c.gradedAssessments,
    c.averageGradePercent !== null ? `${c.averageGradePercent}%` : 'Pending',
    c.gradeLetter,
    formatStudyDurationHuman(c.totalStudyTimeSeconds),
    c.status,
    c.lastStudiedAt ? safeFormatDate(c.lastStudiedAt, 'en-GB', 'Not recorded') : 'Not recorded',
  ]);

  const slugName = (report.learnerName || 'learner')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`sportech-progress-${slugName}-${dateStamp}.csv`, headers, rows);
}

export function downloadCohortProgressCsv(
  reports: LearnerOverallReport[],
  scopeLabel = 'cohort'
): void {
  const headers = [
    'Learner Name',
    'Email',
    'Standing',
    'Active Courses',
    'Completed Courses',
    'Modules or Sub-modules Completed',
    'Total Modules or Sub-modules',
    'Overall Completion %',
    'Materials Completed',
    'Assessments Graded',
    'Average Grade %',
    'Grade Letter',
    'Total Study Time',
    'Last Activity',
  ];

  const rows = reports.map((r) => [
    r.learnerName,
    r.learnerEmail,
    r.standingStatus,
    r.activeCoursesCount,
    r.completedCoursesCount,
    r.completedUnitsTotal,
    r.totalUnitsAcrossCourses,
    `${r.overallCompletionPercent}%`,
    `${r.completedStudyMaterials}/${r.totalStudyMaterials}`,
    `${r.gradedAssessments}/${r.totalAssessments}`,
    r.overallAverageGradePercent !== null ? `${r.overallAverageGradePercent}%` : 'Pending',
    r.overallGradeLetter,
    formatStudyDurationHuman(r.totalStudyTimeSeconds),
    r.lastActivityAt ? safeFormatDate(r.lastActivityAt, 'en-GB', 'Not recorded') : 'Not recorded',
  ]);

  const slugScope = scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerCsvDownload(`sportech-cohort-progress-${slugScope}-${dateStamp}.csv`, headers, rows);
}

/** What the counted parts are called: sub-modules when a course has them, otherwise modules. */
export const countedPartWord = (courses: { units: Pick<UnitProgressDetail, 'numberLabel'>[] }[]): 'sub-modules' | 'modules' =>
  courses.some((c) => c.units.some((u) => u.numberLabel?.includes('.'))) ? 'sub-modules' : 'modules';
