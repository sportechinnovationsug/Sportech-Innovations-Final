import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  HelpCircle,
  Video,
  Layers,
  Plus,
  Trash2,
  Edit3,
  Search,
  CheckCircle2,
  Calendar,
  Award,
  Sparkles,
  ExternalLink,
  BookOpen,
  Eye,
  Volume2,
} from 'lucide-react';
import { Course, LearningMaterial, MaterialType, ServiceId } from '../../types';
import { LearningMaterialModal } from './LearningMaterialModal';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice, safeFormatDate } from '../../utils/safeHelpers';
import { InAppMediaViewerModal, InAppMediaItem } from '../education/InAppMediaViewerModal';
import { isMaterialApproved } from '../../utils/approvalHelpers';

interface LearningMaterialsTabProps {
  materials: LearningMaterial[];
  courses: Course[];
  selectedService: ServiceId | 'all';
  preselectedCourseId?: string;
  onRefresh: () => Promise<void>;
  currentUserName: string;
  currentUserId: string;
  isAdmin?: boolean;
}

export const LearningMaterialsTab: React.FC<LearningMaterialsTabProps> = ({
  materials,
  courses,
  selectedService,
  preselectedCourseId,
  onRefresh,
  currentUserName,
  currentUserId,
  isAdmin = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<MaterialType | 'all'>('all');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>(
    () => (preselectedCourseId ? preselectedCourseId : 'all')
  );
  const [selectedSubcategoryFilter, setSelectedSubcategoryFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<LearningMaterial | null>(null);
  const [previewMaterial, setPreviewMaterial] = useState<LearningMaterial | null>(null);
  const [activeMediaToRead, setActiveMediaToRead] = useState<InAppMediaItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedCourseId !== undefined) {
      setSelectedCourseFilter(preselectedCourseId || 'all');
    }
  }, [preselectedCourseId]);

  useEffect(() => {
    if (!actionError) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Learning Material Issue',
      message: actionError,
      userTaskPrompt: 'Check your permissions or connection and try the learning material action again.',
      source: 'LearningMaterialsTab',
      dedupeKey: 'learning-materials-error',
    });
    setActionError(null);
  }, [actionError]);

  const subcategoryOptions = useMemo(() => {
    const subs = new Set<string>();
    courses.forEach((c) => {
      if (c.subcategory) subs.add(c.subcategory);
    });
    materials.forEach((m) => {
      if (m.subcategory) subs.add(m.subcategory);
    });
    return Array.from(subs);
  }, [courses, materials]);

  // Filter materials based on search, type, course, subcategory, and selectedService
  const filteredMaterials = useMemo(() => {
    return materials.filter((m) => {
      // Service filter
      if (selectedService !== 'all' && m.serviceId && m.serviceId !== selectedService) {
        return false;
      }
      // Subcategory filter
      if (selectedSubcategoryFilter !== 'all') {
        const matchedCourse = courses.find((c) => c.id === m.courseId);
        const matSub = (m.subcategory || matchedCourse?.subcategory || '').toLowerCase();
        if (matSub !== selectedSubcategoryFilter.toLowerCase()) {
          return false;
        }
      }
      // Course filter
      if (selectedCourseFilter !== 'all' && m.courseId !== selectedCourseFilter) {
        return false;
      }
      // Type filter
      if (selectedType !== 'all' && m.type !== selectedType) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = (m.title || '').toLowerCase().includes(query);
        const matchesDesc = (m.description || '').toLowerCase().includes(query);
        const matchesCourse = (m.courseTitle || '').toLowerCase().includes(query);
        const matchesSub = (m.subcategory || '').toLowerCase().includes(query);
        if (!matchesTitle && !matchesDesc && !matchesCourse && !matchesSub) {
          return false;
        }
      }
      return true;
    });
  }, [materials, courses, selectedService, selectedSubcategoryFilter, selectedCourseFilter, selectedType, searchQuery]);

  const [materialToDelete, setMaterialToDelete] = useState<{ id: string; title: string } | null>(null);
  const [isDeletingMaterial, setIsDeletingMaterial] = useState(false);

  const handleSaveMaterial = async (material: LearningMaterial) => {
    try {
      await educationService.saveLearningMaterial(material);
      setActionSuccess(
        isAdmin
          ? `Learning material "${material.title}" saved and published!`
          : `Learning material "${material.title}" submitted for Administrator approval before going live to learners.`
      );
      setTimeout(() => setActionSuccess(null), 4500);
      await onRefresh();
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Failed to save material.'));
      setTimeout(() => setActionError(null), 5000);
    }
  };

  const handleDeleteMaterial = (id: string, title: string) => {
    setMaterialToDelete({ id, title });
  };

  const handleConfirmDelete = async () => {
    if (!materialToDelete) return;
    setIsDeletingMaterial(true);
    setDeletingId(materialToDelete.id);
    try {
      await educationService.deleteLearningMaterial(materialToDelete.id);
      setActionSuccess(`Learning material "${materialToDelete.title}" deleted successfully.`);
      setTimeout(() => setActionSuccess(null), 4000);
      await onRefresh();
      setMaterialToDelete(null);
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Failed to delete material.'));
      setTimeout(() => setActionError(null), 5000);
    } finally {
      setIsDeletingMaterial(false);
      setDeletingId(null);
    }
  };

  const getTypeBadge = (type: MaterialType) => {
    switch (type) {
      case 'assignment':
        return {
          label: 'Graded Assignment',
          icon: FileText,
          cls: 'bg-blue-50 text-blue-700 border-blue-200',
        };
      case 'test':
        return {
          label: 'Graded Test / Exam',
          icon: Award,
          cls: 'bg-rose-50 text-rose-700 border-rose-200',
        };
      case 'project':
        return {
          label: 'Graded Project',
          icon: Sparkles,
          cls: 'bg-amber-50 text-amber-700 border-amber-200',
        };
      case 'quiz':
        return {
          label: 'Interactive Quiz',
          icon: HelpCircle,
          cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        };
      case 'question':
        return {
          label: 'Discussion Question',
          icon: Sparkles,
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        };
      case 'video':
        return {
          label: 'Tactical Video',
          icon: Video,
          cls: 'bg-purple-50 text-purple-700 border-purple-200',
        };
      case 'audio':
        return {
          label: 'Audio Lecture',
          icon: Volume2,
          cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        };
      case 'tactical_diagram':
        return {
          label: 'Tactical Playbook',
          icon: Layers,
          cls: 'bg-teal-50 text-teal-700 border-teal-200',
        };
      case 'document':
      default:
        return {
          label: 'Study Document / Notes',
          icon: BookOpen,
          cls: 'bg-slate-50 text-slate-700 border-slate-200',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & CRUD Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
              Learning Materials &amp; Curriculum Content
            </h2>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${isAdmin ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
              {isAdmin ? 'Admin Full Control' : 'Requires Admin Approval'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Create, update, publish, and manage assignments, interactive quizzes, discussion questions, and multimedia resources across all active courses.'
              : 'Author and submit learning materials, assignments, and quizzes for your courses. Submitted materials remain staged until reviewed and approved by an Administrator.'}
          </p>
        </div>

        <button
          onClick={() => {
            setEditingMaterial(null);
            setModalOpen(true);
          }}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create Learning Material</span>
        </button>
      </div>

      {/* Success / Error Alerts */}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search learning materials by title, content, or course..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {/* Subcategory filter */}
          {subcategoryOptions.length > 0 && (
            <select
              value={selectedSubcategoryFilter}
              onChange={(e) => setSelectedSubcategoryFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-indigo-600 font-medium"
            >
              <option value="all">All Subcategories</option>
              {subcategoryOptions.map((subName) => (
                <option key={subName} value={subName}>
                  {subName}
                </option>
              ))}
            </select>
          )}

          {/* Course filter */}
          <select
            value={selectedCourseFilter}
            onChange={(e) => setSelectedCourseFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-blue-600"
          >
            <option value="all">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title.length > 30 ? c.title.substring(0, 30) + '...' : c.title}
              </option>
            ))}
          </select>

          {/* Type filter */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as any)}
            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-blue-600 capitalize font-medium"
          >
            <option value="all">All Content Types</option>
            <optgroup label="📚 Study Materials (Ungraded)">
              <option value="document">📄 Documents / Notes / PDFs</option>
              <option value="video">🎬 Tactical Videos & Streams</option>
              <option value="audio">🎧 Audio Lectures & Podcasts</option>
              <option value="tactical_diagram">📋 Tactical Playbooks</option>
              <option value="question">❓ Discussion Questions</option>
            </optgroup>
            <optgroup label="🎯 Graded Assessments (Marks)">
              <option value="assignment">📝 Graded Assignments</option>
              <option value="test">⏱️ Graded Tests / Exams</option>
              <option value="project">🚀 Graded Projects</option>
              <option value="quiz">🏆 Graded Quizzes</option>
            </optgroup>
          </select>
        </div>
      </div>

      {/* Materials List */}
      {filteredMaterials.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white border border-slate-200 space-y-3">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="font-bold text-sm text-slate-800">No Learning Materials Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            No materials match your current filters. Click &quot;Create Learning Material&quot; to author a new assignment, quiz, or study resource.
          </p>
          <button
            onClick={() => {
              setEditingMaterial(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create First Material</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMaterials.map((mat) => {
            const badge = getTypeBadge(mat.type);
            const Icon = badge.icon;
            const matchedCourse = courses.find((c) => c.id === mat.courseId);
            const isGradedAssessment = mat.isGradable ?? (mat.type === 'assignment' || mat.type === 'test' || mat.type === 'project' || mat.type === 'quiz');

            return (
              <div
                key={mat.id}
                className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  {/* Card Header & Badge */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border flex items-center gap-1.5 ${badge.cls}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{badge.label}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                          isMaterialApproved(mat)
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : mat.approvalStatus === 'rejected'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {isMaterialApproved(mat)
                          ? 'Approved & Live'
                          : mat.approvalStatus === 'rejected'
                          ? 'Rejected — Needs Revision'
                          : 'Pending Admin Approval'}
                      </span>
                    </div>

                    {isGradedAssessment ? (
                      <div className="flex items-center gap-1 text-[11px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        <Award className="w-3.5 h-3.5 text-amber-600" />
                        <span>Graded: {mat.totalPoints} pts</span>
                      </div>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Ungraded Resource
                      </span>
                    )}
                  </div>

                  {/* Title & Description */}
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2">
                      {mat.title}
                    </h3>
                    <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                      {(mat.category || matchedCourse?.category) && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
                          {mat.category || matchedCourse?.category}
                          {(mat.subcategory || matchedCourse?.subcategory) ? ` › ${mat.subcategory || matchedCourse?.subcategory}` : ''}
                        </span>
                      )}
                      <span>Course: {mat.courseTitle || matchedCourse?.title || mat.courseId}</span>
                      {mat.lessonTitle && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                          Unit: {mat.lessonTitle}
                        </span>
                      )}
                      {(mat.year || mat.semester) && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-teal-50 text-teal-800 border border-teal-200 font-semibold">
                          {mat.year || 'Year 1'}{mat.semester ? ` • ${mat.semester}` : ''}
                        </span>
                      )}
                      {mat.topicTitle && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-50 text-purple-700 border border-purple-200 font-semibold flex items-center gap-1">
                          <Layers className="w-3 h-3 text-purple-600" />
                          <span>Topic: {mat.topicTitle}</span>
                        </span>
                      )}
                      {mat.mediaUrl && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          In-Room Stream
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {mat.description || mat.content}
                  </p>
                  {mat.approvalNotes && (
                    <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900">
                      <span className="font-bold">Admin Review Note: </span>
                      <span>{mat.approvalNotes}</span>
                    </div>
                  )}

                  {/* Metadata Chips */}
                  <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-1 flex-wrap">
                    {mat.dueDate && (
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>Due: {safeFormatDate(mat.dueDate)}</span>
                      </span>
                    )}
                    {mat.type === 'quiz' && mat.quizData?.questions && (
                      <span className="flex items-center gap-1 text-indigo-700 font-medium">
                        <HelpCircle className="w-3 h-3" />
                        <span>{mat.quizData.questions.length} Questions</span>
                      </span>
                    )}
                    {mat.resourceLinks && mat.resourceLinks.length > 0 && (
                      <span className="flex items-center gap-1 text-slate-600">
                        <ExternalLink className="w-3 h-3" />
                        <span>{mat.resourceLinks.length} Attachment(s)</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Actions (CRUD) */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setPreviewMaterial(mat)}
                    className="text-xs text-slate-600 hover:text-blue-600 font-semibold flex items-center gap-1 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspect Details</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMaterial(mat);
                        setModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    {(isAdmin || !isMaterialApproved(mat)) && (
                      <button
                        type="button"
                        disabled={deletingId === mat.id}
                        onClick={() => handleDeleteMaterial(mat.id, mat.title)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                        title="Delete Material"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Learning Material Modal (Create & Edit) */}
      <LearningMaterialModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingMaterial(null);
        }}
        material={editingMaterial}
        courses={courses}
        selectedService={selectedService}
        defaultCourseId={
          selectedCourseFilter !== 'all' ? selectedCourseFilter : preselectedCourseId
        }
        existingMaterials={materials}
        onSave={handleSaveMaterial}
        currentUserName={currentUserName}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
      />

      {/* Preview Modal */}
      {previewMaterial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                  {previewMaterial.type}
                </span>
                <h3 className="text-xl font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                  {previewMaterial.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {(previewMaterial.category || courses.find(c => c.id === previewMaterial.courseId)?.category) && (
                    <>
                      {previewMaterial.category || courses.find(c => c.id === previewMaterial.courseId)?.category}
                      {(previewMaterial.subcategory || courses.find(c => c.id === previewMaterial.courseId)?.subcategory) &&
                        ` › ${previewMaterial.subcategory || courses.find(c => c.id === previewMaterial.courseId)?.subcategory}`
                      }
                      {' • '}
                    </>
                  )}
                  Course: {previewMaterial.courseTitle} &bull; Total Points: {previewMaterial.totalPoints}
                </p>
              </div>
              <button
                onClick={() => setPreviewMaterial(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <Trash2 className="w-0 h-0 hidden" />
                <span className="text-sm font-bold">✕</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
              {previewMaterial.content}
            </div>

            {previewMaterial.resourceLinks && previewMaterial.resourceLinks.length > 0 && (
              <div className="space-y-2 p-3.5 bg-blue-50/50 rounded-xl border border-blue-200/80">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5 text-[#245BFF]" />
                  <span>Attached Resource Links ({previewMaterial.resourceLinks.length})</span>
                </h4>
                <div className="space-y-1.5">
                  {previewMaterial.resourceLinks.map((link, i) => (
                    <div key={i} className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 text-xs">
                      <span className="font-semibold text-slate-800">{link.title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMediaToRead({
                            title: link.title,
                            url: link.url,
                            type: 'doc',
                            courseTitle: previewMaterial.courseTitle,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-[#245BFF] hover:bg-[#1A46D6] text-white font-medium text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Read in App</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {previewMaterial.quizData?.questions && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Quiz Questions ({previewMaterial.quizData.questions.length})
                </h4>
                {previewMaterial.quizData.questions.map((q, i) => (
                  <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-semibold text-slate-900">
                      Q{i + 1}: {q.question} ({q.points} pts)
                    </div>
                    <div className="mt-1 space-y-0.5 pl-2 text-slate-600">
                      {q.options.map((opt, oi) => (
                        <div
                          key={oi}
                          className={oi === q.correctOptionIndex ? 'font-bold text-emerald-700' : ''}
                        >
                          {String.fromCharCode(65 + oi)}. {opt} {oi === q.correctOptionIndex && '✓ (Correct)'}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setPreviewMaterial(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal (Replaces blocked window.confirm) */}
      <ConfirmDialogModal
        isOpen={!!materialToDelete}
        title="Delete Learning Material"
        message={`Are you sure you want to delete "${materialToDelete?.title || 'this item'}"? This action cannot be undone.`}
        confirmLabel="Delete Material"
        isProcessing={isDeletingMaterial}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!isDeletingMaterial) {
            setMaterialToDelete(null);
          }
        }}
      />

      {/* IN-APP MEDIA READER & VIDEO PLAYER MODAL */}
      <InAppMediaViewerModal
        media={activeMediaToRead}
        onClose={() => setActiveMediaToRead(null)}
      />
    </div>
  );
};
