import { orderedModules, partNumber, wordFor } from '../../utils/academicStructure';
import { ReadMore } from '../common/ReadMore';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  Video,
  BookMarked,
  Link as LinkIcon,
  HelpCircle,
  FileText,
  Clock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Check,
  X,
  Sparkles,
  Award,
  Play,
  Maximize2,
  BookOpen,
  Volume2,
  Send,
  Upload,
  ThumbsUp,
  MessageSquare,
} from 'lucide-react';
import { safeFormatDate } from '../../utils/safeHelpers';
import {
  Course,
  CourseInteraction,
  Lesson,
  ServiceId,
  UnitTopic,
  UnitVideo,
  UnitResource,
  UnitQuizQuestion,
  UnitExercise,
  LearningMaterial,
  Submission,
} from '../../types';
import { InAppMediaViewerModal, InAppMediaItem } from './InAppMediaViewerModal';
import { AssessmentHandInModal } from './AssessmentHandInModal';
import {
  StudentInstructorFeedbackModal,
  UnitInteractionsPanel,
  InteractionTargetContext,
} from './StudentInstructorFeedbackPanel';
import { parseEmbeddableMedia } from '../../utils/mediaEmbed';
import { educationService } from '../../services/educationService';
import { learningSessionTracker, calculateEducationalPacing } from '../../utils/learningSessionTracker';
import { resolveTargetInstructor, collectAvailableUnitInstructors } from '../../utils/instructorResolver';
import { isGradeApprovedForLearner, isGradeRevisionApproved } from '../../utils/approvalHelpers';
import { extractNormalizedQualitySpec, resolveTopicSubtopics } from '../../utils/curriculumQuality';
import { exercisePartId, noteParts, quizPartId, textPartId, topicPartId, type NotePart } from '../../utils/studyParts';
import { playerGuard, useContentDownloads, usePrintGuard } from '../../hooks/useContentDownloads';
import { NoteReader, ReadMark, SubTopicNote } from './NoteReader';
import { NotePdfButton, NotesPdfList, NotesPdfModal, type NotePlace } from './NotesPdf';

interface UnitRichContentViewerProps {
  lesson: Lesson;
  /** The number of the unit in the course, e.g. "2.1". Its topics are then 2.1.1, 2.1.2 … */
  number?: string;
  course?: Course | null;
  courseTitle?: string;
  materials?: LearningMaterial[];
  compact?: boolean;
  currentUser?: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
  } | null;
  userSubmissions?: Submission[];
  interactions?: CourseInteraction[];
  onInteractionCreated?: (created: CourseInteraction) => void;
  readMaterialIds?: Set<string>;
  watchedVideoIds?: Set<string>;
  onMarkRead?: (id: string) => void;
  onMarkVideoWatched?: (id: string) => void;
  onAssessmentSubmitted?: (submission: any) => void;
  autoOpenMaterialId?: string | null;
  onAutoOpenHandled?: () => void;
  isStaffView?: boolean;
}

