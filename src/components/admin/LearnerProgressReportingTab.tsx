import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  Course,
  Enrolment,
  LearningMaterial,
  Lesson,
  Progress,
  ServiceId,
  Submission,
  UserProfile,
} from '../../types';
import {
  buildCohortProgressReports,
  CohortSummaryMetrics,
  downloadCohortProgressCsv,
  formatStudyDurationHuman,
  LearnerOverallReport,
  percentageToGradeLetter,
} from '../../utils/learnerProgressReporting';
import { safeFormatDate } from '../../utils/safeHelpers';
import {
  downloadCohortProgressSummaryPdf,
  downloadLearnerProgressReportPdf,
} from '../../utils/learnerProgressPdf';
import { LearnerProgressReportSection } from '../progress/LearnerProgressReportSection';

interface LearnerProgressReportingTabProps {
  isAdmin: boolean;
  selectedService: ServiceId | 'all';
  educatorAssignedServices?: (ServiceId | 'all')[];
  preselectedCourseId?: string;
  users: UserProfile[];
  enrolments: Enrolment[];
  courses: Course[];
  lessonsMap: Record<string, Lesson[]>;
  progressRecords: Progress[];
  materials: LearningMaterial[];
  submissions: Submission[];
  onRefresh: () => void;
  brandName?: string;
}

