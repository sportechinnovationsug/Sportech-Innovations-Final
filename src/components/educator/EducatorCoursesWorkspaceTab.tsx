import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  Lightbulb,
  MessageSquare,
  Radio,
  Search,
  ShieldCheck,
  Target,
  Wrench,
} from 'lucide-react';
import {
  Course,
  CourseInteraction,
  LearningMaterial,
  Lesson,
  LiveLectureSession,
  ServiceId,
  Sport,
  Submission,
} from '../../types';
import { groupUnitsByYearAndSemester } from '../../utils/academicStructure';
import { getCourseCoverImage } from '../../utils/courseImages';
import { extractNormalizedQualitySpec } from '../../utils/curriculumQuality';
import { resolveCoursePricing, useForexRate } from '../../utils/forex';
import { isMaterialApproved } from '../../utils/approvalHelpers';
import { EducatorAssignmentIdentity, getEducatorCourseAssignmentRole } from '../../utils/rbac';
import { UnitRichContentViewer } from '../education/UnitRichContentViewer';

export type EducatorCourseActionTab =
  | 'materials'
  | 'live-lectures'
  | 'grading'
  | 'interactions'
  | 'progress-reports'
  | 'suggestions';

interface EducatorCoursesWorkspaceTabProps {
  courses: Course[];
  courseLessonsMap: Record<string, Lesson[]>;
  materials: LearningMaterial[];
  submissions: Submission[];
  interactions: CourseInteraction[];
  liveSessions?: LiveLectureSession[];
  selectedCourseId: string;
  onSelectCourse: (courseId: string) => void;
  onNavigateTab: (tab: EducatorCourseActionTab, courseId: string) => void;
  selectedService: ServiceId | 'all';
  currentUser: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
  } | null;
  educatorRecordId?: string;
  sports?: Sport[];
}

const getAcademyShortLabel = (serviceId: ServiceId): string => {
  switch (serviceId) {
    case 'code-academy':
      return 'Code Academy';
    case 'athlete-education':
      return 'Athlete Academy';
    case 'coach-education':
      return 'Coaches Academy';
    case 'referees-academy':
      return 'Referees Academy';
    default:
      return serviceId;
  }
};