export const UnitRichContentViewer: React.FC<UnitRichContentViewerProps> = ({
  lesson,
  number = '',
  course = null,
  courseTitle,
  materials = [],
  currentUser = null,
  userSubmissions = [],
  interactions: propInteractions,
  onInteractionCreated,
  readMaterialIds,
  watchedVideoIds,
  onMarkRead,
  onMarkVideoWatched,
  onAssessmentSubmitted,
  autoOpenMaterialId = null,
  onAutoOpenHandled,
  isStaffView = false,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'materials' | 'text' | 'topics' | 'videos' | 'audios' | 'resources' | 'books' | 'links' | 'exercises' | 'quiz' | 'qa'>(lesson.topics?.length ? 'topics' : 'materials');
  const [materialGroupFilter, setMaterialGroupFilter] = useState<'all' | 'documents' | 'videos' | 'audios' | 'assignments' | 'tests'>('all');
  
  // MCQ state: record user selected option index and whether checked
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [showResults, setShowResults] = useState<Record<string, boolean>>({});
  const [expandedTopicId, setExpandedTopicId] = useState<string | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  // The notes of the sub-module, one after another. Reading each one to its end is what completes the sub-module.
  const notes = noteParts(lesson, number);
  const isNoteRead = (id: string) => Boolean(readMaterialIds?.has(id));
  const notesRead = notes.filter((n) => isNoteRead(n.id)).length;
  const openNote = (id: string) => {
    const part = notes.find((n) => n.id === id);
    if (!part) return;
    setActiveSubTab(part.topicId ? 'topics' : 'text');
    setExpandedTopicId(part.topicId || null);
    setOpenNoteId(part.id);
    window.setTimeout(() => document.getElementById(`note-${part.id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  };
  const canDownload = useContentDownloads();
  usePrintGuard(!canDownload);
  const [openPdf, setOpenPdf] = useState<{ parts: NotePart[]; isWholeTopic: boolean } | null>(null);
  const module = orderedModules(course).find((m) => m.id === lesson.moduleId);
  const moduleTitle = module?.title || '';
  const topicNames = JSON.stringify((lesson.topics || []).map((t, i) => ({ id: t.id, number: partNumber(number, i), title: t.title })));
  const place = useMemo<NotePlace>(
    () => ({ serviceId: course?.serviceId || 'coach-education', course: courseTitle || course?.title || '', module: moduleTitle, subModule: [number, lesson.title].filter(Boolean).join(' '), topics: JSON.parse(topicNames) }),
    [course?.serviceId, courseTitle, course?.title, moduleTitle, number, lesson.title, topicNames]
  );
  const reader = (id: string) => {
    const i = notes.findIndex((n) => n.id === id);
    const next = notes[i + 1];
    return i < 0 ? null : (
      <NoteReader
        key={id}
        part={notes[i]}
        isRead={isNoteRead(id)}
        onRead={isStaffView ? undefined : onMarkRead}
        next={next}
        onNext={next ? () => openNote(next.id) : undefined}
        pdf={<NotePdfButton part={notes[i]} place={place} onOpen={() => setOpenPdf({ parts: [notes[i]], isWholeTopic: false })} />}
      />
    );
  };

  // Another sub-module starts at its own notes.
  useEffect(() => {
    setActiveSubTab(lesson.topics?.length ? 'topics' : 'materials');
    setExpandedTopicId(null);
    setOpenNoteId(null);
    setSelectedAnswers({});
    setShowResults({});
  }, [lesson.courseId, lesson.id]);

  // In-App Media Reader & Player State
  const [activeMediaToView, setActiveMediaToView] = useState<InAppMediaItem | null>(null);
  const [inlinePlayingVideoId, setInlinePlayingVideoId] = useState<string | null>(null);
  const [inlineMediaNotice, setInlineMediaNotice] = useState<string | null>(null);
  const [inlineMediaTimers, setInlineMediaTimers] = useState<Record<string, { currentTime: number; duration: number }>>({});

  // Assessment Hand-In State
  const [submissions, setSubmissions] = useState<Submission[]>(userSubmissions || []);
  const [activeAssessmentToHandIn, setActiveAssessmentToHandIn] = useState<LearningMaterial | null>(null);

  // Student <-> Instructor Q&A & Praise State scoped to this unit
  const [unitInteractions, setUnitInteractions] = useState<CourseInteraction[]>([]);
  const [feedbackTarget, setFeedbackTarget] = useState<InteractionTargetContext | null>(null);

  useEffect(() => {
    if (propInteractions) {
      setUnitInteractions(
        propInteractions.filter(
          (item) => item.courseId === lesson.courseId && item.lessonId === lesson.id
        )
      );
      return;
    }
    if (!currentUser?.uid) {
      setUnitInteractions([]);
      return;
    }
    educationService
      .getCourseInteractions({
        courseId: lesson.courseId,
        lessonId: lesson.id,
        studentId: currentUser.uid,
      })
      .then((list) => setUnitInteractions(list))
      .catch(() => {});
  }, [lesson.courseId, lesson.id, currentUser?.uid, propInteractions]);

  const handleCreatedInteraction = (created: CourseInteraction) => {
    setUnitInteractions((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
    onInteractionCreated?.(created);
  };

  useEffect(() => {
    if (userSubmissions !== undefined && (userSubmissions.length > 0 || Boolean(propInteractions))) {
      setSubmissions(userSubmissions);
      return;
    }
    if (!currentUser?.uid) {
      setSubmissions([]);
      return;
    }
    educationService
      .getSubmissions({ courseId: lesson.courseId, userId: currentUser.uid })
      .then((subs) => {
        setSubmissions(subs);
      })
      .catch(() => {});
  }, [lesson.courseId, currentUser?.uid, userSubmissions, propInteractions]);

  // Save current unit position so learner resumes from this unit (never track for staff preview)
  useEffect(() => {
    if (isStaffView || !currentUser?.uid || !lesson?.id) return;
    learningSessionTracker.saveLastPosition(currentUser.uid, {
      courseId: lesson.courseId,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
    });
  }, [isStaffView, currentUser?.uid, lesson.courseId, lesson.id, lesson.title]);

  // Filter materials belonging strictly to this unit (assessments never leak outside their unit)
  const unitMaterials = (materials || []).filter((m) => {
    if (m.lessonId) {
      return m.lessonId === lesson.id;
    }
    const isAssessment = m.isGradable || m.type === 'assignment' || m.type === 'test' || m.type === 'project' || m.type === 'quiz';
    return !isAssessment && m.courseId === lesson.courseId;
  });

  const unitSpecOfText = extractNormalizedQualitySpec(lesson);
  // Tasks that are about the whole sub-module. A task about one topic stands in that topic.
  const taskCount =
    unitMaterials.filter((m) => !m.topicId && !m.topicTitle && (m.isGradable || ['assignment', 'quiz', 'test', 'project', 'question'].includes(m.type))).length +
    (lesson.exercises?.length || 0) + (lesson.quizQuestions?.length ? 1 : 0);
  const hasText =
    Boolean(lesson.content?.trim()) || !(lesson.topics || []).length || Boolean(lesson.keyTakeaways?.length) ||
    unitSpecOfText.learningOutcomes.length + unitSpecOfText.competences.length + unitSpecOfText.learningTools.length > 0;

  const documentMaterials = unitMaterials.filter(
    (m) => m.type === 'document' || m.type === 'tactical_diagram'
  );
  const videoMaterials = unitMaterials.filter((m) => m.type === 'video');
  const audioMaterials = unitMaterials.filter((m) => m.type === 'audio');
  const assignmentMaterials = unitMaterials.filter(
    (m) => m.type === 'assignment' || m.type === 'project' || m.type === 'question'
  );
  const testMaterials = unitMaterials.filter(
    (m) => m.type === 'test' || m.type === 'quiz'
  );

  // Combine lesson.topics with any distinct topics created via assessments or materials in this unit
  const rawTopics = lesson.topics || [];
  const additionalTopicMap = new Map<string, UnitTopic>();
  unitMaterials.forEach((m) => {
    if (m.topicTitle) {
      const alreadyInRaw = rawTopics.some(
        (t) => (m.topicId && t.id === m.topicId) || t.title.trim().toLowerCase() === m.topicTitle?.trim().toLowerCase()
      );
      if (!alreadyInRaw) {
        const synId = m.topicId || `top_${m.topicTitle.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
        if (!additionalTopicMap.has(synId)) {
          additionalTopicMap.set(synId, {
            id: synId,
            title: m.topicTitle,
            description: `Curriculum module topic housing course assessments and practical drills.`,
            content: `Core pedagogical topic within ${lesson.title}. Complete the instructional drills and assessments assigned below.`,
          });
        }
      }
    }
  });
  const topics: UnitTopic[] = [...rawTopics, ...Array.from(additionalTopicMap.values())];
  
  // Aggregate videos: unit videos + course materials
  const videos: UnitVideo[] = [...(lesson.videos || [])];
  videoMaterials.forEach((vm) => {
    const url = vm.mediaUrl || vm.content;
    if (url && !videos.some((v) => v.url === url)) {
      videos.push({
        id: vm.id,
        title: vm.title,
        url,
        description: vm.description || 'Course Stream Demonstration',
        duration: vm.duration || '',
        provider: 'youtube',
      });
    }
  });

  // Aggregate resources & documents
  const resources: UnitResource[] = [...(lesson.resources || [])];
  documentMaterials.forEach((dm) => {
    const url = dm.mediaUrl || (dm.resourceLinks && dm.resourceLinks[0]?.url) || '';
    if (url && !resources.some((r) => r.url === url)) {
      resources.push({
        id: dm.id,
        title: dm.title,
        url,
        type: 'pdf',
        description: dm.description,
      });
    }
  });

  const books = lesson.books || [];
  const links = lesson.links || [];

  // Aggregate exercises & practical assignments
  const exercises: UnitExercise[] = [...(lesson.exercises || [])];
  assignmentMaterials.forEach((am) => {
    if (!exercises.some((e) => e.title === am.title)) {
      exercises.push({
        id: am.id,
        title: am.title,
        instructions: am.content || am.description,
        difficulty: 'intermediate',
        expectedDuration: '45 mins',
        hints: ['Review core lecture notes before completing'],
      });
    }
  });

  // Aggregate quiz questions
  const quizQuestions: UnitQuizQuestion[] = [...(lesson.quizQuestions || [])];
  testMaterials.forEach((qm: LearningMaterial) => {
    if (qm.quizData?.questions) {
      qm.quizData.questions.forEach((q) => {
        // Graded quizzes keep their answers in the database (task 4.6), so
        // learners take them in the quiz window, not in this practice check.
        if (typeof q.correctOptionIndex !== 'number') return;
        if (!quizQuestions.some((existing) => existing.id === q.id)) {
          quizQuestions.push({
            id: q.id,
            question: q.question,
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            explanation: q.explanation,
            points: q.points,
          });
        }
      });
    }
  });

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: optionIdx,
    }));
  };

  const handleCheckAnswer = (questionId: string) => {
    const checked = { ...showResults, [questionId]: true };
    setShowResults(checked);
    // The quiz of the sub-module is done when every question was answered and checked.
    const own = lesson.quizQuestions || [];
    if (!isStaffView && own.length > 0 && own.every((q) => checked[q.id])) onMarkRead?.(quizPartId(lesson));
  };

  const calculateQuizScore = () => {
    let correct = 0;
    quizQuestions.forEach((q) => {
      if (selectedAnswers[q.id] === q.correctOptionIndex) {
        correct++;
      }
    });
    return { correct, total: quizQuestions.length };
  };

  const score = calculateQuizScore();

  // An exercise that is written in the sub-module has nothing to hand in: the learner does it and says so.
  const doneButton = (ex: UnitExercise) => {
    if (isStaffView || !onMarkRead || !(lesson.exercises || []).some((e) => e.id === ex.id)) return null;
    const id = exercisePartId(lesson, ex.id);
    return isNoteRead(id) ? (
      <p className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-emerald-800">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        You have done this exercise
      </p>
    ) : (
      <button
        type="button"
        onClick={() => onMarkRead(id)}
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-[#245BFF] bg-white px-4 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"
      >
        <Check className="h-4 w-4" aria-hidden="true" />
        I have done this exercise
      </button>
    );
  };

  // Auto-open specific material when learner clicks "Resume From Where You Left Off"
  useEffect(() => {
    if (!autoOpenMaterialId) return;

    const docMatch = documentMaterials.find((d) => d.id === autoOpenMaterialId);
    if (docMatch) {
      const primaryLink = docMatch.mediaUrl || (docMatch.resourceLinks && docMatch.resourceLinks[0]?.url) || '';
      setActiveMediaToView({
        materialId: docMatch.id,
        title: docMatch.title,
        url: primaryLink,
        type: docMatch.format || 'document',
        description: docMatch.description,
        content: docMatch.content,
        pageCount: docMatch.pageCount,
        courseTitle: lesson.title,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      });
      onAutoOpenHandled?.();
      return;
    }

    const resMatch = resources.find((r) => r.id === autoOpenMaterialId || r.url === autoOpenMaterialId);
    if (resMatch) {
      setActiveMediaToView({
        materialId: resMatch.id,
        title: resMatch.title,
        url: resMatch.url,
        type: resMatch.type,
        description: resMatch.description,
        pageCount: resMatch.pageCount,
        fileSize: resMatch.fileSize,
        courseTitle: lesson.title,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      });
      onAutoOpenHandled?.();
      return;
    }

    const vidMatch = videos.find((v) => v.id === autoOpenMaterialId || v.url === autoOpenMaterialId);
    if (vidMatch) {
      setActiveMediaToView({
        materialId: vidMatch.id || vidMatch.url,
        title: vidMatch.title,
        url: vidMatch.url,
        type: 'video',
        description: vidMatch.description,
        duration: vidMatch.duration,
        courseTitle: lesson.title,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      });
      onAutoOpenHandled?.();
      return;
    }

    const audMatch = audioMaterials.find((a) => a.id === autoOpenMaterialId || a.mediaUrl === autoOpenMaterialId);
    if (audMatch) {
      setActiveMediaToView({
        materialId: audMatch.id,
        title: audMatch.title,
        url: audMatch.mediaUrl || audMatch.content,
        type: 'audio',
        description: audMatch.description,
        duration: audMatch.duration,
        courseTitle: lesson.title,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      });
      onAutoOpenHandled?.();
      return;
    }

    onAutoOpenHandled?.();
  }, [autoOpenMaterialId, lesson.id]);

  const resolvedCourseTitle = courseTitle || course?.title || lesson.title;
  const resolvedServiceId: ServiceId = course?.serviceId || 'coach-education';
  const unitInstructor = resolveTargetInstructor({ lesson, course });
  const unitAvailableInstructors = collectAvailableUnitInstructors({ lesson, course });

  const openUnitFeedback = (opts: {
    initialMode: 'question' | 'praise';
    material?: LearningMaterial | null;
    materialId?: string;
    materialTitle?: string;
    materialType?: string;
    topic?: UnitTopic | null;
  }) => {
    const resolved = resolveTargetInstructor({
      material: opts.material || undefined,
      lesson,
      course,
    });
    const avail = collectAvailableUnitInstructors({
      material: opts.material || undefined,
      lesson,
      course,
    });
    setFeedbackTarget({
      courseId: lesson.courseId,
      courseTitle: resolvedCourseTitle,
      serviceId: opts.material?.serviceId || resolvedServiceId,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      topicId: opts.topic?.id || opts.material?.topicId,
      topicTitle: opts.topic?.title || opts.material?.topicTitle,
      materialId: opts.materialId || opts.material?.id || opts.topic?.id || lesson.id,
      materialTitle: opts.materialTitle || opts.material?.title || opts.topic?.title || lesson.title,
      materialType: opts.materialType || opts.material?.type || (opts.topic ? 'topic' : 'unit'),
      instructorId: resolved.instructorId,
      instructorName: resolved.instructorName,
      instructorEmail: resolved.instructorEmail,
      instructorRole: resolved.instructorRole,
      availableInstructors: avail,
      unitTopics: topics,
      initialMode: opts.initialMode,
    });
  };

  // Helper to launch a video into the tracked Video Study Room modal
  const openVideoInTrackedRoom = (vid: UnitVideo) => {
    const matchingMat = videoMaterials.find((vm) => vm.id === vid.id || vm.mediaUrl === vid.url);
    const resolved = resolveTargetInstructor({ material: matchingMat, lesson, course });
    setActiveMediaToView({
      materialId: vid.id || vid.url,
      title: vid.title,
      url: vid.url,
      type: 'video',
      description: vid.description,
      duration: vid.duration,
      courseTitle: resolvedCourseTitle,
      courseId: lesson.courseId,
      serviceId: resolvedServiceId,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      topicId: matchingMat?.topicId,
      topicTitle: matchingMat?.topicTitle,
      instructorId: resolved.instructorId,
      instructorName: resolved.instructorName,
      instructorEmail: resolved.instructorEmail,
      instructorRole: resolved.instructorRole,
    });
  };

  const subTabClass = (active: boolean) =>
    `relative min-h-[44px] px-3 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer border-b-2 -mb-px focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#245BFF] ${
      active ? 'border-[#245BFF] text-black font-semibold' : 'border-transparent text-[#5E6168] hover:text-black'
    }`;
  const filterPillClass = (active: boolean) =>
    `min-h-[36px] px-3 rounded-full transition-colors cursor-pointer whitespace-nowrap text-[13px] ${
      active ? 'bg-black text-white font-semibold' : 'bg-white text-black border border-[#E2E2DC] hover:border-[#9DB4FF]'
    }`;

  return (
    <div className="space-y-5 text-xs text-slate-700">
      {/* Unit instructor, with Praise and Ask instructor. */}
      <div className="p-3.5 sm:p-4 rounded-[18px] bg-white border border-[#E2E2DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-[#245BFF] text-white font-bold flex items-center justify-center text-[15px] shrink-0" aria-hidden="true">
            {unitInstructor.instructorName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-[12px] text-[#5E6168]">
              {isStaffView ? 'Instructor (faculty preview)' : 'Your instructor'}
            </div>
            <div className="font-bold text-black text-[15px] min-w-0 wrap-break-word">
              {unitInstructor.instructorName}
            </div>
            {unitInstructor.instructorRole && (
              <div className="text-[12px] text-[#5E6168] min-w-0 wrap-break-word">{unitInstructor.instructorRole}</div>
            )}
          </div>
        </div>

        {!isStaffView && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => openUnitFeedback({ initialMode: 'praise' })}
              className="min-h-[40px] px-3.5 rounded-[12px] text-[14px] font-semibold bg-white text-black border border-[#E2E2DC] hover:bg-[#F3F3EF] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ThumbsUp className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
              <span>Praise</span>
            </button>
            <button
              type="button"
              onClick={() => openUnitFeedback({ initialMode: 'question' })}
              className="min-h-[40px] px-3.5 rounded-[12px] text-[14px] font-semibold bg-[#245BFF] hover:bg-[#1A46D6] text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>Ask instructor</span>
            </button>
          </div>
        )}
      </div>

      {/* Unit Sub-tabs bar */}
      <div className="flex items-center gap-1 border-b border-[#E2E2DC] flex-wrap text-[14px]" role="group" aria-label="Study sections">
        {topics.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('topics')}
            aria-pressed={activeSubTab === 'topics'}
          className={subTabClass(activeSubTab === 'topics')}
          >
            <Layers className="w-4 h-4" aria-hidden="true" />
            <span>Topics ({topics.length})</span>
          </button>
        )}

        {hasText && (
        <button
          type="button"
          onClick={() => setActiveSubTab('text')}
          aria-pressed={activeSubTab === 'text'}
          className={subTabClass(activeSubTab === 'text')}
        >
          <FileText className="w-4 h-4" aria-hidden="true" />
          <span>Text</span>
        </button>
        )}

        <button
          type="button"
          onClick={() => setActiveSubTab('materials')}
          aria-pressed={activeSubTab === 'materials'}
          className={subTabClass(activeSubTab === 'materials')}
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          <span>All materials ({unitMaterials.length + videos.length + resources.length + books.length + links.length + exercises.length + quizQuestions.length})</span>
        </button>

        {videos.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('videos')}
            aria-pressed={activeSubTab === 'videos'}
          className={subTabClass(activeSubTab === 'videos')}
          >
            <Video className="w-4 h-4" aria-hidden="true" />
            <span>Videos ({videos.length})</span>
          </button>
        )}

        {audioMaterials.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('audios')}
            aria-pressed={activeSubTab === 'audios'}
          className={subTabClass(activeSubTab === 'audios')}
          >
            <Volume2 className="w-4 h-4" aria-hidden="true" />
            <span>Audio ({audioMaterials.length})</span>
          </button>
        )}

        {resources.length + notes.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('resources')}
            aria-pressed={activeSubTab === 'resources'}
          className={subTabClass(activeSubTab === 'resources')}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>{notes.length ? 'PDF notes' : 'Documents'} ({resources.length + notes.length})</span>
          </button>
        )}

        {books.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('books')}
            aria-pressed={activeSubTab === 'books'}
          className={subTabClass(activeSubTab === 'books')}
          >
            <BookMarked className="w-4 h-4" aria-hidden="true" />
            <span>Books ({books.length})</span>
          </button>
        )}

        {links.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('links')}
            aria-pressed={activeSubTab === 'links'}
          className={subTabClass(activeSubTab === 'links')}
          >
            <LinkIcon className="w-4 h-4" aria-hidden="true" />
            <span>Links ({links.length})</span>
          </button>
        )}

        {exercises.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('exercises')}
            aria-pressed={activeSubTab === 'exercises'}
          className={subTabClass(activeSubTab === 'exercises')}
          >
            <Award className="w-4 h-4" aria-hidden="true" />
            <span>Exercises ({exercises.length})</span>
          </button>
        )}

        {quizQuestions.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSubTab('quiz')}
            aria-pressed={activeSubTab === 'quiz'}
          className={subTabClass(activeSubTab === 'quiz')}
          >
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
            <span>Quiz ({quizQuestions.length})</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveSubTab('qa')}
          aria-pressed={activeSubTab === 'qa'}
          className={subTabClass(activeSubTab === 'qa')}
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
          <span>Questions ({unitInteractions.length})</span>
        </button>
      </div>

      {/* SUB-TAB 0: INTERACTIVE COURSE LEARNING ROOM & GROUPED MATERIALS */}
      {activeSubTab === 'materials' && (
        <div className="space-y-5 animate-in fade-in">
          {/* Short summary and filters for this unit's materials. */}
          <div className="space-y-3">
            <p className="text-[14px] text-[#5E6168]">
              {isStaffView
                ? 'Faculty preview: what learners see, without tracking or hand-in.'
                : `${unitMaterials.length + videos.length + resources.length + books.length + links.length + exercises.length + quizQuestions.length} items in this ${wordFor(number)}. Open any item to read, watch or hand in.`}
            </p>

            {/* Quick Category Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap pb-0.5" role="group" aria-label="Filter materials">
              <button
                type="button"
                onClick={() => setMaterialGroupFilter('all')}
                aria-pressed={materialGroupFilter === 'all'}
                className={filterPillClass(materialGroupFilter === 'all')}
              >
                All ({unitMaterials.length + videos.length + resources.length + books.length + links.length + exercises.length + quizQuestions.length})
              </button>
              <button
                type="button"
                onClick={() => setMaterialGroupFilter('documents')}
                aria-pressed={materialGroupFilter === 'documents'}
                className={filterPillClass(materialGroupFilter === 'documents')}
              >
                Documents ({documentMaterials.length + resources.length})
              </button>
              <button
                type="button"
                onClick={() => setMaterialGroupFilter('videos')}
                aria-pressed={materialGroupFilter === 'videos'}
                className={filterPillClass(materialGroupFilter === 'videos')}
              >
                Videos ({videos.length})
              </button>
              {audioMaterials.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMaterialGroupFilter('audios')}
                  aria-pressed={materialGroupFilter === 'audios'}
                className={filterPillClass(materialGroupFilter === 'audios')}
                >
                  Audio ({audioMaterials.length})
                </button>
              )}
              {(assignmentMaterials.length > 0 || exercises.length > 0) && (
                <button
                  type="button"
                  onClick={() => setMaterialGroupFilter('assignments')}
                  aria-pressed={materialGroupFilter === 'assignments'}
                className={filterPillClass(materialGroupFilter === 'assignments')}
                >
                  Assignments ({assignmentMaterials.length + exercises.length})
                </button>
              )}
              {(testMaterials.length > 0 || quizQuestions.length > 0) && (
                <button
                  type="button"
                  onClick={() => setMaterialGroupFilter('tests')}
                  aria-pressed={materialGroupFilter === 'tests'}
                className={filterPillClass(materialGroupFilter === 'tests')}
                >
                  Tests and quizzes ({testMaterials.length + quizQuestions.length})
                </button>
              )}
            </div>
          </div>

          {/* 1. DOCUMENTS, GOOGLE DOCS & STUDY NOTES SECTION */}
          {(materialGroupFilter === 'all' || materialGroupFilter === 'documents') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-black text-[16px] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                  <span>Documents and notes ({documentMaterials.length + resources.length})</span>
                </h4>
                <span className="text-[12px] text-[#5E6168]">Not graded</span>
              </div>

              {documentMaterials.length === 0 && resources.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-500 text-xs">
                  No documents in this {wordFor(number)} yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Top-Level Learning Materials (Documents) */}
                  {documentMaterials.map((dm) => {
                    const primaryLink = dm.mediaUrl || (dm.resourceLinks && dm.resourceLinks[0]?.url) || '';
                    const parsed = primaryLink ? parseEmbeddableMedia(primaryLink, 'document') : null;
                    const isGraded = dm.isGradable ?? false;
                    const docPacing = calculateEducationalPacing(dm.content, dm.pageCount, dm.description);
                    const savedDocProgress = learningSessionTracker.getMaterialProgress(
                      currentUser?.uid || 'learner',
                      lesson.courseId,
                      dm.id
                    );
                    const isRead = Boolean(readMaterialIds?.has(dm.id));

                    return (
                      <div
                        key={dm.id}
                        className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 transition-all shadow-2xs flex flex-col justify-between space-y-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                              <FileText className="w-3 h-3 text-blue-600" />
                              <span>{parsed?.platform?.toUpperCase().replace('_', ' ') || 'STUDY DOCUMENT'}</span>
                            </span>
                            {isGraded ? (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                Graded: {dm.totalPoints} pts
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-indigo-600" />
                                <span>{docPacing.pageCount}p • Min {docPacing.minimumRequiredMinutes}m • Rec ~{docPacing.recommendedMinutes}m</span>
                              </span>
                            )}
                          </div>
                          <h5 className="font-bold text-slate-900 text-xs leading-snug wrap-break-word">
                            {dm.title}
                          </h5>
                          <ReadMore lines={2} className="text-[11px] text-slate-600 leading-relaxed">
                            {dm.description || dm.content}
                          </ReadMore>
                          {!isRead && (savedDocProgress.timeSpentSeconds > 0 || savedDocProgress.scrollPercent > 0) && (
                            <div className="text-[10px] font-semibold text-blue-700 bg-blue-50/70 px-2 py-1 rounded-lg border border-blue-100">
                              Paused at {savedDocProgress.scrollPercent}% scrolled • {learningSessionTracker.formatTime(savedDocProgress.timeSpentSeconds)} studied
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                const resolved = resolveTargetInstructor({ material: dm, lesson, course });
                                setActiveMediaToView({
                                  materialId: dm.id,
                                  title: dm.title,
                                  url: primaryLink || '',
                                  type: dm.format || 'document',
                                  description: dm.description,
                                  content: dm.content,
                                  pageCount: dm.pageCount,
                                  courseTitle: resolvedCourseTitle,
                                  courseId: lesson.courseId,
                                  serviceId: dm.serviceId || resolvedServiceId,
                                  lessonId: lesson.id,
                                  lessonTitle: lesson.title,
                                  topicId: dm.topicId,
                                  topicTitle: dm.topicTitle,
                                  instructorId: resolved.instructorId,
                                  instructorName: resolved.instructorName,
                                  instructorEmail: resolved.instructorEmail,
                                  instructorRole: resolved.instructorRole,
                                });
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
                                isRead
                                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>
                                {isStaffView
                                  ? 'Preview Document →'
                                  : isRead
                                  ? 'Review Document'
                                  : savedDocProgress.timeSpentSeconds > 0
                                  ? 'Resume Document →'
                                  : 'Open & Study Document →'}
                              </span>
                            </button>

                            {!isStaffView && (
                              <div className="flex items-center gap-1.5 text-xs">
                                {isRead ? (
                                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Read Verified ✓</span>
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-amber-600" />
                                    <span>Study Required</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                            <span className="min-w-0 wrap-break-word">
                              Instructor: <strong className="text-slate-700">{resolveTargetInstructor({ material: dm, lesson, course }).instructorName}</strong>
                            </span>
                            {!isStaffView && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openUnitFeedback({ initialMode: 'praise', material: dm })}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Send Thumbs Up / Praise to Instructor"
                                >
                                  <ThumbsUp className="w-3 h-3" />
                                  <span>Praise</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openUnitFeedback({ initialMode: 'question', material: dm })}
                                  className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Ask Instructor a Question or Enquiry"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>Ask</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Unit-Level Resources */}
                  {resources.map((res) => {
                    const resPacing = calculateEducationalPacing(undefined, res.pageCount, res.description, res.fileSize);
                    const savedResProgress = learningSessionTracker.getMaterialProgress(
                      currentUser?.uid || 'learner',
                      lesson.courseId,
                      res.id
                    );
                    const isRead = Boolean(readMaterialIds?.has(res.id));

                    return (
                      <div
                        key={res.id}
                        className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 transition-all shadow-2xs flex flex-col justify-between space-y-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-slate-100 text-slate-700 flex items-center gap-1">
                              <FileText className="w-3 h-3 text-slate-600" />
                              <span>{res.type.toUpperCase()} • {res.fileSize || '1.8 MB'}</span>
                            </span>
                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                              {resPacing.pageCount}p • Min {resPacing.minimumRequiredMinutes}m Read
                            </span>
                          </div>
                          <h5 className="font-bold text-slate-900 text-xs leading-snug wrap-break-word">
                            {res.title}
                          </h5>
                          <ReadMore lines={2} className="text-[11px] text-slate-600 leading-relaxed">
                            {res.description || 'Supplementary course study document.'}
                          </ReadMore>
                          {!isRead && (savedResProgress.timeSpentSeconds > 0 || savedResProgress.scrollPercent > 0) && (
                            <div className="text-[10px] font-semibold text-blue-700 bg-blue-50/70 px-2 py-1 rounded-lg border border-blue-100">
                              Paused at {savedResProgress.scrollPercent}% scrolled • {learningSessionTracker.formatTime(savedResProgress.timeSpentSeconds)} studied
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMediaToView({
                                  materialId: res.id,
                                  title: res.title,
                                  url: res.url,
                                  type: res.type,
                                  description: res.description,
                                  pageCount: res.pageCount,
                                  fileSize: res.fileSize,
                                  courseTitle: resolvedCourseTitle,
                                  courseId: lesson.courseId,
                                  serviceId: resolvedServiceId,
                                  lessonId: lesson.id,
                                  lessonTitle: lesson.title,
                                  instructorId: unitInstructor.instructorId,
                                  instructorName: unitInstructor.instructorName,
                                  instructorEmail: unitInstructor.instructorEmail,
                                  instructorRole: unitInstructor.instructorRole,
                                });
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
                                isRead
                                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>
                                {isStaffView
                                  ? 'Preview Resource →'
                                  : isRead
                                  ? 'Review Resource'
                                  : savedResProgress.timeSpentSeconds > 0
                                  ? 'Resume Resource →'
                                  : 'Open in Study Room →'}
                              </span>
                            </button>
                            {!isStaffView && (
                              <div className="flex items-center gap-1.5 text-xs">
                                {isRead ? (
                                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Reviewed ✓</span>
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-amber-600" />
                                    <span>Study Required</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                            <span className="min-w-0 wrap-break-word">Instructor: <strong className="text-slate-700">{unitInstructor.instructorName}</strong></span>
                            {!isStaffView && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openUnitFeedback({
                                      initialMode: 'praise',
                                      materialId: res.id,
                                      materialTitle: res.title,
                                      materialType: res.type || 'resource',
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <ThumbsUp className="w-3 h-3" />
                                  <span>Praise</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openUnitFeedback({
                                      initialMode: 'question',
                                      materialId: res.id,
                                      materialTitle: res.title,
                                      materialType: res.type || 'resource',
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>Ask</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 2. TACTICAL VIDEOS & STREAMS SECTION */}
          {(materialGroupFilter === 'all' || materialGroupFilter === 'videos') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-black text-[16px] flex items-center gap-2">
                  <Video className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                  <span>Videos ({videos.length})</span>
                </h4>
                <span className="text-[12px] text-[#5E6168]">
                  Watch to the end
                </span>
              </div>

              {inlineMediaNotice && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2">
                  <span>{inlineMediaNotice}</span>
                  <button
                    type="button"
                    onClick={() => setInlineMediaNotice(null)}
                    className="text-amber-600 hover:text-amber-900 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {videos.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-500 text-xs">
                  No videos in this {wordFor(number)} yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {videos.map((vid) => {
                    const parsed = parseEmbeddableMedia(vid.url, 'video');
                    const isPlayingInline = inlinePlayingVideoId === vid.id;
                    const vidTargetId = vid.id || vid.url;
                    const isWatched = Boolean(
                      (vid.id && watchedVideoIds?.has(vid.id)) ||
                      (vid.url && watchedVideoIds?.has(vid.url))
                    );
                    const savedVidProg = learningSessionTracker.getMaterialProgress(
                      currentUser?.uid || 'learner',
                      lesson.courseId,
                      vidTargetId
                    );
                    const liveVidTimer = inlineMediaTimers[vidTargetId];
                    const vidTotalSecs = liveVidTimer?.duration
                      ? Math.round(liveVidTimer.duration)
                      : savedVidProg.videoDuration > 0
                      ? Math.round(savedVidProg.videoDuration)
                      : 0;
                    const vidElapsedSecs = vidTotalSecs > 0
                      ? isWatched
                        ? vidTotalSecs
                        : Math.min(vidTotalSecs, Math.floor(liveVidTimer?.currentTime ?? savedVidProg.videoTimestamp ?? 0))
                      : Math.floor(liveVidTimer?.currentTime ?? savedVidProg.videoTimestamp ?? 0);
                    const vidCountdownSecs = vidTotalSecs > 0
                      ? isWatched
                        ? 0
                        : Math.max(0, vidTotalSecs - vidElapsedSecs)
                      : 0;

                    return (
                      <div
                        key={vid.id}
                        className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between"
                      >
                        {/* Video Screen / Launcher */}
                        <div className="aspect-video w-full bg-slate-900 relative flex items-center justify-center">
                          {isPlayingInline ? (
                            parsed.type === 'video_direct' ? (
                              <video
                                controls
                                {...playerGuard(canDownload)}
                                autoPlay
                                className="w-full h-full object-contain"
                                src={parsed.embedUrl}
                                onLoadedMetadata={(e) => {
                                  const dur = e.currentTarget.duration;
                                  if (dur > 0) {
                                    setInlineMediaTimers((prev) => ({
                                      ...prev,
                                      [vidTargetId]: { currentTime: savedVidProg.videoTimestamp || 0, duration: dur },
                                    }));
                                  }
                                  if (savedVidProg.videoTimestamp > 2 && savedVidProg.videoTimestamp < dur - 2) {
                                    e.currentTarget.currentTime = savedVidProg.videoTimestamp;
                                  }
                                }}
                                onTimeUpdate={(e) => {
                                  const ct = e.currentTarget.currentTime;
                                  const dur = e.currentTarget.duration;
                                  setInlineMediaTimers((prev) => ({
                                    ...prev,
                                    [vidTargetId]: { currentTime: ct, duration: dur || prev[vidTargetId]?.duration || 0 },
                                  }));
                                  learningSessionTracker.saveMaterialProgress(
                                    currentUser?.uid || 'learner',
                                    lesson.courseId,
                                    {
                                      materialId: vidTargetId,
                                      lessonId: lesson.id,
                                      hasOpened: true,
                                      videoTimestamp: ct,
                                      videoDuration: dur,
                                      maxWatchedSeconds: Math.max(savedVidProg.maxWatchedSeconds || 0, ct),
                                    }
                                  );
                                }}
                                onEnded={(e) => {
                                  const ct = e.currentTarget.currentTime;
                                  const dur = e.currentTarget.duration;
                                  if (dur > 0) {
                                    setInlineMediaTimers((prev) => ({
                                      ...prev,
                                      [vidTargetId]: { currentTime: dur, duration: dur },
                                    }));
                                  }
                                  if (dur > 0 && ct >= dur - 2) {
                                    learningSessionTracker.saveMaterialProgress(
                                      currentUser?.uid || 'learner',
                                      lesson.courseId,
                                      {
                                        materialId: vidTargetId,
                                        lessonId: lesson.id,
                                        hasOpened: true,
                                        videoTimestamp: dur,
                                        videoDuration: dur,
                                        videoWatchedToEnd: true,
                                        isCompleted: true,
                                      }
                                    );
                                    onMarkVideoWatched?.(vidTargetId);
                                  }
                                }}
                              />
                            ) : (
                              <iframe
                                title={vid.title}
                                src={parsed.embedUrl}
                                className="w-full h-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                referrerPolicy="strict-origin-when-cross-origin"
                                allowFullScreen
                              />
                            )
                          ) : (
                            <div className="text-center p-4 space-y-2">
                              <button
                                type="button"
                                onClick={() => openVideoInTrackedRoom(vid)}
                                className="w-12 h-12 rounded-full bg-white/95 hover:bg-white text-purple-600 flex items-center justify-center mx-auto shadow-lg transition-transform hover:scale-105 cursor-pointer"
                                title="Open Video Study Room to watch and verify completion"
                              >
                                <Play className="w-5 h-5 ml-0.5 fill-purple-600" />
                              </button>
                              <span className="text-[11px] text-slate-200 font-semibold block">
                                {isWatched
                                  ? 'Watched to End ✓ • Click to Rewatch'
                                  : savedVidProg.videoTimestamp > 3
                                  ? `Resume Video from ${learningSessionTracker.formatTime(savedVidProg.videoTimestamp)}`
                                  : 'Open Tracked Video Study Room'}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Video Metadata */}
                        <div className="p-3.5 space-y-2">
                          {(() => {
                            const matchingMat = videoMaterials.find(
                              (vm) => vm.id === vid.id || vm.mediaUrl === vid.url
                            );
                            return (
                              <>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[11px] font-semibold capitalize text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                                    {vidTotalSecs > 0
                                      ? `${learningSessionTracker.formatTime(vidTotalSecs)}`
                                      : vid.duration || 'Video Lecture'}{' '}
                                    • {parsed.platform?.toUpperCase().replace('_', ' ') || 'STREAM'}
                                  </span>
                                  {matchingMat?.liveSessionId && (
                                    <span className="text-[10px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-200 flex items-center gap-1">
                                      <Video className="w-3 h-3 text-red-600" />
                                      <span>Recorded Live Lecture</span>
                                    </span>
                                  )}
                                  {!isStaffView && (
                                    isWatched ? (
                                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                        Watched to End ✓
                                      </span>
                                    ) : vidTotalSecs > 0 ? (
                                      <span className="text-[10px] font-mono font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 flex items-center gap-1">
                                        <Clock className="w-3 h-3 text-purple-600" />
                                        {learningSessionTracker.formatTime(vidElapsedSecs)} / {learningSessionTracker.formatTime(vidTotalSecs)} • {learningSessionTracker.formatTime(vidCountdownSecs)} left
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                                        <Clock className="w-3 h-3 text-amber-600" />
                                        Watch to End Required
                                      </span>
                                    )
                                  )}
                                </div>
                                {matchingMat?.topicTitle && (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    <Layers className="w-3 h-3 text-indigo-600" />
                                    <span>Topic: {matchingMat.topicTitle}</span>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                          <h5 className="font-bold text-slate-900 text-xs leading-snug wrap-break-word">
                            {vid.title}
                          </h5>
                          <ReadMore lines={2} className="text-[11px] text-slate-500">
                            {vid.description}
                          </ReadMore>

                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => openVideoInTrackedRoom(vid)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                                  isWatched && !isStaffView
                                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                                    : 'bg-purple-600 hover:bg-purple-700 text-white shadow-2xs'
                                }`}
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                                <span>
                                  {isStaffView
                                    ? 'Preview Video →'
                                    : isWatched
                                    ? 'Rewatch Video'
                                    : savedVidProg.videoTimestamp > 3
                                    ? `Resume (${learningSessionTracker.formatTime(savedVidProg.videoTimestamp)})`
                                    : 'Watch & Verify →'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (!isStaffView && !isPlayingInline && parsed.type !== 'video_direct') {
                                    setInlineMediaNotice('Inline preview opened below. To track playback up to the end and unlock completion, use "Watch & Verify" to open the Video Study Room.');
                                  }
                                  setInlinePlayingVideoId(isPlayingInline ? null : vid.id);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer"
                              >
                                {isPlayingInline ? 'Hide Inline' : 'Inline Preview'}
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                              <span className="min-w-0 wrap-break-word">Instructor: <strong className="text-slate-700">{unitInstructor.instructorName}</strong></span>
                              {!isStaffView && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openUnitFeedback({
                                        initialMode: 'praise',
                                        material: videoMaterials.find((vm) => vm.id === vid.id || vm.mediaUrl === vid.url) || null,
                                        materialId: vidTargetId,
                                        materialTitle: vid.title,
                                        materialType: 'video',
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <ThumbsUp className="w-3 h-3" />
                                    <span>Praise</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openUnitFeedback({
                                        initialMode: 'question',
                                        material: videoMaterials.find((vm) => vm.id === vid.id || vm.mediaUrl === vid.url) || null,
                                        materialId: vidTargetId,
                                        materialTitle: vid.title,
                                        materialType: 'video',
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    <span>Ask</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3. AUDIO LECTURES & PODCASTS SECTION */}
          {audioMaterials.length > 0 && (materialGroupFilter === 'all' || materialGroupFilter === 'audios') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-black text-[16px] flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                  <span>Audio lectures ({audioMaterials.length})</span>
                </h4>
                <span className="text-[12px] text-[#5E6168]">
                  Listen to the end
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {audioMaterials.map((aud) => {
                  const audioSrc = aud.mediaUrl || aud.content;
                  const isListened = Boolean(readMaterialIds?.has(aud.id));
                  const savedAudProg = learningSessionTracker.getMaterialProgress(
                    currentUser?.uid || 'learner',
                    lesson.courseId,
                    aud.id
                  );
                  const liveAudTimer = inlineMediaTimers[aud.id];
                  const audTotalSecs = liveAudTimer?.duration
                    ? Math.round(liveAudTimer.duration)
                    : savedAudProg.audioDuration > 0
                    ? Math.round(savedAudProg.audioDuration)
                    : 0;
                  const audElapsedSecs = audTotalSecs > 0
                    ? isListened
                      ? audTotalSecs
                      : Math.min(audTotalSecs, Math.floor(liveAudTimer?.currentTime ?? savedAudProg.audioTimestamp ?? 0))
                    : Math.floor(liveAudTimer?.currentTime ?? savedAudProg.audioTimestamp ?? 0);
                  const audCountdownSecs = audTotalSecs > 0
                    ? isListened
                      ? 0
                      : Math.max(0, audTotalSecs - audElapsedSecs)
                    : 0;

                  return (
                    <div
                      key={aud.id}
                      className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
                            <Volume2 className="w-3 h-3" />
                            <span>Audio Lecture{audTotalSecs > 0 ? ` • ${learningSessionTracker.formatTime(audTotalSecs)}` : ''}</span>
                          </span>
                          {isListened ? (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Listened to End ✓
                            </span>
                          ) : audTotalSecs > 0 ? (
                            <span className="text-[10px] font-mono font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-indigo-600" />
                              {learningSessionTracker.formatTime(audElapsedSecs)} / {learningSessionTracker.formatTime(audTotalSecs)} • {learningSessionTracker.formatTime(audCountdownSecs)} left
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-amber-600" />
                              Listen to End Required
                            </span>
                          )}
                        </div>

                        <div>
                          <h5 className="font-bold text-slate-900 text-xs">{aud.title}</h5>
                          <ReadMore lines={2} className="text-[11px] text-slate-600 mt-0.5">
                            {aud.description || 'Listen to this coach audio lecture commentary.'}
                          </ReadMore>
                        </div>

                        {audioSrc ? (
                          <div className="p-2 bg-slate-50 rounded-xl border border-slate-200">
                            <audio
                              controls
                              {...playerGuard(canDownload)}
                              src={audioSrc}
                              className="w-full h-8"
                              onLoadedMetadata={(e) => {
                                const dur = e.currentTarget.duration;
                                if (dur > 0) {
                                  setInlineMediaTimers((prev) => ({
                                    ...prev,
                                    [aud.id]: { currentTime: savedAudProg.audioTimestamp || 0, duration: dur },
                                  }));
                                  learningSessionTracker.saveMaterialProgress(
                                    currentUser?.uid || 'learner',
                                    lesson.courseId,
                                    {
                                      materialId: aud.id,
                                      lessonId: lesson.id,
                                      hasOpened: true,
                                      audioDuration: dur,
                                    }
                                  );
                                }
                                if (savedAudProg.audioTimestamp > 2 && savedAudProg.audioTimestamp < dur - 2) {
                                  e.currentTarget.currentTime = savedAudProg.audioTimestamp;
                                }
                              }}
                              onTimeUpdate={(e) => {
                                const ct = e.currentTarget.currentTime;
                                const dur = e.currentTarget.duration;
                                setInlineMediaTimers((prev) => ({
                                  ...prev,
                                  [aud.id]: { currentTime: ct, duration: dur || prev[aud.id]?.duration || 0 },
                                }));
                                learningSessionTracker.saveMaterialProgress(
                                  currentUser?.uid || 'learner',
                                  lesson.courseId,
                                  {
                                    materialId: aud.id,
                                    lessonId: lesson.id,
                                    hasOpened: true,
                                    audioTimestamp: ct,
                                    audioDuration: dur,
                                  }
                                );
                              }}
                              onEnded={(e) => {
                                const dur = e.currentTarget.duration;
                                if (dur > 0) {
                                  setInlineMediaTimers((prev) => ({
                                    ...prev,
                                    [aud.id]: { currentTime: dur, duration: dur },
                                  }));
                                  learningSessionTracker.saveMaterialProgress(
                                    currentUser?.uid || 'learner',
                                    lesson.courseId,
                                    {
                                      materialId: aud.id,
                                      lessonId: lesson.id,
                                      hasOpened: true,
                                      audioTimestamp: dur,
                                      audioDuration: dur,
                                      audioListenedToEnd: true,
                                      isCompleted: true,
                                    }
                                  );
                                  onMarkRead?.(aud.id);
                                }
                              }}
                            />
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-600 italic">No audio stream attached</div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            const resolved = resolveTargetInstructor({ material: aud, lesson, course });
                            setActiveMediaToView({
                              materialId: aud.id,
                              title: aud.title,
                              url: audioSrc || '',
                              type: 'audio',
                              description: aud.description,
                              duration: aud.duration,
                              courseTitle: resolvedCourseTitle,
                              courseId: lesson.courseId,
                              serviceId: aud.serviceId || resolvedServiceId,
                              lessonId: lesson.id,
                              lessonTitle: lesson.title,
                              topicId: aud.topicId,
                              topicTitle: aud.topicTitle,
                              instructorId: resolved.instructorId,
                              instructorName: resolved.instructorName,
                              instructorEmail: resolved.instructorEmail,
                              instructorRole: resolved.instructorRole,
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isListened
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>
                            {isStaffView
                              ? 'Preview Audio →'
                              : isListened
                              ? 'Replay in Study Room'
                              : savedAudProg.audioTimestamp > 3
                              ? `Resume (${learningSessionTracker.formatTime(savedAudProg.audioTimestamp)})`
                              : 'Open & Complete Audio →'}
                          </span>
                        </button>

                        {!isStaffView && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openUnitFeedback({ initialMode: 'praise', material: aud })}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <ThumbsUp className="w-3 h-3" />
                              <span>Praise</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openUnitFeedback({ initialMode: 'question', material: aud })}
                              className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>Ask</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. GRADED ASSIGNMENTS & PRACTICAL EXERCISES SECTION */}
          {(assignmentMaterials.length > 0 || exercises.length > 0) &&
            (materialGroupFilter === 'all' || materialGroupFilter === 'assignments') && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-black text-[16px] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                    <span>Assignments and drills ({assignmentMaterials.length + exercises.length})</span>
                  </h4>
                  <span className="text-[12px] text-[#5E6168]">
                    Graded
                  </span>
                </div>

                <div className="space-y-3">
                  {/* Top-Level Assignment Materials */}
                  {assignmentMaterials.map((asm) => {
                    const existingSub = submissions.find(
                      (s) => s.materialId === asm.id && (!currentUser || s.userId === currentUser.uid)
                    );

                    return (
                      <div
                        key={asm.id}
                        className="p-4 rounded-2xl bg-white border border-amber-200 shadow-2xs space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-amber-100 text-amber-800 border border-amber-300">
                              Assignment Assessment
                            </span>
                            <span className="text-xs font-bold text-slate-900">{asm.title}</span>
                            {asm.topicTitle && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
                                <Layers className="w-3 h-3 text-purple-600" />
                                <span>Topic: {asm.topicTitle}</span>
                              </span>
                            )}
                            {existingSub && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  isGradeApprovedForLearner(existingSub)
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : existingSub.gradeApprovalStatus === 'pending_approval'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : isGradeRevisionApproved(existingSub)
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-blue-50 text-blue-800 border-blue-200'
                                }`}
                              >
                                {isGradeApprovedForLearner(existingSub)
                                  ? `Graded: ${existingSub.score}/${existingSub.maxScore} (${existingSub.gradeLetter || 'Done'})`
                                  : existingSub.gradeApprovalStatus === 'pending_approval'
                                  ? 'Evaluated • Pending Admin Approval'
                                  : isGradeRevisionApproved(existingSub)
                                  ? 'Revision Requested'
                                  : 'Handed In • Under Review'}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 self-start sm:self-auto">
                            Total Marks: {asm.totalPoints || 100} pts
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          {asm.content || asm.description}
                        </p>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                          {asm.dueDate ? (
                            <div className="text-[11px] text-slate-500 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              <span>Due Date: {safeFormatDate(asm.dueDate)}</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-600">Open submission period</span>
                          )}

                          <div className="flex items-center gap-2">
                            {asm.mediaUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveMediaToView({
                                    title: asm.title,
                                    url: asm.mediaUrl || '',
                                    type: asm.type,
                                    description: asm.content || asm.description,
                                    courseTitle: lesson.title,
                                  })
                                }
                                className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                                <span>View Prompt</span>
                              </button>
                            )}

                            {!isStaffView ? (
                              <button
                                type="button"
                                onClick={() => setActiveAssessmentToHandIn(asm)}
                                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>{existingSub ? 'View / Resubmit Assignment' : 'Hand In Assignment / Solution'}</span>
                              </button>
                            ) : (
                              <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                                Graded Assignment · Evaluated in Grading Console
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Unit-Level Practical Exercises */}
                  {exercises.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-blue-50 text-blue-700 border border-blue-200">
                            Practical Drill
                          </span>
                          <span className="text-xs font-bold text-slate-900">{ex.title}</span>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {ex.expectedDuration || '45 mins'} • {ex.difficulty || 'Intermediate'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                        {ex.instructions}
                      </p>

                      {ex.hints && ex.hints.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                          <strong>Coach Hint:</strong> {ex.hints[0]}
                        </div>
                      )}
                      {doneButton(ex)}
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* 5. TESTS, EXAMS & INTERACTIVE QUIZZES SECTION */}
          {(testMaterials.length > 0 || quizQuestions.length > 0) &&
            (materialGroupFilter === 'all' || materialGroupFilter === 'tests') && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-black text-[16px] flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                    <span>Tests and quizzes ({testMaterials.length + quizQuestions.length})</span>
                  </h4>
                  <span className="text-[12px] text-[#5E6168]">
                    Graded
                  </span>
                </div>

                {/* Individual Test / Quiz Materials */}
                {testMaterials.length > 0 && (
                  <div className="space-y-3">
                    {testMaterials.map((tm) => {
                      const existingSub = submissions.find(
                        (s) => s.materialId === tm.id && (!currentUser || s.userId === currentUser.uid)
                      );

                      return (
                        <div
                          key={tm.id}
                          className="p-4 rounded-2xl bg-white border border-rose-200 shadow-2xs space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-rose-100 text-rose-800 border border-rose-300">
                                {tm.type === 'quiz' ? 'Interactive Quiz' : 'Graded Test'}
                              </span>
                              <span className="text-xs font-bold text-slate-900">{tm.title}</span>
                              {tm.topicTitle && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
                                  <Layers className="w-3 h-3 text-purple-600" />
                                  <span>Topic: {tm.topicTitle}</span>
                                </span>
                              )}
                              {existingSub && (
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    isGradeApprovedForLearner(existingSub)
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : existingSub.gradeApprovalStatus === 'pending_approval'
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : isGradeRevisionApproved(existingSub)
                                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                                      : 'bg-blue-50 text-blue-800 border-blue-200'
                                  }`}
                                >
                                  {isGradeApprovedForLearner(existingSub)
                                    ? `Completed: ${existingSub.score}/${existingSub.maxScore} (${existingSub.gradeLetter || 'Done'})`
                                    : existingSub.gradeApprovalStatus === 'pending_approval'
                                    ? 'Evaluated • Pending Admin Approval'
                                    : isGradeRevisionApproved(existingSub)
                                    ? 'Revision Requested'
                                    : 'Submitted • Under Review'}
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 self-start sm:self-auto">
                              Total Marks: {tm.totalPoints || 100} pts
                            </span>
                          </div>

                          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                            {tm.content || tm.description}
                          </p>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                            <span className="text-[11px] text-slate-600">
                              {tm.quizData?.questions?.length
                                ? `${tm.quizData.questions.length} question(s)`
                                : 'Written assessment / file upload'}
                            </span>

                            {!isStaffView ? (
                              <button
                                type="button"
                                onClick={() => setActiveAssessmentToHandIn(tm)}
                                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>
                                  {existingSub
                                    ? tm.type === 'quiz'
                                      ? 'Retake Quiz'
                                      : 'View / Resubmit Answers'
                                    : tm.type === 'quiz'
                                    ? 'Take Quiz Now'
                                    : 'Take Test / Hand In Answers'}
                                </span>
                              </button>
                            ) : (
                              <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                                {tm.type === 'quiz' ? 'Quiz Preview · Managed in Materials' : 'Test Prompt · Evaluated in Grading'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {quizQuestions.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white border border-rose-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h5 className="font-bold text-slate-900 text-sm">
                        Quiz and tests
                      </h5>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {quizQuestions.length} multiple-choice examination question(s) for this {wordFor(number)}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('quiz')}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer shrink-0"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>{isStaffView ? 'Preview MCQ Questions' : 'Take Quiz / Test in Room'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
        </div>
      )}

      {/* SUB-TAB 1: INSTRUCTIONAL TEXT & KEY TAKEAWAYS */}
      {activeSubTab === 'text' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-3">
            <h4 className="font-bold text-black text-[16px] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
              <span>Text</span>
            </h4>
            <div id={`note-${textPartId(lesson)}`} className="scroll-mt-3">
              {reader(textPartId(lesson)) || <p className="text-[14px] text-[#5E6168]">The text is coming soon.</p>}
            </div>
          </div>

          {lesson.keyTakeaways && lesson.keyTakeaways.length > 0 && (
            <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2.5">
              <span className="font-bold text-blue-900 text-[11px] capitalize block">
                Key Pedagogical Takeaways
              </span>
              <ul className="space-y-1.5 pl-1">
                {lesson.keyTakeaways.map((takeaway, tIdx) => (
                  <li key={tIdx} className="flex items-start gap-2 text-xs text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{takeaway}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(() => {
            const unitSpec = extractNormalizedQualitySpec(lesson);
            const hasUnitQualityDetails =
              unitSpec.learningOutcomes.length > 0 ||
              unitSpec.competences.length > 0 ||
              unitSpec.learningTools.length > 0;
            if (!hasUnitQualityDetails) return null;
            return (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {unitSpec.learningOutcomes.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-900 capitalize block">
                      Learning Outcomes
                    </span>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {unitSpec.learningOutcomes.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {unitSpec.competences.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-900 capitalize block">
                      Core Competences
                    </span>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {unitSpec.competences.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {unitSpec.learningTools.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-900 capitalize block">
                      Learning Tools
                    </span>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {unitSpec.learningTools.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* SUB-TAB 2: TOPICS (SUB-UNITS) */}
      {activeSubTab === 'topics' && (
        <div className="space-y-3">
          {!isStaffView && notes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[14px]">
              <span className="font-semibold text-black">
                {notesRead} of {notes.length} notes read
              </span>
              {notesRead < notes.length && (
                <button
                  type="button"
                  onClick={() => openNote((notes.find((n) => !isNoteRead(n.id)) || notes[0]).id)}
                  className="min-h-[40px] cursor-pointer font-semibold text-[#245BFF] hover:underline"
                >
                  {notesRead ? 'Continue reading' : 'Start reading'}
                </button>
              )}
            </div>
          )}
          {topics.length === 0 ? (
            <div className="py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No topics currently assigned to this {wordFor(number)}.
            </div>
          ) : (
            topics.map((topic, idx) => {
              const isExpanded = expandedTopicId === topic.id;
              const topicNotes = notes.filter((n) => n.topicId === topic.id);
              const topicState = !topicNotes.length ? 'soon' : topicNotes.every((n) => isNoteRead(n.id)) ? 'read' : 'todo';
              const matchesTopic = (m: LearningMaterial) =>
                Boolean(
                  (m.topicId && m.topicId === topic.id) ||
                    (m.topicTitle && m.topicTitle.trim().toLowerCase() === topic.title.trim().toLowerCase())
                );
              const topicVideos = videoMaterials.filter(matchesTopic);
              const topicStudyDocs = documentMaterials.filter(matchesTopic);
              const topicAssessments = unitMaterials.filter((m) => {
                const isAssessment = m.isGradable || m.type === 'assignment' || m.type === 'test' || m.type === 'project' || m.type === 'quiz';
                if (!isAssessment) return false;
                return matchesTopic(m);
              });

              return (
                <div
                  key={topic.id || idx}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedTopicId(isExpanded ? null : topic.id)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="min-w-6 h-6 px-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center border border-blue-200 shrink-0">
                        {partNumber(number, idx)}
                      </span>
                      <div className="min-w-0">
                        <h5 className="font-bold text-black text-[15px] leading-snug min-w-0 wrap-break-word">{topic.title}</h5>
                        {topic.duration && (
                          <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>Estimated: {topic.duration}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      {(!isStaffView || topicState === 'soon') && <ReadMark state={topicState} />}
                      {topicVideos.length > 0 && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200 flex items-center gap-1">
                          <Video className="w-3 h-3 text-purple-600" />
                          <span>{topicVideos.length} Video{topicVideos.length > 1 ? 's' : ''}</span>
                        </span>
                      )}
                      {topicAssessments.length > 0 && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                          <Award className="w-3 h-3 text-amber-600" />
                          <span>{topicAssessments.length} Assessment{topicAssessments.length > 1 ? 's' : ''}</span>
                        </span>
                      )}
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 text-xs text-slate-600 space-y-3 bg-slate-50/50">
                      {topic.description && (
                        <p className="font-medium text-slate-800">{topic.description}</p>
                      )}
                      {topic.content?.trim() ? (
                        <div id={`note-${topicPartId(lesson, topic.id)}`} className="scroll-mt-3 rounded-[14px] border border-[#E2E2DC] bg-white p-3.5">
                          {reader(topicPartId(lesson, topic.id))}
                        </div>
                      ) : resolveTopicSubtopics(topic).length === 0 ? (
                        <p className="text-[14px] text-[#5E6168]">The notes of this topic are coming soon.</p>
                      ) : null}
                      {topic.keyPoints && topic.keyPoints.length > 0 && (
                        <div className="pt-1">
                          <span className="font-semibold text-blue-700 text-[11px] block mb-1">
                            Topic Key Points:
                          </span>
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600">
                            {topic.keyPoints.map((kp, kIdx) => (
                              <li key={kIdx}>{kp}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {(() => {
                        const topicSpec = extractNormalizedQualitySpec(topic);
                        const topicSubs = resolveTopicSubtopics(topic);
                        return (
                          <div className="space-y-2.5">
                            {(topicSpec.learningOutcomes.length > 0 ||
                              topicSpec.competences.length > 0 ||
                              topicSpec.learningTools.length > 0) && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {topicSpec.learningOutcomes.length > 0 && (
                                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]">
                                    <span className="font-bold text-slate-900 block mb-1">Outcomes</span>
                                    <ul className="space-y-0.5 text-slate-600">
                                      {topicSpec.learningOutcomes.map((o, i) => (
                                        <li key={i}>• {o}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {topicSpec.competences.length > 0 && (
                                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]">
                                    <span className="font-bold text-slate-900 block mb-1">Competences</span>
                                    <ul className="space-y-0.5 text-slate-600">
                                      {topicSpec.competences.map((c, i) => (
                                        <li key={i}>• {c}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {topicSpec.learningTools.length > 0 && (
                                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]">
                                    <span className="font-bold text-slate-900 block mb-1">Learning Tools</span>
                                    <ul className="space-y-0.5 text-slate-600">
                                      {topicSpec.learningTools.map((tl, i) => (
                                        <li key={i}>• {tl}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}

                            {topicSubs.map((sub, sIdx) => {
                              const partId = topicPartId(lesson, sub.id);
                              return (
                                <SubTopicNote
                                  key={sub.id}
                                  id={partId}
                                  number={partNumber(partNumber(number, idx), sIdx)}
                                  title={sub.title}
                                  about={sub.description}
                                  duration={sub.duration}
                                  isOpen={openNoteId === partId}
                                  onToggle={() => setOpenNoteId(openNoteId === partId ? null : partId)}
                                  isRead={isNoteRead(partId)}
                                  isStaff={isStaffView}
                                  hasText={Boolean(sub.content?.trim())}
                                >
                                  {reader(partId)}
                                </SubTopicNote>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {/* Direct Praise & Question Action Bar for this Specific Topic (Learners Only) */}
                      {!isStaffView && (
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-600 font-medium">
                            Instructed by <strong className="text-slate-900">{unitInstructor.instructorName}</strong> — Appreciate or ask about <strong>{topic.title}</strong>:
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                openUnitFeedback({
                                  initialMode: 'praise',
                                  topic,
                                  materialId: topic.id,
                                  materialTitle: topic.title,
                                  materialType: 'topic',
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ThumbsUp className="w-3 h-3" />
                              <span>Thumbs Up Topic</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openUnitFeedback({
                                  initialMode: 'question',
                                  topic,
                                  materialId: topic.id,
                                  materialTitle: topic.title,
                                  materialType: 'topic',
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>Ask on Topic</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Topic-Bound Videos & Recorded Live Lectures */}
                      {(topicVideos.length > 0 || topicStudyDocs.length > 0) && (
                        <div className="pt-2 border-t border-slate-200/80 space-y-2">
                          <span className="text-[11px] font-bold text-slate-800 capitalize flex items-center gap-1.5">
                            <Video className="w-3.5 h-3.5 text-purple-600" />
                            <span>Topic Videos, Recorded Lectures &amp; Materials ({topicVideos.length + topicStudyDocs.length})</span>
                          </span>
                          <div className="space-y-2">
                            {topicVideos.map((vm) => {
                              const vidUrl = vm.mediaUrl || vm.content || '';
                              const vidObj: UnitVideo = {
                                id: vm.id,
                                title: vm.title,
                                url: vidUrl,
                                description: vm.description || 'Topic Video Lecture',
                                duration: vm.duration || '',
                                provider: 'youtube',
                              };
                              const isWatched = Boolean(
                                (vm.id && watchedVideoIds?.has(vm.id)) ||
                                (vidUrl && watchedVideoIds?.has(vidUrl))
                              );
                              return (
                                <div
                                  key={vm.id}
                                  className="p-3.5 rounded-xl bg-white border border-purple-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-purple-100 text-purple-800 border border-purple-300">
                                        {vm.liveSessionId ? 'Recorded Live Lecture' : 'Topic Video'}
                                      </span>
                                      {vm.duration && (
                                        <span className="text-[10px] font-semibold text-slate-500">{vm.duration}</span>
                                      )}
                                      {isWatched && (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                          Watched ✓
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs font-bold text-slate-900">{vm.title}</div>
                                    {vm.description && (
                                      <ReadMore lines={2} className="text-[11px] text-slate-600">{vm.description}</ReadMore>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => openVideoInTrackedRoom(vidObj)}
                                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                                      isWatched
                                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                                        : 'bg-purple-600 hover:bg-purple-700 text-white shadow-2xs'
                                    }`}
                                  >
                                    <Play className="w-3 h-3" />
                                    <span>{isWatched ? 'Rewatch Video' : 'Watch Replay →'}</span>
                                  </button>
                                </div>
                              );
                            })}
                            {topicStudyDocs.map((dm) => {
                              const docLink = dm.mediaUrl || (dm.resourceLinks && dm.resourceLinks[0]?.url) || '';
                              const resolved = resolveTargetInstructor({ material: dm, lesson, course });
                              return (
                                <div
                                  key={dm.id}
                                  className="p-3.5 rounded-xl bg-white border border-blue-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-blue-100 text-blue-800 border border-blue-300">
                                        {dm.type}
                                      </span>
                                      <span className="text-xs font-bold text-slate-900">{dm.title}</span>
                                    </div>
                                    {dm.description && (
                                      <ReadMore lines={2} className="text-[11px] text-slate-600">{dm.description}</ReadMore>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveMediaToView({
                                        materialId: dm.id,
                                        title: dm.title,
                                        url: docLink,
                                        type: dm.format || 'document',
                                        description: dm.description,
                                        content: dm.content,
                                        pageCount: dm.pageCount,
                                        courseTitle: resolvedCourseTitle,
                                        courseId: lesson.courseId,
                                        serviceId: dm.serviceId || resolvedServiceId,
                                        lessonId: lesson.id,
                                        lessonTitle: lesson.title,
                                        topicId: dm.topicId,
                                        topicTitle: dm.topicTitle,
                                        instructorId: resolved.instructorId,
                                        instructorName: resolved.instructorName,
                                        instructorEmail: resolved.instructorEmail,
                                        instructorRole: resolved.instructorRole,
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                                  >
                                    <BookOpen className="w-3 h-3" />
                                    <span>{readMaterialIds?.has(dm.id) ? 'Review Document' : 'Study Document →'}</span>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Topic-Bound Assessments Section */}
                      {topicAssessments.length > 0 && <div className="pt-2 border-t border-slate-200/80 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-800 capitalize flex items-center gap-1.5">
                            <Award className="w-3.5 h-3.5 text-amber-600" />
                            <span>Topic Assessments & Practical Drills ({topicAssessments.length})</span>
                          </span>
                          {topicAssessments.length > 0 && (
                            <span className="text-[10px] text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded font-semibold border border-amber-200">
                              Inside this Topic
                            </span>
                          )}
                        </div>

                        {(
                          <div className="space-y-2">
                            {topicAssessments.map((asm) => {
                              const existingSub = submissions.find(
                                (s) => s.materialId === asm.id && (!currentUser || s.userId === currentUser.uid)
                              );

                              return (
                                <div
                                  key={asm.id}
                                  className="p-3.5 rounded-xl bg-white border border-amber-200 shadow-2xs space-y-2"
                                >
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-amber-100 text-amber-800 border border-amber-300">
                                        {asm.type}
                                      </span>
                                      <span className="text-xs font-bold text-slate-900">{asm.title}</span>
                                      {existingSub && (
                                        <span
                                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                            isGradeApprovedForLearner(existingSub)
                                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                              : existingSub.gradeApprovalStatus === 'pending_approval'
                                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                                              : isGradeRevisionApproved(existingSub)
                                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                                              : 'bg-blue-50 text-blue-800 border-blue-200'
                                          }`}
                                        >
                                          {isGradeApprovedForLearner(existingSub)
                                            ? `Graded: ${existingSub.score}/${existingSub.maxScore}`
                                            : existingSub.gradeApprovalStatus === 'pending_approval'
                                            ? 'Pending Admin Approval'
                                            : isGradeRevisionApproved(existingSub)
                                            ? 'Revision'
                                            : 'Handed In'}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 self-start sm:self-auto">
                                      <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                                        {asm.totalPoints || 100} pts
                                      </span>
                                      {asm.mediaUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setActiveMediaToView({
                                              materialId: asm.id,
                                              title: asm.title,
                                              url: asm.mediaUrl || '',
                                              type: asm.type,
                                              description: asm.description,
                                              content: asm.content,
                                              pageCount: asm.pageCount,
                                              courseTitle: lesson.title,
                                              courseId: lesson.courseId,
                                              lessonId: lesson.id,
                                              lessonTitle: lesson.title,
                                            })
                                          }
                                          className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                                        >
                                          <BookOpen className="w-3 h-3 text-slate-500" />
                                          <span>Overview</span>
                                        </button>
                                      )}
                                      {(asm.isGradable !== false && ['assignment', 'quiz', 'test', 'project', 'question'].includes(asm.type)) ? (
                                        isStaffView ? (
                                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                                            Graded Assessment ({asm.totalPoints || 100} pts)
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setActiveAssessmentToHandIn(asm)}
                                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                          >
                                            <Send className="w-3 h-3" />
                                            <span>
                                              {existingSub
                                                ? asm.type === 'quiz'
                                                  ? 'Retake Quiz'
                                                  : 'View / Resubmit'
                                                : asm.type === 'quiz'
                                                ? 'Take Quiz'
                                                : 'Hand In Work'}
                                            </span>
                                          </button>
                                        )
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setActiveMediaToView({
                                              materialId: asm.id,
                                              title: asm.title,
                                              url: asm.mediaUrl || '',
                                              type: asm.type,
                                              description: asm.description,
                                              content: asm.content,
                                              pageCount: asm.pageCount,
                                              courseTitle: lesson.title,
                                              courseId: lesson.courseId,
                                              lessonId: lesson.id,
                                              lessonTitle: lesson.title,
                                            })
                                          }
                                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                        >
                                          <BookOpen className="w-3 h-3" />
                                          <span>
                                            {isStaffView
                                              ? 'Preview Material →'
                                              : readMaterialIds?.has(asm.id)
                                              ? 'Reviewed ✓'
                                              : 'Study Material →'}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="text-[11px] text-slate-600 leading-relaxed whitespace-pre-line">
                                    {asm.content || asm.description}
                                  </p>
                                  {asm.dueDate && (
                                    <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                      <Clock className="w-3 h-3 text-slate-400" />
                                      <span>Due Date: {safeFormatDate(asm.dueDate)}</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>}
                    </div>
                  )}
                </div>
              );
            })
          )}
          {taskCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#C9D6FF] bg-[#F5F8FF] p-4">
              <p className="min-w-0 text-[14px] text-black">
                <span className="font-semibold">After the notes:</span> {taskCount} {taskCount === 1 ? 'task' : 'tasks'} about the whole {wordFor(number)}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveSubTab('materials');
                  setMaterialGroupFilter('all');
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-[#245BFF] bg-white px-4 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"
              >
                <Award className="h-4 w-4" aria-hidden="true" />
                {taskCount === 1 ? 'Open the task' : 'Open the tasks'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: VIDEOS */}
      {activeSubTab === 'videos' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {videos.length === 0 ? (
            <div className="col-span-full py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No video lectures attached to this {wordFor(number)}.
            </div>
          ) : (
            videos.map((vid, idx) => {
              const videoKey = vid.id || `vid_${idx}`;
              const vidTargetId = vid.id || vid.url;
              const isPlayingInline = inlinePlayingVideoId === videoKey;
              const parsed = parseEmbeddableMedia(vid.url, 'video');
              const isWatched = Boolean(
                (vid.id && watchedVideoIds?.has(vid.id)) ||
                (vid.url && watchedVideoIds?.has(vid.url))
              );
              const savedVidProg = learningSessionTracker.getMaterialProgress(
                currentUser?.uid || 'learner',
                lesson.courseId,
                vidTargetId
              );
              const liveVidTimer = inlineMediaTimers[vidTargetId];
              const vidTotalSecs = liveVidTimer?.duration
                ? Math.round(liveVidTimer.duration)
                : savedVidProg.videoDuration > 0
                ? Math.round(savedVidProg.videoDuration)
                : 0;
              const vidElapsedSecs = vidTotalSecs > 0
                ? isWatched
                  ? vidTotalSecs
                  : Math.min(vidTotalSecs, Math.floor(liveVidTimer?.currentTime ?? savedVidProg.videoTimestamp ?? 0))
                : Math.floor(liveVidTimer?.currentTime ?? savedVidProg.videoTimestamp ?? 0);
              const vidCountdownSecs = vidTotalSecs > 0
                ? isWatched
                  ? 0
                  : Math.max(0, vidTotalSecs - vidElapsedSecs)
                : 0;

              return (
                <div
                  key={videoKey}
                  className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap text-[10px]">
                      <span className="px-2 py-0.5 rounded font-semibold capitalize bg-red-50 text-red-700 border border-red-200 flex items-center gap-1">
                        <Video className="w-3 h-3" />
                        <span>{vid.provider || 'Video Lecture'}{vidTotalSecs > 0 ? ` • ${learningSessionTracker.formatTime(vidTotalSecs)}` : ''}</span>
                      </span>
                      {isWatched ? (
                        <span className="px-2 py-0.5 rounded font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Watched to End ✓
                        </span>
                      ) : vidTotalSecs > 0 ? (
                        <span className="px-2 py-0.5 rounded font-mono font-bold text-purple-800 bg-purple-50 border border-purple-200 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-purple-600" />
                          <span>
                            {learningSessionTracker.formatTime(vidElapsedSecs)} / {learningSessionTracker.formatTime(vidTotalSecs)} • {learningSessionTracker.formatTime(vidCountdownSecs)} left
                          </span>
                        </span>
                      ) : vid.duration ? (
                        <span className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{vid.duration} • Watch to End</span>
                        </span>
                      ) : null}
                    </div>
                    {(() => {
                      const matchingMat = videoMaterials.find(
                        (vm) => vm.id === vid.id || vm.mediaUrl === vid.url
                      );
                      return (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {matchingMat?.liveSessionId && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                              Recorded Live Lecture
                            </span>
                          )}
                          {matchingMat?.topicTitle && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Topic: {matchingMat.topicTitle}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    <h5 className="font-bold text-slate-900 text-xs">{vid.title}</h5>
                    {vid.description && (
                      <ReadMore lines={2} className="text-[11px] text-slate-600 leading-relaxed">
                        {vid.description}
                      </ReadMore>
                    )}
                  </div>

                  {/* Inline player area if toggled */}
                  {isPlayingInline && (
                    <div className="w-full aspect-video bg-black rounded-xl overflow-hidden shadow-xs relative border border-slate-300 animate-in fade-in">
                      {parsed.type === 'video_direct' ? (
                        <video
                          src={parsed.embedUrl}
                          controls
                          {...playerGuard(canDownload)}
                          autoPlay
                          className="w-full h-full object-contain"
                          onLoadedMetadata={(e) => {
                            const dur = e.currentTarget.duration;
                            if (dur > 0) {
                              setInlineMediaTimers((prev) => ({
                                ...prev,
                                [vidTargetId]: { currentTime: savedVidProg.videoTimestamp || 0, duration: dur },
                              }));
                            }
                            if (savedVidProg.videoTimestamp > 2 && savedVidProg.videoTimestamp < dur - 2) {
                              e.currentTarget.currentTime = savedVidProg.videoTimestamp;
                            }
                          }}
                          onTimeUpdate={(e) => {
                            const ct = e.currentTarget.currentTime;
                            const dur = e.currentTarget.duration;
                            setInlineMediaTimers((prev) => ({
                              ...prev,
                              [vidTargetId]: { currentTime: ct, duration: dur || prev[vidTargetId]?.duration || 0 },
                            }));
                            learningSessionTracker.saveMaterialProgress(
                              currentUser?.uid || 'learner',
                              lesson.courseId,
                              {
                                materialId: vidTargetId,
                                lessonId: lesson.id,
                                hasOpened: true,
                                videoTimestamp: ct,
                                videoDuration: dur,
                                maxWatchedSeconds: Math.max(savedVidProg.maxWatchedSeconds || 0, ct),
                              }
                            );
                          }}
                          onEnded={(e) => {
                            const ct = e.currentTarget.currentTime;
                            const dur = e.currentTarget.duration;
                            if (dur > 0) {
                              setInlineMediaTimers((prev) => ({
                                ...prev,
                                [vidTargetId]: { currentTime: dur, duration: dur },
                              }));
                            }
                            if (dur > 0 && ct >= dur - 2) {
                              learningSessionTracker.saveMaterialProgress(
                                currentUser?.uid || 'learner',
                                lesson.courseId,
                                {
                                  materialId: vidTargetId,
                                  lessonId: lesson.id,
                                  hasOpened: true,
                                  videoTimestamp: dur,
                                  videoDuration: dur,
                                  videoWatchedToEnd: true,
                                  isCompleted: true,
                                }
                              );
                              onMarkVideoWatched?.(vidTargetId);
                            }
                          }}
                        />
                      ) : (
                        <iframe
                          src={parsed.embedUrl}
                          title={vid.title}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allowFullScreen
                        />
                      )}
                    </div>
                  )}

                  {/* Action buttons: Play in Tracked Video Study Room or Toggle Inline */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openVideoInTrackedRoom(vid)}
                      className={`flex-1 px-3 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer ${
                        isWatched
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                          : 'bg-purple-600 hover:bg-purple-700 text-white'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {isWatched
                          ? 'Rewatch in Room'
                          : savedVidProg.videoTimestamp > 3
                          ? `Resume (${learningSessionTracker.formatTime(savedVidProg.videoTimestamp)})`
                          : 'Watch & Verify in Room →'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setInlinePlayingVideoId(isPlayingInline ? null : videoKey)}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      title={isPlayingInline ? 'Hide Inline Player' : 'Preview Inline'}
                    >
                      <span>{isPlayingInline ? 'Hide' : 'Preview'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB: AUDIO LECTURES & COACH PODCASTS */}
      {activeSubTab === 'audios' && (
        <div className="space-y-3">
          {audioMaterials.length === 0 ? (
            <div className="py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No audio lectures attached to this {wordFor(number)}.
            </div>
          ) : (
            audioMaterials.map((mat) => {
              const audioUrl = mat.mediaUrl || mat.content;
              const isListened = Boolean(readMaterialIds?.has(mat.id));
              const savedAudProg = learningSessionTracker.getMaterialProgress(
                currentUser?.uid || 'learner',
                lesson.courseId,
                mat.id
              );
              const liveAudTimer = inlineMediaTimers[mat.id];
              const audTotalSecs = liveAudTimer?.duration
                ? Math.round(liveAudTimer.duration)
                : savedAudProg.audioDuration > 0
                ? Math.round(savedAudProg.audioDuration)
                : 0;
              const audElapsedSecs = audTotalSecs > 0
                ? isListened
                  ? audTotalSecs
                  : Math.min(audTotalSecs, Math.floor(liveAudTimer?.currentTime ?? savedAudProg.audioTimestamp ?? 0))
                : Math.floor(liveAudTimer?.currentTime ?? savedAudProg.audioTimestamp ?? 0);
              const audCountdownSecs = audTotalSecs > 0
                ? isListened
                  ? 0
                  : Math.max(0, audTotalSecs - audElapsedSecs)
                : 0;

              return (
                <div
                  key={mat.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200 shadow-2xs mt-0.5">
                        <Volume2 className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-indigo-100 text-indigo-800 border border-indigo-200">
                            Audio Lecture{audTotalSecs > 0 ? ` • ${learningSessionTracker.formatTime(audTotalSecs)}` : ''}
                          </span>
                          {isListened ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Listened to End ✓
                            </span>
                          ) : audTotalSecs > 0 ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                              Timer {learningSessionTracker.formatTime(audElapsedSecs)} / {learningSessionTracker.formatTime(audTotalSecs)} • Countdown {learningSessionTracker.formatTime(audCountdownSecs)}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              Listen to End Required
                            </span>
                          )}
                        </div>
                        <h5 className="font-bold text-slate-900 text-sm">{mat.title}</h5>
                        <p className="text-[11px] text-slate-500">
                          Study room • {mat.lessonTitle || lesson.title}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const resolved = resolveTargetInstructor({ material: mat, lesson, course });
                        setActiveMediaToView({
                          materialId: mat.id,
                          title: mat.title,
                          url: audioUrl || '',
                          type: 'audio',
                          description: mat.description,
                          duration: mat.duration,
                          courseTitle: resolvedCourseTitle,
                          courseId: lesson.courseId,
                          serviceId: mat.serviceId || resolvedServiceId,
                          lessonId: lesson.id,
                          lessonTitle: lesson.title,
                          topicId: mat.topicId,
                          topicTitle: mat.topicTitle,
                          instructorId: resolved.instructorId,
                          instructorName: resolved.instructorName,
                          instructorEmail: resolved.instructorEmail,
                          instructorRole: resolved.instructorRole,
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {isListened ? 'Replay Audio' : 'Open Tracked Player →'}
                    </button>
                  </div>

                  {mat.description && (
                    <p className="text-xs text-slate-600 leading-relaxed bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                      {mat.description}
                    </p>
                  )}

                  {/* Embedded In-Room Audio Player */}
                  <div className="p-4 bg-linear-to-r from-indigo-50/60 to-blue-50/40 rounded-xl border border-indigo-200/80 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-700">
                      <span className="font-bold flex items-center gap-1.5 text-indigo-900">
                        <Volume2 className="w-4 h-4 text-indigo-600" />
                        <span>Play Audio Directly in Study Room</span>
                      </span>
                      <span className="text-[10px] font-mono text-indigo-700 font-semibold bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                        {audTotalSecs > 0
                          ? `Countdown: ${learningSessionTracker.formatTime(audCountdownSecs)} left`
                          : 'Tracked Audio Player'}
                      </span>
                    </div>

                    <audio
                      controls
                      {...playerGuard(canDownload)}
                      src={audioUrl}
                      className="w-full mt-2"
                      preload="metadata"
                      onLoadedMetadata={(e) => {
                        const dur = e.currentTarget.duration;
                        if (dur > 0) {
                          setInlineMediaTimers((prev) => ({
                            ...prev,
                            [mat.id]: { currentTime: savedAudProg.audioTimestamp || 0, duration: dur },
                          }));
                          learningSessionTracker.saveMaterialProgress(
                            currentUser?.uid || 'learner',
                            lesson.courseId,
                            {
                              materialId: mat.id,
                              lessonId: lesson.id,
                              hasOpened: true,
                              audioDuration: dur,
                            }
                          );
                        }
                        if (savedAudProg.audioTimestamp > 2 && savedAudProg.audioTimestamp < dur - 2) {
                          e.currentTarget.currentTime = savedAudProg.audioTimestamp;
                        }
                      }}
                      onTimeUpdate={(e) => {
                        const ct = e.currentTarget.currentTime;
                        const dur = e.currentTarget.duration;
                        setInlineMediaTimers((prev) => ({
                          ...prev,
                          [mat.id]: { currentTime: ct, duration: dur || prev[mat.id]?.duration || 0 },
                        }));
                        learningSessionTracker.saveMaterialProgress(
                          currentUser?.uid || 'learner',
                          lesson.courseId,
                          {
                            materialId: mat.id,
                            lessonId: lesson.id,
                            hasOpened: true,
                            audioTimestamp: ct,
                            audioDuration: dur,
                          }
                        );
                      }}
                      onEnded={(e) => {
                        const dur = e.currentTarget.duration;
                        if (dur > 0) {
                          setInlineMediaTimers((prev) => ({
                            ...prev,
                            [mat.id]: { currentTime: dur, duration: dur },
                          }));
                          learningSessionTracker.saveMaterialProgress(
                            currentUser?.uid || 'learner',
                            lesson.courseId,
                            {
                              materialId: mat.id,
                              lessonId: lesson.id,
                              hasOpened: true,
                              audioTimestamp: dur,
                              audioDuration: dur,
                              audioListenedToEnd: true,
                              isCompleted: true,
                            }
                          );
                          onMarkRead?.(mat.id);
                        }
                      }}
                    />

                    <p className="text-[10px] text-slate-500">
                      Timer & countdown synchronize directly with the exact audio length and finish at 00:00 together with timestamp auto-resume.
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 4: RESOURCES & DOWNLOADS */}
      {activeSubTab === 'resources' && notes.length > 0 && (
        <NotesPdfList notes={notes} place={place} isRead={isNoteRead} isStaff={isStaffView} onOpen={(parts, isWholeTopic) => setOpenPdf({ parts, isWholeTopic })} />
      )}
      {openPdf && (
        <NotesPdfModal {...openPdf} place={place} isRead={isNoteRead} onRead={isStaffView ? undefined : onMarkRead} onClose={() => setOpenPdf(null)} />
      )}
      {activeSubTab === 'resources' && resources.length > 0 && notes.length > 0 && <h4 className="text-[16px] font-bold text-black">Other documents</h4>}
      {activeSubTab === 'resources' && (resources.length > 0 || notes.length === 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {resources.length === 0 ? (
            <div className="col-span-full py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No documents here yet.
            </div>
          ) : (
            resources.map((res, idx) => {
              const resPacing = calculateEducationalPacing(undefined, res.pageCount, res.description, res.fileSize);
              const isRead = Boolean(readMaterialIds?.has(res.id));
              return (
                <div
                  key={res.id || idx}
                  className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="px-2 py-0.5 rounded font-semibold capitalize bg-amber-50 text-amber-800 border border-amber-200">
                        {res.type?.toUpperCase() || 'DOCUMENT'} • {resPacing.pageCount}p
                      </span>
                      <span className="text-indigo-700 font-bold">
                        Min {resPacing.minimumRequiredMinutes}m Read
                      </span>
                    </div>
                    <h5 className="font-bold text-slate-900 text-xs">{res.title}</h5>
                    {res.description && (
                      <ReadMore lines={2} className="text-[11px] text-slate-500 leading-relaxed">
                        {res.description}
                      </ReadMore>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveMediaToView({
                          materialId: res.id,
                          title: res.title,
                          url: res.url,
                          type: res.type,
                          description: res.description,
                          pageCount: res.pageCount,
                          fileSize: res.fileSize,
                          courseTitle: resolvedCourseTitle,
                          courseId: lesson.courseId,
                          serviceId: resolvedServiceId,
                          lessonId: lesson.id,
                          lessonTitle: lesson.title,
                          instructorId: unitInstructor.instructorId,
                          instructorName: unitInstructor.instructorName,
                          instructorEmail: unitInstructor.instructorEmail,
                          instructorRole: unitInstructor.instructorRole,
                        })
                      }
                      className={`flex-1 px-3 py-1.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer ${
                        isRead
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{isRead ? 'Read Verified ✓ (Review)' : 'Open & Study in App →'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 5: RECOMMENDED BOOKS */}
      {activeSubTab === 'books' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {books.length === 0 ? (
            <div className="col-span-full py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No books listed for this {wordFor(number)}.
            </div>
          ) : (
            books.map((book, idx) => {
              const bookMatId = book.id || book.isbnOrLink || book.title;
              const isRead = Boolean(readMaterialIds?.has(bookMatId));
              return (
                <div
                  key={book.id || idx}
                  className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="p-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200">
                        <BookMarked className="w-4 h-4" />
                      </span>
                      <div>
                        <h5 className="font-bold text-slate-900 text-xs">{book.title}</h5>
                        <div className="text-[10px] text-slate-500 font-medium">By {book.author}</div>
                      </div>
                    </div>

                    {book.recommendedChapters && (
                      <div className="px-2.5 py-1 rounded-lg bg-slate-50 text-[10px] font-semibold text-slate-700 border border-slate-100">
                        Required Reading: {book.recommendedChapters}
                      </div>
                    )}

                    {book.description && (
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {book.description}
                      </p>
                    )}
                  </div>

                  {book.isbnOrLink && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveMediaToView({
                          materialId: bookMatId,
                          title: `${book.title} - ${book.author}`,
                          url: book.isbnOrLink || '',
                          type: 'book',
                          description: book.description || `Required Reading: ${book.recommendedChapters || 'Core Chapters'}`,
                          courseTitle: lesson.title,
                          courseId: lesson.courseId,
                          lessonId: lesson.id,
                          lessonTitle: lesson.title,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isRead
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-purple-600 hover:bg-purple-700 text-white'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{isRead ? 'Read Verified ✓ (Review)' : 'Open & Read Book in App →'}</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 6: USEFUL LINKS */}
      {activeSubTab === 'links' && (
        <div className="space-y-2.5">
          {links.length === 0 ? (
            <div className="py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No links for this {wordFor(number)}.
            </div>
          ) : (
            links.map((link, idx) => {
              const linkMatId = link.id || link.url;
              const isRead = Boolean(readMaterialIds?.has(linkMatId));
              return (
                <button
                  key={link.id || idx}
                  type="button"
                  onClick={() =>
                    setActiveMediaToView({
                      materialId: linkMatId,
                      title: link.title,
                      url: link.url,
                      type: 'link',
                      description: link.description,
                      courseTitle: lesson.title,
                      courseId: lesson.courseId,
                      lessonId: lesson.id,
                      lessonTitle: lesson.title,
                    })
                  }
                  className="w-full text-left p-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 transition-colors shadow-2xs group cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold capitalize bg-blue-50 text-blue-700 border border-blue-200">
                        In-App Resource
                      </span>
                      <h5 className="font-bold text-slate-900 text-xs group-hover:text-blue-600 transition-colors min-w-0 wrap-break-word">
                        {link.title}
                      </h5>
                    </div>
                    {link.description && (
                      <ReadMore lines={1} insideButton className="text-[11px] text-slate-500">{link.description}</ReadMore>
                    )}
                    <span className="text-[10px] text-blue-600 min-w-0 wrap-anywhere block">{link.url}</span>
                  </div>
                  <div className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 transition-colors flex items-center gap-1 ${
                    isRead
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white'
                  }`}>
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isRead ? 'Studied ✓' : 'Study in App'}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB: PRACTICAL EXERCISES & DELIVERABLES */}
      {activeSubTab === 'exercises' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-700 shrink-0" />
            <div>
              <h5 className="font-bold text-indigo-900 text-xs">Practical exercises and tasks</h5>
              <p className="text-[10px] text-indigo-700">Apply theoretical concepts through practical drills, code tasks, or tactical analysis.</p>
            </div>
          </div>

          {exercises.length === 0 ? (
            <div className="py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No exercises in this {wordFor(number)}.
            </div>
          ) : (
            <div className="space-y-3">
              {exercises.map((ex, idx) => (
                <div
                  key={ex.id || idx}
                  className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-[#245BFF]/10 text-[#245BFF] font-bold text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <h5 className="font-bold text-slate-900 text-xs sm:text-sm">{ex.title}</h5>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500">
                        <span className="font-semibold text-indigo-700 capitalize">{ex.difficulty || 'Beginner'}</span>
                        {ex.expectedDuration && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {ex.expectedDuration}
                            </span>
                          </>
                        )}
                        {ex.deliverableType && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{ex.deliverableType.replace('_', ' ')}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700 text-xs leading-relaxed whitespace-pre-line font-normal">
                    {ex.instructions}
                  </div>

                  {ex.hints && ex.hints.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200/80 text-[11px] text-amber-900 space-y-1">
                      <div className="font-semibold flex items-center gap-1 text-[11px] capitalize text-amber-800">
                        <Sparkles className="w-3 h-3 text-amber-600" />
                        <span>Helpful Guidance & Hints</span>
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-950/80 pl-1">
                        {ex.hints.map((hint, hIdx) => (
                          <li key={hIdx}>{hint}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {doneButton(ex)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: MCQ QUIZ */}
      {activeSubTab === 'quiz' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-emerald-700 shrink-0" />
              <div>
                <h5 className="font-bold text-emerald-900 text-xs">Self-Assessment Knowledge Check</h5>
                <p className="text-[10px] text-emerald-700">Test your mastery of this {wordFor(number)} before proceeding.</p>
              </div>
            </div>
            {Object.keys(showResults).length > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-xs shadow-2xs">
                Score: {score.correct} / {score.total} Correct
              </span>
            )}
          </div>

          {quizQuestions.length === 0 ? (
            <div className="py-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No quiz questions in this {wordFor(number)} yet.
            </div>
          ) : (
            <div className="space-y-4">
              {quizQuestions.map((q, qIdx) => {
                const userSelected = selectedAnswers[q.id];
                const isChecked = showResults[q.id];
                const isCorrect = userSelected === q.correctOptionIndex;

                return (
                  <div
                    key={q.id || qIdx}
                    className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-bold text-slate-900 text-xs sm:text-sm flex items-start gap-2">
                        <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                          {qIdx + 1}
                        </span>
                        <span>{q.question}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold capitalize bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                        {q.points || 5} Pts
                      </span>
                    </div>

                    <div className="space-y-2">
                      {q.options.map((opt, oIdx) => {
                        const isOptionSelected = userSelected === oIdx;
                        let optionStyle = 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700';

                        if (isChecked) {
                          if (oIdx === q.correctOptionIndex) {
                            optionStyle = 'border-emerald-500 bg-emerald-50/70 text-emerald-900 font-semibold ring-1 ring-emerald-500';
                          } else if (isOptionSelected) {
                            optionStyle = 'border-red-400 bg-red-50 text-red-900 font-semibold ring-1 ring-red-400';
                          }
                        } else if (isOptionSelected) {
                          optionStyle = 'border-blue-500 bg-blue-50 text-blue-900 font-semibold ring-1 ring-blue-500';
                        }

                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => handleSelectOption(q.id, oIdx)}
                            className={`w-full p-2.5 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition-all cursor-pointer ${optionStyle}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-5 h-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                                {String.fromCharCode(65 + oIdx)}
                              </span>
                              <span className="min-w-0 wrap-break-word">{opt}</span>
                            </div>

                            {isChecked && oIdx === q.correctOptionIndex && (
                              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            {isChecked && isOptionSelected && oIdx !== q.correctOptionIndex && (
                              <X className="w-4 h-4 text-red-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="text-[11px]">
                        {isChecked ? (
                          isCorrect ? (
                            <span className="text-emerald-700 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Correct! Nicely done.</span>
                            </span>
                          ) : (
                            <span className="text-red-700 font-bold flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                              <span>Incorrect. Review the explanation below.</span>
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400 text-[10px]">Select an option then click Check Answer</span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={userSelected === undefined}
                        onClick={() => handleCheckAnswer(q.id)}
                        className={`px-3 py-1.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer ${
                          userSelected === undefined
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-blue-600 hover:bg-blue-700 text-white shadow-2xs'
                        }`}
                      >
                        {isChecked ? 'Re-Check' : 'Check Answer'}
                      </button>
                    </div>

                    {isChecked && q.explanation && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-1">
                        <span className="font-bold text-slate-900 block text-[11px] capitalize">
                          Pedagogical Rationale & Explanation:
                        </span>
                        <p className="leading-relaxed">{q.explanation}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: IN-UNIT STUDENT Q&A, TOPIC PRAISE & INSTRUCTOR REPLIES */}
      {activeSubTab === 'qa' && (
        <UnitInteractionsPanel
          courseId={lesson.courseId}
          courseTitle={resolvedCourseTitle}
          serviceId={resolvedServiceId}
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          instructor={unitInstructor}
          availableInstructors={unitAvailableInstructors}
          unitTopics={topics}
          interactions={unitInteractions}
          currentUser={currentUser}
          onOpenFeedbackModal={(initialMode, topic) =>
            openUnitFeedback({ initialMode, topic })
          }
        />
      )}

      {/* IN-APP MEDIA READER & VIDEO PLAYER MODAL */}
      <InAppMediaViewerModal
        media={activeMediaToView}
        onClose={() => setActiveMediaToView(null)}
        userId={currentUser?.uid || 'learner'}
        currentUser={currentUser}
        onInteractionCreated={isStaffView ? undefined : handleCreatedInteraction}
        isAlreadyCompleted={(() => {
          if (isStaffView || !activeMediaToView) return false;
          const mId = activeMediaToView.materialId || activeMediaToView.id || activeMediaToView.url;
          if (activeMediaToView.type === 'video') {
            return Boolean(
              (mId && watchedVideoIds?.has(mId)) ||
              (activeMediaToView.url && watchedVideoIds?.has(activeMediaToView.url))
            );
          }
          return Boolean(mId && readMaterialIds?.has(mId));
        })()}
        onMarkCompleted={
          isStaffView
            ? undefined
            : (completedId) => {
                if (activeMediaToView?.type === 'video') {
                  onMarkVideoWatched?.(completedId);
                } else {
                  onMarkRead?.(completedId);
                }
              }
        }
      />

      {/* STUDENT -> INSTRUCTOR QUESTION, ENQUIRY & PRAISE MODAL */}
      {!isStaffView && (
        <StudentInstructorFeedbackModal
          target={feedbackTarget}
          onClose={() => setFeedbackTarget(null)}
          currentUser={currentUser}
          existingInteractions={unitInteractions}
          onInteractionCreated={handleCreatedInteraction}
        />
      )}

      {/* ASSESSMENT HAND-IN / DRILL WORKBENCH MODAL */}
      {!isStaffView && activeAssessmentToHandIn && (
        <AssessmentHandInModal
          material={activeAssessmentToHandIn}
          existingSubmission={submissions.find(
            (s) => s.materialId === activeAssessmentToHandIn.id && (!currentUser || s.userId === currentUser.uid)
          )}
          currentUser={currentUser}
          courseTitle={lesson.title}
          onClose={() => setActiveAssessmentToHandIn(null)}
          onSubmitted={(saved) => {
            setSubmissions((prev) => {
              const idx = prev.findIndex(
                (s) => s.id === saved.id || (s.materialId === saved.materialId && s.userId === saved.userId)
              );
              if (idx >= 0) {
                const updated = [...prev];
                updated[idx] = saved;
                return updated;
              }
              return [saved, ...prev];
            });
            if (onAssessmentSubmitted) {
              onAssessmentSubmitted(saved);
            }
          }}
        />
      )}
    </div>
  );
};