export const LearnerProgressReportingTab: React.FC<LearnerProgressReportingTabProps> = ({
  isAdmin,
  selectedService,
  educatorAssignedServices = ['all'],
  preselectedCourseId,
  users,
  enrolments,
  courses,
  lessonsMap,
  progressRecords,
  materials,
  submissions,
  onRefresh,
  brandName = 'Sportech Education',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>(
    () => (preselectedCourseId ? preselectedCourseId : 'all')
  );
  const [standingFilter, setStandingFilter] = useState<
    'all' | LearnerOverallReport['standingStatus']
  >('all');
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [selectedLearnerReport, setSelectedLearnerReport] =
    useState<LearnerOverallReport | null>(null);

  useEffect(() => {
    if (preselectedCourseId !== undefined) {
      setCourseFilter(preselectedCourseId || 'all');
    }
  }, [preselectedCourseId]);

  // Determine allowed ServiceIds respecting Admin vs Educator scoping
  const allowedServices = useMemo<ServiceId[] | 'all'>(() => {
    const allServices: ServiceId[] = [
      'code-academy',
      'athlete-education',
      'coach-education',
      'referees-academy',
    ];

    if (isAdmin) {
      return selectedService === 'all' ? 'all' : [selectedService];
    }

    const assignedSet = educatorAssignedServices.includes('all')
      ? new Set<ServiceId>(allServices)
      : new Set<ServiceId>(
          educatorAssignedServices.filter((s): s is ServiceId => s !== 'all')
        );

    if (selectedService !== 'all') {
      return assignedSet.has(selectedService) ? [selectedService] : [];
    }

    return Array.from(assignedSet);
  }, [isAdmin, selectedService, educatorAssignedServices]);

  const scopedCourses = useMemo(() => {
    if (!isAdmin) {
      if (educatorAssignedServices.length > 1 && selectedService !== 'all') {
        return courses.filter((c) => c.serviceId === selectedService);
      }
      return courses;
    }
    if (allowedServices === 'all') return courses;
    const allowedSet = new Set(allowedServices);
    return courses.filter((c) => allowedSet.has(c.serviceId));
  }, [isAdmin, courses, allowedServices, educatorAssignedServices, selectedService]);

  const { learnerReports, summary } = useMemo(() => {
    return buildCohortProgressReports({
      users,
      enrolments,
      courses: scopedCourses,
      lessonsMap,
      progressRecords,
      materials,
      submissions,
      allowedServices: isAdmin ? allowedServices : 'all',
      includeCancelledEnrolments: includeCancelled,
    });
  }, [
    users,
    enrolments,
    scopedCourses,
    lessonsMap,
    progressRecords,
    materials,
    submissions,
    isAdmin,
    allowedServices,
    includeCancelled,
  ]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return learnerReports.filter((r) => {
      if (standingFilter !== 'all' && r.standingStatus !== standingFilter) {
        return false;
      }
      if (
        courseFilter !== 'all' &&
        !r.courses.some((c) => c.courseId === courseFilter)
      ) {
        return false;
      }
      if (q) {
        const matchesLearner =
          r.learnerName.toLowerCase().includes(q) ||
          r.learnerEmail.toLowerCase().includes(q) ||
          r.userId.toLowerCase().includes(q) ||
          r.courses.some((c) => c.courseTitle.toLowerCase().includes(q));
        if (!matchesLearner) return false;
      }
      return true;
    });
  }, [learnerReports, standingFilter, courseFilter, searchQuery]);

  // Recalculate summary dynamically for filtered view when filters are applied
  const filteredSummary = useMemo<CohortSummaryMetrics>(() => {
    if (
      standingFilter === 'all' &&
      courseFilter === 'all' &&
      !searchQuery.trim()
    ) {
      return summary;
    }

    const courseRows = filteredReports.flatMap((r) =>
      r.courses.filter(
        (c) =>
          c.enrolmentStatus !== 'cancelled' &&
          (courseFilter === 'all' || c.courseId === courseFilter)
      )
    );
    const grades = courseRows
      .map((c) => c.averageGradePercent)
      .filter((v): v is number => v !== null);

    return {
      totalLearners: filteredReports.length,
      totalEnrolments: courseRows.length,
      completedCoursesCount: courseRows.filter((c) => c.completionPercent >= 100).length,
      avgCompletionPercent:
        courseRows.length > 0
          ? Math.round(
              courseRows.reduce((sum, c) => sum + c.completionPercent, 0) /
                courseRows.length
            )
          : 0,
      avgApprovedGradePercent:
        grades.length > 0
          ? Math.round(grades.reduce((sum, v) => sum + v, 0) / grades.length)
          : null,
      needsAttentionCount: filteredReports.filter(
        (r) => r.standingStatus === 'Needs Attention'
      ).length,
      totalStudyTimeSeconds: filteredReports.reduce(
        (sum, r) => sum + r.totalStudyTimeSeconds,
        0
      ),
    };
  }, [filteredReports, summary, standingFilter, courseFilter, searchQuery]);

  // Top course completion snapshot bars
  const courseSnapshots = useMemo(() => {
    const byCourse: Record<
      string,
      {
        courseId: string;
        courseTitle: string;
        serviceId: ServiceId;
        learnersCount: number;
        totalCompletion: number;
        completedCount: number;
      }
    > = {};

    filteredReports.forEach((rep) => {
      rep.courses.forEach((c) => {
        if (courseFilter !== 'all' && c.courseId !== courseFilter) return;
        if (!byCourse[c.courseId]) {
          byCourse[c.courseId] = {
            courseId: c.courseId,
            courseTitle: c.courseTitle,
            serviceId: c.serviceId,
            learnersCount: 0,
            totalCompletion: 0,
            completedCount: 0,
          };
        }
        byCourse[c.courseId].learnersCount += 1;
        byCourse[c.courseId].totalCompletion += c.completionPercent;
        if (c.completionPercent >= 100) {
          byCourse[c.courseId].completedCount += 1;
        }
      });
    });

    return Object.values(byCourse)
      .map((item) => ({
        ...item,
        avgCompletion:
          item.learnersCount > 0
            ? Math.round(item.totalCompletion / item.learnersCount)
            : 0,
      }))
      .sort((a, b) => b.learnersCount - a.learnersCount)
      .slice(0, 6);
  }, [filteredReports, courseFilter]);

  const scopeTitle =
    selectedService === 'all'
      ? isAdmin
        ? 'All Academies'
        : 'Assigned Educator Academies'
      : selectedService;

  return (
    <div className="space-y-6">
      {/* Header & Export Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
              Learner Progress Tracking &amp; Reporting
            </h2>
            <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
              {isAdmin ? 'Administrator Cohort Analytics' : 'Educator Cohort Monitor'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Track learner unit completion, study material verification, approved grade averages, active study hours, and export PDF/CSV progress reports ({scopeTitle}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCohortProgressCsv(filteredReports, scopeTitle)}
            disabled={filteredReports.length === 0}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export Cohort CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCohortProgressSummaryPdf(
                filteredReports,
                filteredSummary,
                scopeTitle,
                brandName
              )
            }
            disabled={filteredReports.length === 0}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Cohort PDF</span>
          </button>
        </div>
      </div>

      {/* Cohort KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Tracked Learners</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 font-['Space_Grotesk']">
            {filteredSummary.totalLearners}
          </div>
          <span className="text-[10px] text-slate-500">
            {filteredSummary.totalEnrolments} course enrolment
            {filteredSummary.totalEnrolments === 1 ? '' : 's'}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Avg Completion</span>
            <BarChart3 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-blue-700 mt-1 font-['Space_Grotesk']">
            {filteredSummary.avgCompletionPercent}%
          </div>
          <span className="text-[10px] text-slate-500">
            {filteredSummary.completedCoursesCount} course
            {filteredSummary.completedCoursesCount === 1 ? '' : 's'} finished (100%)
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Cohort Grade Avg</span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-1 font-['Space_Grotesk']">
            {filteredSummary.avgApprovedGradePercent !== null
              ? `${filteredSummary.avgApprovedGradePercent}% (${percentageToGradeLetter(
                  filteredSummary.avgApprovedGradePercent
                )})`
              : 'Pending'}
          </div>
          <span className="text-[10px] text-slate-500">Approved evaluation marks</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Total Study Time</span>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 font-['Space_Grotesk']">
            {formatStudyDurationHuman(filteredSummary.totalStudyTimeSeconds)}
          </div>
          <span className="text-[10px] text-slate-500">Logged across syllabus rooms</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
            <span>Needs Attention</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-1 font-['Space_Grotesk']">
            {filteredSummary.needsAttentionCount}
          </div>
          <span className="text-[10px] text-slate-500">Inactive 14+ days or &lt;50% avg</span>
        </div>
      </div>

      {/* Course Completion Visual Snapshot */}
      {courseSnapshots.length > 0 && (
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-600" />
              <span>Course Completion Rate Breakdown</span>
            </h3>
            <span className="text-[11px] text-slate-500">
              Average learner progress across active courses
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courseSnapshots.map((cs) => (
              <div
                key={cs.courseId}
                className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 truncate">{cs.courseTitle}</span>
                  <span className="font-bold text-blue-700 shrink-0">{cs.avgCompletion}% avg</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      cs.avgCompletion >= 100 ? 'bg-emerald-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${Math.min(100, cs.avgCompletion)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>
                    {cs.learnersCount} learner{cs.learnersCount === 1 ? '' : 's'} enrolled
                  </span>
                  <span>
                    {cs.completedCount} completed (100%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by learner name, email, UID, or course title..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5 text-slate-500 font-semibold">
            <Filter className="w-3.5 h-3.5" />
            <span>Filter:</span>
          </div>

          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 max-w-[210px]"
          >
            <option value="all">All Courses ({scopedCourses.length})</option>
            {scopedCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            value={standingFilter}
            onChange={(e) =>
              setStandingFilter(
                e.target.value as 'all' | LearnerOverallReport['standingStatus']
              )
            }
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
          >
            <option value="all">All Standings</option>
            <option value="Completed">Completed</option>
            <option value="On Track">On Track</option>
            <option value="Just Started">Just Started</option>
            <option value="Needs Attention">Needs Attention</option>
          </select>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeCancelled}
              onChange={(e) => setIncludeCancelled(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Include Unenrolled</span>
          </label>
        </div>
      </div>

      {/* Learner Cohort Roster Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
              <th className="py-3 px-4">Learner</th>
              <th className="py-3 px-3">Enrolled Courses</th>
              <th className="py-3 px-3">Unit Progress</th>
              <th className="py-3 px-3">Materials</th>
              <th className="py-3 px-3">Approved Grade</th>
              <th className="py-3 px-3">Study Time</th>
              <th className="py-3 px-3">Standing</th>
              <th className="py-3 px-4 text-right">Reports</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredReports.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500">
                  No learner progress records match the selected filters.
                </td>
              </tr>
            ) : (
              filteredReports.map((rep) => (
                <tr key={rep.userId} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{rep.learnerName}</div>
                    <div className="text-[11px] text-slate-500">{rep.learnerEmail}</div>
                    {rep.lastActivityAt && (
                      <div className="text-[10px] text-slate-400">
                        Active: {safeFormatDate(rep.lastActivityAt)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-800">
                      {rep.activeCoursesCount} active
                      {rep.completedCoursesCount > 0 && (
                        <span className="text-emerald-700 ml-1">
                          ({rep.completedCoursesCount} done)
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 max-w-[200px] truncate">
                      {rep.courses.map((c) => c.courseTitle).join(', ')}
                    </div>
                  </td>
                  <td className="py-3 px-3 min-w-[140px]">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-slate-700">
                        {rep.completedUnitsTotal}/{rep.totalUnitsAcrossCourses} units
                      </span>
                      <span className="font-bold text-blue-700">
                        {rep.overallCompletionPercent}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          rep.overallCompletionPercent >= 100
                            ? 'bg-emerald-500'
                            : 'bg-blue-600'
                        }`}
                        style={{
                          width: `${Math.min(100, rep.overallCompletionPercent)}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[11px] font-medium text-slate-700">
                    {rep.completedStudyMaterials}/{rep.totalStudyMaterials}
                  </td>
                  <td className="py-3 px-3">
                    {rep.overallAverageGradePercent !== null ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                        {rep.overallAverageGradePercent}% ({rep.overallGradeLetter})
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {rep.pendingGradeApprovals > 0
                          ? `${rep.pendingGradeApprovals} staged`
                          : 'Pending'}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                    {formatStudyDurationHuman(rep.totalStudyTimeSeconds)}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                        rep.standingStatus === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : rep.standingStatus === 'On Track'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : rep.standingStatus === 'Needs Attention'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {rep.standingStatus === 'Completed' && (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      {rep.standingStatus === 'Needs Attention' && (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      <span>{rep.standingStatus}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedLearnerReport(rep)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadLearnerProgressReportPdf(rep, brandName)}
                        title="Download Official Progress Report PDF"
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Individual Learner Detailed Drill-Down Modal */}
      {selectedLearnerReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-[#faf8f5] border border-slate-200 rounded-3xl shadow-2xl p-5 sm:p-7 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Learner Progress Drill-Down
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  UID: {selectedLearnerReport.userId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLearnerReport(null)}
                className="p-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 border border-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <LearnerProgressReportSection
              report={selectedLearnerReport}
              brandName={brandName}
              compactHeader
            />
          </div>
        </div>
      )}
    </div>
  );
};
