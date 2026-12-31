import React, { useState } from 'react';
import { formatUnitLabel } from '../../utils/unitPricing';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  PlayCircle,
  Sparkles,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import {
  CourseProgressStatus,
  downloadLearnerProgressCsv,
  formatStudyDurationHuman,
  LearnerCourseReport,
  LearnerOverallReport,
  countedPartWord,
} from '../../utils/learnerProgressReporting';
import { safeFormatDate } from '../../utils/safeHelpers';

interface LearnerProgressReportSectionProps {
  report: LearnerOverallReport;
  brandName?: string;
  onEnterCourseUnit?: (courseId: string, lessonId?: string) => void;
  compactHeader?: boolean;
}

function getStandingBadgeStyle(standing: LearnerOverallReport['standingStatus']): string {
  switch (standing) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'On Track':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Needs Attention':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function getCourseStatusStyle(status: CourseProgressStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'In Progress':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'At Risk':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Unenrolled':
      return 'bg-slate-100 text-slate-600 border-slate-300';
    default:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
}

export const LearnerProgressReportSection: React.FC<LearnerProgressReportSectionProps> = ({
  report,
  brandName = 'Sportech Education',
  onEnterCourseUnit,
  compactHeader = false,
}) => {
  const [expandedCourses, setExpandedCourses] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (report.courses[0]) {
      initial[report.courses[0].courseId] = true;
    }
    return initial;
  });

  const toggleCourse = (courseId: string) => {
    setExpandedCourses((prev) => ({
      ...prev,
      [courseId]: !prev[courseId],
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header Banner + Official Report Export Actions */}
      <div
        className={`rounded-3xl bg-white border border-stone-200/90 shadow-xs ${
          compactHeader ? 'p-5' : 'p-6 sm:p-7'
        } flex flex-col lg:flex-row lg:items-center justify-between gap-5`}
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white flex items-center gap-1">
              <BarChart3 className="w-3 h-3" />
              <span>Progress Tracking &amp; Reporting</span>
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase border ${getStandingBadgeStyle(
                report.standingStatus
              )}`}
            >
              Standing: {report.standingStatus}
            </span>
            {report.lastActivityAt && (
              <span className="text-[11px] text-slate-500 font-medium">
                Last activity: {safeFormatDate(report.lastActivityAt)}
              </span>
            )}
          </div>
          <h2 className="text-lg sm:text-2xl font-black text-slate-900 leading-snug wrap-break-word">
            {report.learnerName} — Academic Progress Report
          </h2>
          <p className="text-xs text-slate-600 wrap-break-word">
            <span className="break-all">{report.learnerEmail}</span>
            {report.learnerTrack ? ` • Track: ${report.learnerTrack}` : ''} • Verified syllabus completions, study pacing, and released faculty grades.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => downloadLearnerProgressCsv(report)}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void import('../../utils/learnerProgressPdf').then((m) => m.downloadLearnerProgressReportPdf(report, brandName))}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Progress Report (PDF)</span>
          </button>
        </div>
      </div>

      {/* 5-Card KPI Analytics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Overall Completion
            </span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {report.overallCompletionPercent}%
            </span>
            <span className="text-xs text-slate-500 font-medium">
              ({report.completedUnitsTotal}/{report.totalUnitsAcrossCourses} {countedPartWord(report.courses)})
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                report.overallCompletionPercent >= 100 ? 'bg-emerald-500' : 'bg-blue-600'
              }`}
              style={{ width: `${Math.min(100, report.overallCompletionPercent)}%` }}
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Approved Grade Avg
            </span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            {report.overallAverageGradePercent !== null ? (
              <span className="text-2xl font-black text-emerald-700">
                {`${report.overallAverageGradePercent}%`}
              </span>
            ) : (
              <span className="text-lg font-semibold text-[#6B6B66]">No grades yet</span>
            )}
            {report.overallGradeLetter !== 'N/A' && (
              <span className="px-2 py-0.5 rounded-md text-xs font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                Grade {report.overallGradeLetter}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            {report.gradedAssessments} released grade{report.gradedAssessments === 1 ? '' : 's'}
            {report.pendingGradeApprovals > 0
              ? ` • ${report.pendingGradeApprovals} pending approval`
              : ''}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Study Materials
            </span>
            <BookOpen className="w-4 h-4 text-indigo-600" />
          </div>
          {report.totalStudyMaterials > 0 ? (
            <div className="text-2xl font-black text-slate-900">
              {report.completedStudyMaterials}
              <span className="text-sm font-semibold text-slate-600">
                /{report.totalStudyMaterials}
              </span>
            </div>
          ) : (
            <div className="text-lg font-semibold text-[#6B6B66]">None yet</div>
          )}
          <p className="text-[11px] text-slate-500">
            Verified readings, videos &amp; audio completed
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Assessments
            </span>
            <FileText className="w-4 h-4 text-sky-600" />
          </div>
          {report.totalAssessments > 0 ? (
            <div className="text-2xl font-black text-slate-900">
              {report.submittedAssessments}
              <span className="text-sm font-semibold text-slate-600">/{report.totalAssessments}</span>
            </div>
          ) : (
            <div className="text-lg font-semibold text-[#6B6B66]">None yet</div>
          )}
          <p className="text-[11px] text-slate-500">
            Submitted assignments, quizzes &amp; projects
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Study Time
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {formatStudyDurationHuman(report.totalStudyTimeSeconds)}
          </div>
          <p className="text-[11px] text-slate-500">
            {report.completedCoursesCount}/{report.activeCoursesCount} course
            {report.activeCoursesCount === 1 ? '' : 's'} completed (100%)
          </p>
        </div>
      </div>

      {/* Visual Course Progress & Grade Comparison Chart */}
      {report.courses.length > 0 && (
        <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                <span>Course Completion &amp; Grade Mastery Overview</span>
              </h3>
              <p className="text-xs text-slate-500">
                Side-by-side comparison of syllabus progress vs released evaluation score per course.
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-semibold">
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
                Course completion %
              </span>
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                Approved Grade %
              </span>
            </div>
          </div>

          <div className="space-y-3.5">
            {report.courses.map((course) => (
              <div key={course.courseId} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-800 min-w-0 wrap-break-word">{course.courseTitle}</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                      {course.serviceId}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                    <span className="font-bold text-blue-700">{course.completionPercent}%</span>
                    <span className="font-bold text-emerald-700">
                      {course.averageGradePercent !== null
                        ? `${course.averageGradePercent}% (${course.gradeLetter})`
                        : 'No grades yet'}
                    </span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-500"
                      style={{ width: `${Math.min(100, course.completionPercent)}%` }}
                    />
                  </div>
                  {course.averageGradePercent !== null && (
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${Math.min(100, course.averageGradePercent)}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detailed Course-by-Course & Unit-by-Unit Milestone Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Detailed Course &amp; Module Progress Matrix ({report.courses.length})
          </h3>
          <span className="text-xs text-slate-500">
            Click any course row to inspect module-by-module completion &amp; time logged
          </span>
        </div>

        {report.courses.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
            <h4 className="text-sm font-bold text-slate-800">No Course Enrolments Recorded</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Once enrolled in a course, detailed module completion, verified materials, study hours, and released evaluation marks will appear here automatically.
            </p>
          </div>
        ) : (
          report.courses.map((course: LearnerCourseReport) => {
            const isExpanded = Boolean(expandedCourses[course.courseId]);

            return (
              <div
                key={course.courseId}
                className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden"
              >
                {/* Course Summary Header Row */}
                <div
                  onClick={() => toggleCourse(course.courseId)}
                  className="p-5 cursor-pointer hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${getCourseStatusStyle(
                          course.status
                        )}`}
                      >
                        {course.status === 'At Risk' && (
                          <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
                        )}
                        {course.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                        {course.serviceId}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {course.accessScope === 'partial_units'
                          ? `Partial Access (${course.ownedUnits}/${course.totalUnits} ${countedPartWord([course])} unlocked)`
                          : 'Full Course Access'}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-slate-900">
                      {course.courseTitle}
                    </h4>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span>Enrolled: {safeFormatDate(course.enrolledAt)}</span>
                      <span>•</span>
                      <span>
                        Study Time:{' '}
                        <strong className="text-slate-700">
                          {formatStudyDurationHuman(course.totalStudyTimeSeconds)}
                        </strong>
                      </span>
                      {course.lastMaterialTitle && (
                        <>
                          <span>•</span>
                          <span className="min-w-0 wrap-break-word max-w-xs">
                            Last studied: <strong className="text-slate-700">{course.lastMaterialTitle}</strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="text-left lg:text-right">
                      <span className="text-[10px] font-bold uppercase text-slate-600 block">
                        {countedPartWord([course]) === 'modules' ? 'Modules done' : 'Sub-modules done'}
                      </span>
                      <span className="text-sm font-black text-slate-900">
                        {course.completedUnits}/{course.totalUnits}{' '}
                        <span className="text-blue-600">({course.completionPercent}%)</span>
                      </span>
                    </div>

                    <div className="text-left lg:text-right">
                      <span className="text-[10px] font-bold uppercase text-slate-600 block">
                        Materials
                      </span>
                      <span className={`text-sm font-bold ${course.totalStudyMaterials > 0 ? 'text-slate-800' : 'text-[#6B6B66]'}`}>
                        {course.totalStudyMaterials > 0
                          ? `${course.completedStudyMaterials}/${course.totalStudyMaterials}`
                          : 'None yet'}
                      </span>
                    </div>

                    <div className="text-left lg:text-right">
                      <span className="text-[10px] font-bold uppercase text-slate-600 block">
                        Avg Grade
                      </span>
                      <span className={`text-sm font-bold ${course.averageGradePercent !== null ? 'text-emerald-700' : 'text-[#6B6B66]'}`}>
                        {course.averageGradePercent !== null
                          ? `${course.averageGradePercent}% (${course.gradeLetter})`
                          : 'No grades yet'}
                      </span>
                    </div>

                    <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Expandable Unit-by-Unit Table */}
                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-3">
                    {course.units.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-4">
                        No syllabus modules configured yet for this course.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" tabIndex={0} role="region" aria-label={`Modules for ${course.courseTitle}`}>
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                              <th className="py-2.5 px-3.5">Module</th>
                              <th className="py-2.5 px-3">Term</th>
                              <th className="py-2.5 px-3">Materials</th>
                              <th className="py-2.5 px-3">Assessments</th>
                              <th className="py-2.5 px-3">Released Grade</th>
                              <th className="py-2.5 px-3">Study Time</th>
                              <th className="py-2.5 px-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {course.units.map((u) => (
                              <tr key={u.lessonId} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-2.5 px-3.5">
                                  {u.moduleLabel && <div className="text-[11px] text-slate-600">{u.moduleLabel}</div>}
                                  <div className="font-semibold text-slate-900">
                                    {formatUnitLabel(u.unitNumber - 1, u.unitTitle, u.numberLabel)}
                                  </div>
                                  {u.lastStudiedAt && (
                                    <div className="text-[10px] text-slate-600">
                                      Studied: {safeFormatDate(u.lastStudiedAt)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                                  {u.year} • {u.semester}
                                </td>
                                <td className="py-2.5 px-3 text-[11px] font-medium text-slate-700">
                                  {u.materialsTotal > 0 ? `${u.materialsCompleted}/${u.materialsTotal}` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-[11px] font-medium text-slate-700">
                                  {u.assessmentsTotal > 0 ? `${u.assessmentsSubmitted}/${u.assessmentsTotal}` : '—'}
                                </td>
                                <td className="py-2.5 px-3">
                                  {u.averageGradePercent !== null ? (
                                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                                      {u.averageGradePercent}%
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-600">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                  {formatStudyDurationHuman(u.timeSpentSeconds)}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {u.isCompleted ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Completed
                                    </span>
                                  ) : !u.isOwned ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">
                                      <Lock className="w-3 h-3" />
                                      Locked
                                    </span>
                                  ) : onEnterCourseUnit && course.enrolmentStatus === 'active' ? (
                                    <button
                                      type="button"
                                      onClick={() => onEnterCourseUnit(course.courseId, u.lessonId)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 font-semibold text-[10px] transition-colors cursor-pointer"
                                    >
                                      <PlayCircle className="w-3 h-3" />
                                      <span>Continue</span>
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[10px]">
                                      <Sparkles className="w-3 h-3" />
                                      In Progress
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