export const EducatorCoursesWorkspaceTab: React.FC<EducatorCoursesWorkspaceTabProps> = ({
  courses,
  courseLessonsMap,
  materials,
  submissions,
  interactions,
  liveSessions = [],
  selectedCourseId,
  onSelectCourse,
  onNavigateTab,
  selectedService,
  currentUser,
  educatorRecordId,
  sports = [],
}) => {
  const { rateData } = useForexRate();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'lead_only'>('all');
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);

  const educatorIdentity = useMemo<EducatorAssignmentIdentity>(
    () => ({
      uid: currentUser?.uid,
      educatorRecordId,
      email: currentUser?.email,
      displayName: currentUser?.displayName,
    }),
    [currentUser?.uid, currentUser?.email, currentUser?.displayName, educatorRecordId]
  );

  const getCourseAssignmentRole = (course: Course): 'lead' | 'unit' | null => {
    const units = courseLessonsMap[course.id] || [];
    return getEducatorCourseAssignmentRole(educatorIdentity, course, units);
  };

  const categoryOptions = useMemo(() => {
    return Array.from(new Set(courses.map((c) => c.category).filter(Boolean))).sort();
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((c) => {
      if (selectedService !== 'all' && c.serviceId !== selectedService) return false;
      if (categoryFilter !== 'all' && (c.category || '').toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (assignmentFilter === 'lead_only' && getCourseAssignmentRole(c) !== 'lead') {
        return false;
      }
      if (q) {
        const hay = `${c.title} ${c.category} ${c.subcategory || ''} ${c.description || ''} ${c.instructorName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [courses, selectedService, categoryFilter, assignmentFilter, searchQuery, courseLessonsMap, educatorIdentity]);

  // Auto-select first matching assigned course if none selected or current selection is not visible
  const activeCourse = useMemo(() => {
    if (selectedCourseId) {
      const exact = filteredCourses.find((c) => c.id === selectedCourseId);
      if (exact) return exact;
    }
    return filteredCourses[0] || null;
  }, [selectedCourseId, filteredCourses]);

  useEffect(() => {
    if (!selectedCourseId && activeCourse) {
      onSelectCourse(activeCourse.id);
    }
  }, [selectedCourseId, activeCourse, onSelectCourse]);

  useEffect(() => {
    if (!activeCourse) {
      setExpandedUnitId(null);
      return;
    }
    const units = courseLessonsMap[activeCourse.id] || [];
    setExpandedUnitId(units[0]?.id || null);
  }, [activeCourse?.id, courseLessonsMap]);

  // Aggregate metrics across educator's scoped courses
  const workspaceTotals = useMemo(() => {
    const courseIds = new Set(courses.map((c) => c.id));
    const scopedMaterials = materials.filter((m) => courseIds.has(m.courseId));
    const pendingMaterials = scopedMaterials.filter((m) => !isMaterialApproved(m) && m.approvalStatus !== 'rejected').length;
    const pendingGrades = submissions.filter((s) => courseIds.has(s.courseId) && s.status === 'pending').length;
    const openConcerns = interactions.filter(
      (i) => courseIds.has(i.courseId) && i.status === 'open'
    ).length;
    const activeLives = liveSessions.filter(
      (s) => courseIds.has(s.courseId) && (s.status === 'live' || s.status === 'scheduled')
    ).length;

    return {
      courseCount: courses.length,
      materialsCount: scopedMaterials.length,
      pendingMaterials,
      pendingGrades,
      openConcerns,
      activeLives,
    };
  }, [courses, materials, submissions, interactions, liveSessions]);

  const activeUnits = useMemo(
    () => (activeCourse ? courseLessonsMap[activeCourse.id] || [] : []),
    [activeCourse, courseLessonsMap]
  );

  const activeCourseStats = useMemo(() => {
    if (!activeCourse) {
      return {
        materials: [] as LearningMaterial[],
        pendingGrades: 0,
        openConcerns: 0,
        liveCount: 0,
      };
    }
    const courseMaterials = materials.filter((m) => m.courseId === activeCourse.id);
    const pendingGrades = submissions.filter(
      (s) => s.courseId === activeCourse.id && s.status === 'pending'
    ).length;
    const openConcerns = interactions.filter(
      (i) => i.courseId === activeCourse.id && i.status === 'open'
    ).length;
    const liveCount = liveSessions.filter(
      (s) => s.courseId === activeCourse.id && (s.status === 'live' || s.status === 'scheduled')
    ).length;
    return {
      materials: courseMaterials,
      pendingGrades,
      openConcerns,
      liveCount,
    };
  }, [activeCourse, materials, submissions, interactions, liveSessions]);

  const activeCourseQaSpec = useMemo(
    () => (activeCourse ? extractNormalizedQualitySpec(activeCourse) : null),
    [activeCourse]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
            Educator Courses &amp; Teaching Workspace
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select any course assigned to you to inspect its syllabus and QA standards, author learning materials, host live lectures, grade learners, respond to student enquiries, or propose curriculum updates.
          </p>
        </div>
      </div>

      {/* Quick Operational Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500">Assigned Courses</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1 font-['Space_Grotesk'] tabular-nums">
            {workspaceTotals.courseCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Lead or unit instructor</div>
        </div>

        <button
          type="button"
          onClick={() => activeCourse && onNavigateTab('materials', activeCourse.id)}
          className="text-left p-3.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 shadow-2xs transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500">Learning Materials</div>
          <div className="text-xl font-extrabold text-blue-600 mt-1 font-['Space_Grotesk'] tabular-nums">
            {workspaceTotals.materialsCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {workspaceTotals.pendingMaterials} pending approval
          </div>
        </button>

        <button
          type="button"
          onClick={() => activeCourse && onNavigateTab('grading', activeCourse.id)}
          className="text-left p-3.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 shadow-2xs transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500">Pending Grading</div>
          <div className="text-xl font-extrabold text-emerald-700 mt-1 font-['Space_Grotesk'] tabular-nums">
            {workspaceTotals.pendingGrades}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Submissions to score</div>
        </button>

        <button
          type="button"
          onClick={() => activeCourse && onNavigateTab('interactions', activeCourse.id)}
          className="text-left p-3.5 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 shadow-2xs transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500">Student Questions</div>
          <div className="text-xl font-extrabold text-indigo-700 mt-1 font-['Space_Grotesk'] tabular-nums">
            {workspaceTotals.openConcerns}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Open enquiries</div>
        </button>

        <button
          type="button"
          onClick={() => activeCourse && onNavigateTab('live-lectures', activeCourse.id)}
          className="text-left p-3.5 rounded-xl bg-white border border-slate-200 hover:border-rose-300 shadow-2xs transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500">Live Lectures</div>
          <div className="text-xl font-extrabold text-rose-600 mt-1 font-['Space_Grotesk'] tabular-nums">
            {workspaceTotals.activeLives}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active or scheduled</div>
        </button>
      </div>

      {/* Main 2-Column Selector & Active Course Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Existing Course Selector */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
                My Assigned Courses ({filteredCourses.length})
              </h3>
              <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => setAssignmentFilter('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    assignmentFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Assigned
                </button>
                <button
                  type="button"
                  onClick={() => setAssignmentFilter('lead_only')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    assignmentFilter === 'lead_only'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Course Lead
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assigned courses..."
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter courses by category"
                className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Categories</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[720px] overflow-y-auto">
            {filteredCourses.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">
                  {courses.length === 0 ? 'No Courses Assigned Yet' : 'No matching assigned courses found'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {courses.length === 0
                    ? 'You can only view courses assigned to you by an Administrator as Lead Instructor or Unit Instructor.'
                    : 'Reset your search or category filter to view your assigned courses.'}
                </p>
              </div>
            ) : (
              filteredCourses.map((course) => {
                const isSelected = activeCourse?.id === course.id;
                const assignmentRole = getCourseAssignmentRole(course);
                const units = courseLessonsMap[course.id] || [];
                const courseMatCount = materials.filter((m) => m.courseId === course.id).length;
                const pendingSubCount = submissions.filter(
                  (s) => s.courseId === course.id && s.status === 'pending'
                ).length;

                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => onSelectCourse(course.id)}
                    className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <img
                      src={getCourseCoverImage(course)}
                      alt={course.title}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 bg-slate-100"
                      onError={(e) => {
                        const t = e.currentTarget;
                        t.onerror = null;
                        t.src = getCourseCoverImage(undefined, course.serviceId);
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4
                          className={`text-xs font-bold leading-snug line-clamp-2 ${
                            isSelected ? 'text-blue-700' : 'text-slate-900'
                          }`}
                        >
                          {course.title}
                        </h4>
                        {isSelected && (
                          <ChevronRight className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span>{getAcademyShortLabel(course.serviceId)}</span>
                        <span aria-hidden="true">&middot;</span>
                        <span>{course.category}</span>
                        {course.subcategory && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span>{course.subcategory}</span>
                          </>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1.5 flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-700">
                          {units.length} {units.length === 1 ? 'Unit' : 'Units'}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span>{courseMatCount} Materials</span>
                        {pendingSubCount > 0 && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-semibold text-amber-700">
                              {pendingSubCount} to grade
                            </span>
                          </>
                        )}
                        {assignmentRole && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className={`font-semibold ${assignmentRole === 'lead' ? 'text-emerald-700' : 'text-blue-700'}`}>
                              {assignmentRole === 'lead' ? 'Lead Instructor' : 'Unit Instructor'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Active Selected Course Operations & Syllabus Hub */}
        <div className="lg:col-span-7 space-y-5">
          {!activeCourse ? (
            <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-2 shadow-xs">
              <GraduationCap className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900">No Course Selected</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Choose a course from the list on the left to inspect its syllabus, quality standards, learning materials, live lectures, and learner activity.
              </p>
            </div>
          ) : (
            <>
              {/* Course Summary & Educator Command Actions */}
              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row gap-4">
                  <img
                    src={getCourseCoverImage(activeCourse)}
                    alt={activeCourse.title}
                    className="w-full sm:w-32 h-32 sm:h-24 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    onError={(e) => {
                      const t = e.currentTarget;
                      t.onerror = null;
                      t.src = getCourseCoverImage(undefined, activeCourse.serviceId);
                    }}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 flex-wrap">
                      <span className="text-blue-700 font-bold">
                        {getAcademyShortLabel(activeCourse.serviceId)}
                      </span>
                      <span aria-hidden="true">&middot;</span>
                      <span>{activeCourse.category}</span>
                      {activeCourse.subcategory && (
                        <>
                          <span aria-hidden="true">&middot;</span>
                          <span>{activeCourse.subcategory}</span>
                        </>
                      )}
                      <span aria-hidden="true">&middot;</span>
                      <span>{activeCourse.level}</span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] leading-snug">
                      {activeCourse.title}
                    </h3>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {activeCourse.description}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{activeCourse.duration}</span>
                      </span>
                      <span aria-hidden="true">&middot;</span>
                      <span>{activeCourse.deliveryMode}</span>
                      {activeCourse.instructorName && (
                        <>
                          <span aria-hidden="true">&middot;</span>
                          <span className="font-semibold text-slate-700">
                            Lead: {activeCourse.instructorName}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">&middot;</span>
                      {(() => {
                        const pricing = resolveCoursePricing(activeCourse, rateData.ugxPerUsd);
                        return (
                          <span className="font-semibold text-slate-700">
                            Tuition Reference: {pricing.isFree ? 'Free Course' : `${pricing.ugxFormatted} (${pricing.usdFormatted})`}
                          </span>
                        );
                      })()}
                      {sports.length > 0 && activeCourse.sportId && activeCourse.sportId !== 'all-sports' && (
                        <>
                          <span aria-hidden="true">&middot;</span>
                          <span>
                            Sport: {sports.find((s) => s.id === activeCourse.sportId)?.name || activeCourse.sportId}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Course-Scoped Action Grid: Everything an Educator Performs on This Course */}
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Educator Actions for This Course
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('materials', activeCourse.id)}
                      className="text-left p-3 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <FileText className="w-4 h-4 text-blue-600" />
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                          {activeCourseStats.materials.length} items
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-blue-700 mt-1.5">
                        Materials &amp; Video Lectures
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Upload videos, notes, assignments &amp; quizzes
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigateTab('live-lectures', activeCourse.id)}
                      className="text-left p-3 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-300 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Radio className="w-4 h-4 text-rose-600" />
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                          {activeCourseStats.liveCount} active
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-rose-700 mt-1.5">
                        Host Live Lecture
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Schedule or launch a live broadcast
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigateTab('grading', activeCourse.id)}
                      className="text-left p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Award className="w-4 h-4 text-emerald-700" />
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                          {activeCourseStats.pendingGrades} pending
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-800 mt-1.5">
                        Grade Submissions
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Evaluate learner work &amp; feedback
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigateTab('interactions', activeCourse.id)}
                      className="text-left p-3 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <MessageSquare className="w-4 h-4 text-indigo-600" />
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                          {activeCourseStats.openConcerns} open
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 mt-1.5">
                        Student Q&amp;A &amp; Praise
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Reply to directed learner enquiries
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigateTab('progress-reports', activeCourse.id)}
                      className="text-left p-3 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <BarChart3 className="w-4 h-4 text-blue-700" />
                        <span className="text-[11px] font-bold text-slate-500">Cohort</span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-blue-700 mt-1.5">
                        Learner Progress
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Inspect study hours, marks &amp; reports
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigateTab('suggestions', activeCourse.id)}
                      className="text-left p-3 rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-300 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Lightbulb className="w-4 h-4 text-amber-600" />
                        <span className="text-[11px] font-bold text-slate-500">Admin Gate</span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-amber-800 mt-1.5">
                        Suggest Syllabus Update
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Propose additions or corrections
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Course About & Curriculum QA Standards (Outcomes, Competences, Tools) */}
              {(activeCourse.learningObjectives?.length ||
                (activeCourseQaSpec &&
                  (activeCourseQaSpec.learningOutcomes.length > 0 ||
                    activeCourseQaSpec.competences.length > 0 ||
                    activeCourseQaSpec.learningTools.length > 0 ||
                    activeCourseQaSpec.qualityWatchpoints.length > 0))) && (
                <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    <h4 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
                      Course Pedagogy &amp; Curriculum QA Brief
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    {activeCourse.learningObjectives && activeCourse.learningObjectives.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-bold text-slate-700 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Course Objectives</span>
                        </div>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {activeCourse.learningObjectives.map((obj, idx) => (
                            <li key={idx}>{obj}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeCourseQaSpec && activeCourseQaSpec.learningOutcomes.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-bold text-slate-700 flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5 text-blue-600" />
                          <span>Learning Outcomes</span>
                        </div>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {activeCourseQaSpec.learningOutcomes.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeCourseQaSpec && activeCourseQaSpec.competences.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-bold text-slate-700 flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Target Competences</span>
                        </div>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {activeCourseQaSpec.competences.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeCourseQaSpec && activeCourseQaSpec.learningTools.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-bold text-slate-700 flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-amber-600" />
                          <span>Required Learning Tools</span>
                        </div>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {activeCourseQaSpec.learningTools.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Full Syllabus Units, Topics & Subtopics Inspector (Educator View — No Learner Locks) */}
              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                    <h4 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
                      Course Syllabus, Units &amp; Staff Content Preview ({activeUnits.length})
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Full faculty access &middot; Expand any unit to inspect topics &amp; materials
                  </span>
                </div>

                {activeUnits.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      No syllabus units have been published for this course yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('suggestions', activeCourse.id)}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      Propose Course Units to Administrator
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {groupUnitsByYearAndSemester(activeUnits, activeCourse).map((yearGroup) => (
                      <div key={yearGroup.yearLabel} className="space-y-3">
                        <div className="text-xs font-bold text-slate-700 uppercase tracking-wider border-b border-slate-200 pb-1">
                          {yearGroup.yearLabel}
                        </div>
                        {yearGroup.semesters.map((semGroup) => (
                          <div key={`${yearGroup.yearLabel}_${semGroup.semesterLabel}`} className="space-y-2">
                            <div className="text-[11px] font-semibold text-blue-700">
                              {semGroup.semesterLabel} &middot; {semGroup.units.length} {semGroup.units.length === 1 ? 'Unit' : 'Units'}
                            </div>
                            <div className="space-y-2.5">
                              {semGroup.units.map(({ unit, globalIndex }) => {
                                const isExpanded = expandedUnitId === unit.id;
                                const unitMats = activeCourseStats.materials.filter(
                                  (m) => m.lessonId === unit.id || m.lessonTitle === unit.title
                                );
                                return (
                                  <div
                                    key={unit.id}
                                    className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/40"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setExpandedUnitId(isExpanded ? null : unit.id)}
                                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
                                    >
                                      <div className="flex items-center gap-3 min-w-0">
                                        <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex items-center justify-center shrink-0">
                                          {globalIndex + 1}
                                        </span>
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-slate-900 truncate">
                                            {unit.title}
                                          </div>
                                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                            <span>{unit.estimatedDuration}</span>
                                            <span aria-hidden="true">&middot;</span>
                                            <span>{unit.topics?.length || 0} Topics</span>
                                            <span aria-hidden="true">&middot;</span>
                                            <span>{unitMats.length} Course Materials</span>
                                            {unit.instructorName && (
                                              <>
                                                <span aria-hidden="true">&middot;</span>
                                                <span className="text-slate-700 font-medium">
                                                  {unit.instructorName}
                                                </span>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                      {isExpanded ? (
                                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                                      ) : (
                                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                      )}
                                    </button>

                                    {isExpanded && (
                                      <div className="p-4 border-t border-slate-200 bg-slate-50/60">
                                        <UnitRichContentViewer
                                          lesson={unit}
                                          course={activeCourse}
                                          courseTitle={activeCourse.title}
                                          materials={activeCourseStats.materials}
                                          currentUser={currentUser}
                                          isStaffView={true}
                                        />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
