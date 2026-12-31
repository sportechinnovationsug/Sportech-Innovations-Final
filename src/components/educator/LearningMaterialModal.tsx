import { orderedModules } from '../../utils/academicStructure';
import { MaterialPlacePicker, placeProblem, type MaterialPlace } from './MaterialPlacePicker';
import { courseCategories, courseInCategory, courseInSubcategory, courseSubcategories, placementSummary } from '../../utils/educationLevels';
import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  FileText,
  HelpCircle,
  Layers,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  Clock,
  Calendar,
  Award,
  ExternalLink,
  ShieldCheck,
  GraduationCap,
} from 'lucide-react';
import { ApprovalStatus, Course, LearningMaterial, MaterialType, QuizQuestion, ServiceId, Lesson, UnitTopic, UnitSubtopic } from '../../types';
import { getReadableErrorMessage } from '../../firebase/errors';
import { notifyPopupError, safeFiniteNumber, sanitizeSafeHref } from '../../utils/safeHelpers';
import { educationService } from '../../services/educationService';
import { parseEmbeddableMedia, normalizeSourceUrl } from '../../utils/mediaEmbed';
import { calculateEducationalPacing } from '../../utils/learningSessionTracker';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { EducatorLectureQualityNotice } from '../education/EducatorLectureQualityNotice';
import {
  buildPreLectureQAChecklist,
  resolveCurriculumHierarchyBrief,
  resolveTopicSubtopics,
} from '../../utils/curriculumQuality';

interface LearningMaterialModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: LearningMaterial | null;
  courses: Course[];
  selectedService: ServiceId | 'all';
  defaultCourseId?: string;
  existingMaterials?: LearningMaterial[];
  onSave: (material: LearningMaterial) => Promise<void>;
  currentUserName: string;
  currentUserId: string;
  isAdmin?: boolean;
}

export const isAssessmentType = (t: MaterialType): boolean =>
  t === 'assignment' || t === 'test' || t === 'project' || t === 'quiz';

const NO_PLACE: MaterialPlace = { covers: 'part', moduleId: '', lessonId: '', topicId: '', topicTitle: '', subtopicId: '', subtopicTitle: '' };

export const LearningMaterialModal: React.FC<LearningMaterialModalProps> = ({
  isOpen,
  onClose,
  material,
  courses,
  selectedService,
  defaultCourseId,
  existingMaterials = [],
  onSave,
  currentUserName,
  currentUserId,
  isAdmin = false,
}) => {
  const [courseId, setCourseId] = useState('');
  const [place, setPlace] = useState<MaterialPlace>(NO_PLACE);
  const { lessonId, topicId, topicTitle, subtopicId, subtopicTitle } = place;
  const [qaCheckedItemIds, setQaCheckedItemIds] = useState<string[]>([]);
  const [qaHighlightError, setQaHighlightError] = useState(false);
  const [courseLessons, setCourseLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<MaterialType>('document');
  const [isGradable, setIsGradable] = useState<boolean>(false);
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('');
  const [totalPoints, setTotalPoints] = useState(0);
  const [guide, setGuide] = useState('');
  const [isGuideTyped, setIsGuideTyped] = useState(false);
  const [duration, setDuration] = useState('');
  const [pageCount, setPageCount] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState('');
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [resourceLinkTitle, setResourceLinkTitle] = useState('');
  const [resourceLinkUrl, setResourceLinkUrl] = useState('');
  const [resourceLinks, setResourceLinks] = useState<{ title: string; url: string; fileType: any }[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setErrorState] = useState<string | null>(null);
  const setError = (msg: string | null) => {
    setErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Learning Material Validation Issue',
        where: 'Learning Material Editor',
        message: msg,
        source: 'LearningMaterialModal',
      });
    }
  };

  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [selectedSubcategoryFilter, setSelectedSubcategoryFilter] = useState<string>('all');

  // Filter courses by selected service if specific
  const serviceScopedCourses = selectedService !== 'all'
    ? courses.filter(c => c.serviceId === selectedService)
    : courses;

  const categoryFilterOptions = useMemo(() => {
    return Array.from(new Set(serviceScopedCourses.flatMap(courseCategories)));
  }, [serviceScopedCourses]);

  const subcategoryFilterOptions = useMemo(() => {
    const category = selectedCategoryFilter === 'all' ? undefined : selectedCategoryFilter;
    return Array.from(new Set(serviceScopedCourses.flatMap(c => courseSubcategories(c, category).map(s => s.name))));
  }, [serviceScopedCourses, selectedCategoryFilter]);

  const availableCourses = useMemo(() => {
    return serviceScopedCourses.filter((c) => {
      if (selectedCategoryFilter !== 'all' && !courseInCategory(c, selectedCategoryFilter)) {
        return false;
      }
      if (selectedSubcategoryFilter !== 'all' && !courseInSubcategory(c, selectedSubcategoryFilter, [], selectedCategoryFilter === 'all' ? undefined : selectedCategoryFilter)) {
        return false;
      }
      return true;
    });
  }, [serviceScopedCourses, selectedCategoryFilter, selectedSubcategoryFilter]);

  useEffect(() => {
    if (material) {
      setSelectedCategoryFilter('all');
      setSelectedSubcategoryFilter('all');
      setCourseId(material.courseId);
      setPlace({
        covers: material.moduleId && !material.lessonId ? 'module' : 'part',
        moduleId: material.moduleId || '',
        lessonId: material.lessonId || '',
        topicId: material.topicId || (material.topicTitle ? '__custom__' : ''),
        topicTitle: material.topicTitle || '',
        subtopicId: material.subtopicId || (material.topicId && !isAssessmentType(material.type) ? '__custom__' : ''),
        subtopicTitle: material.subtopicTitle || '',
      });
      setQaCheckedItemIds(material.qaDeliveryAck?.checkedItems || []);
      setQaHighlightError(false);
      setMediaUrl(material.mediaUrl || '');
      setTitle(material.title);
      setType(material.type);
      const gradable = material.isGradable !== undefined ? material.isGradable : isAssessmentType(material.type);
      setIsGradable(gradable);
      setDescription(material.description || '');
      setContent(material.content || '');
      setTotalPoints(gradable ? (material.totalPoints || 100) : 0);
      setDuration(material.duration || '');
      setPageCount(material.pageCount || '');
      setDueDate(material.dueDate || '');
      setPublicationStatus(isAdmin ? (material.publicationStatus || 'published') : 'draft');
      setResourceLinks(material.resourceLinks || []);
      setQuizQuestions(material.quizData?.questions || []);
    } else {
      setSelectedCategoryFilter('all');
      setSelectedSubcategoryFilter('all');
      const preferredCourseId =
        defaultCourseId && serviceScopedCourses.some((c) => c.id === defaultCourseId)
          ? defaultCourseId
          : serviceScopedCourses[0]?.id || '';
      setCourseId(preferredCourseId);
      setPlace(NO_PLACE);
      setQaCheckedItemIds([]);
      setQaHighlightError(false);
      setMediaUrl('');
      setTitle('');
      setType('document');
      setIsGradable(false);
      setDescription('');
      setContent('');
      setTotalPoints(0);
      setDuration('');
      setPageCount('');
      setDueDate('');
      setPublicationStatus(isAdmin ? 'published' : 'draft');
      setResourceLinks([]);
      setQuizQuestions([
        {
          id: 'q_1',
          question: 'Sample Question: State the primary principle of this module.',
          options: ['Option A (Correct answer)', 'Option B', 'Option C', 'Option D'],
          correctOptionIndex: 0,
          points: 10,
          explanation: 'Core concept explanation for learner review.',
        },
      ]);
    }
    setError(null);
  }, [material, isOpen, serviceScopedCourses.length, defaultCourseId]);

  // Load Course Units whenever courseId changes
  useEffect(() => {
    if (!courseId) {
      setCourseLessons([]);
      return;
    }
    setLoadingLessons(true);
    educationService.getCourseLessons(courseId)
      .then((lessons) => {
        setCourseLessons(lessons || []);
      })
      .catch((err) => {
        console.warn('Failed to load lessons for course', courseId, err);
        setCourseLessons([]);
      })
      .finally(() => setLoadingLessons(false));
  }, [courseId]);

  // Find selected lesson matching by id or title
  const selectedLesson = useMemo(() => {
    return courseLessons.find((l) => l.id === lessonId || l.title === lessonId);
  }, [courseLessons, lessonId]);

  // Robust topic resolution:
  // 1. Explicit topics on the lesson (handles objects or string arrays)
  // 2. Topics used in other materials for this unit
  const resolvedUnitTopics = useMemo<UnitTopic[]>(() => {
    if (!selectedLesson) return [];

    const topicMap = new Map<string, UnitTopic>();

    // 1. Explicit topics on the lesson
    if (selectedLesson.topics && Array.isArray(selectedLesson.topics)) {
      selectedLesson.topics.forEach((t: any, idx: number) => {
        if (!t) return;
        const title = typeof t === 'string' ? t.trim() : (t.title || t.name || t.topicTitle || t.topic || '').trim();
        if (!title) return;
        const id = (typeof t === 'object' && t.id) ? t.id : `topic_${idx + 1}_${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
        topicMap.set(id, {
          id,
          title,
          description: typeof t === 'object' ? t.description : undefined,
          duration: typeof t === 'object' ? t.duration : '20 mins',
          content: typeof t === 'object' ? t.content : undefined,
          keyPoints: typeof t === 'object' ? t.keyPoints : undefined,
          subtopics: typeof t === 'object' && Array.isArray(t.subtopics) ? t.subtopics : undefined,
          resources: typeof t === 'object' && Array.isArray(t.resources) ? t.resources : undefined,
          learningOutcomes: typeof t === 'object' && Array.isArray(t.learningOutcomes) ? t.learningOutcomes : undefined,
          competences: typeof t === 'object' && Array.isArray(t.competences) ? t.competences : undefined,
          learningTools: typeof t === 'object' && Array.isArray(t.learningTools) ? t.learningTools : undefined,
          pedagogicalMethods:
            typeof t === 'object' && Array.isArray(t.pedagogicalMethods) ? t.pedagogicalMethods : undefined,
          assessmentCriteria:
            typeof t === 'object' && Array.isArray(t.assessmentCriteria) ? t.assessmentCriteria : undefined,
          prerequisites: typeof t === 'object' && Array.isArray(t.prerequisites) ? t.prerequisites : undefined,
          qualityWatchpoints:
            typeof t === 'object' && Array.isArray(t.qualityWatchpoints) ? t.qualityWatchpoints : undefined,
        });
      });
    }

    // 2. Topics from existing materials for this unit
    if (existingMaterials && existingMaterials.length > 0) {
      existingMaterials.forEach((m) => {
        if ((m.lessonId === selectedLesson.id || m.lessonTitle === selectedLesson.title) && m.topicTitle?.trim()) {
          const title = m.topicTitle.trim();
          const id = m.topicId || `top_${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
          if (!topicMap.has(id) && !Array.from(topicMap.values()).some(existing => existing.title.toLowerCase() === title.toLowerCase())) {
            topicMap.set(id, {
              id,
              title,
              description: `Module topic linked to assessment: ${m.title}`,
              duration: '20 mins',
            });
          }
        }
      });
    }

    return Array.from(topicMap.values());
  }, [selectedLesson, existingMaterials]);

  const selectedCourseObj = useMemo(
    () => courses.find((c) => c.id === courseId) || null,
    [courses, courseId]
  );

  const selectedTopicObj = useMemo(() => {
    if (!topicId || topicId === '__custom__') {
      return topicTitle.trim()
        ? ({ id: '__custom__', title: topicTitle.trim() } as UnitTopic)
        : null;
    }
    return resolvedUnitTopics.find((t) => t.id === topicId) || null;
  }, [resolvedUnitTopics, topicId, topicTitle]);

  const availableSubtopics = useMemo<UnitSubtopic[]>(
    () => resolveTopicSubtopics(selectedTopicObj),
    [selectedTopicObj]
  );

  const selectedSubtopicObj = useMemo<UnitSubtopic | null>(() => {
    if (subtopicId && subtopicId !== '__custom__') {
      return availableSubtopics.find((s) => s.id === subtopicId) || null;
    }
    return null;
  }, [availableSubtopics, subtopicId]);

  const curriculumBrief = useMemo(
    () =>
      resolveCurriculumHierarchyBrief({
        course: selectedCourseObj,
        lesson: selectedLesson,
        topic: selectedTopicObj,
        subtopic: selectedSubtopicObj,
      }),
    [selectedCourseObj, selectedLesson, selectedTopicObj, selectedSubtopicObj]
  );

  // The marking guide has its own place in the database, which learners cannot read.
  const materialId = material?.id;
  useEffect(() => {
    if (!isOpen) return;
    let isOn = true;
    setGuide('');
    setIsGuideTyped(false);
    if (materialId) educationService.getMarkingGuides([materialId]).then((g) => isOn && setGuide(g[materialId] || '')).catch(() => {});
    return () => {
      isOn = false;
    };
  }, [isOpen, materialId]);

  if (!isOpen) return null;

  const handleTypeChange = (newType: MaterialType) => {
    setType(newType);
    const gradable = isAssessmentType(newType);
    setIsGradable(gradable);
    if (gradable && totalPoints === 0) {
      setTotalPoints(100);
    } else if (!gradable) {
      setTotalPoints(0);
    }
  };

  const handleAddQuizQuestion = () => {
    const newQ: QuizQuestion = {
      id: 'q_' + (quizQuestions.length + 1) + '_' + Date.now().toString(36),
      question: '',
      options: ['', '', '', ''],
      correctOptionIndex: 0,
      points: 10,
      explanation: '',
    };
    setQuizQuestions([...quizQuestions, newQ]);
  };

  const handleRemoveQuizQuestion = (index: number) => {
    setQuizQuestions(quizQuestions.filter((_, i) => i !== index));
  };

  const handleQuizQuestionChange = (index: number, field: keyof QuizQuestion, value: any) => {
    const updated = [...quizQuestions];
    updated[index] = { ...updated[index], [field]: value };
    setQuizQuestions(updated);
  };

  const handleQuizOptionChange = (qIndex: number, optIndex: number, val: string) => {
    const updated = [...quizQuestions];
    const newOptions = [...updated[qIndex].options];
    newOptions[optIndex] = val;
    updated[qIndex].options = newOptions;
    setQuizQuestions(updated);
  };

  const handleAddResourceLink = () => {
    if (!resourceLinkUrl.trim()) return;
    const cleanUrl = normalizeSourceUrl(resourceLinkUrl.trim());
    const fallbackTitle = resourceLinkTitle.trim() ||
      (cleanUrl.includes('drive.google.com') ? 'Google Drive Attached Resource' :
       cleanUrl.includes('docs.google.com') ? 'Google Doc Reference' : 'Attached Study Link');
    
    setResourceLinks([
      ...resourceLinks,
      {
        title: fallbackTitle,
        url: cleanUrl,
        fileType: cleanUrl.includes('.pdf') ? 'pdf' : type === 'video' ? 'video' : type === 'audio' ? 'audio' : 'document',
      },
    ]);
    setResourceLinkTitle('');
    setResourceLinkUrl('');
  };

  const handleRemoveResourceLink = (index: number) => {
    setResourceLinks(resourceLinks.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Material title is required.');
      return;
    }
    if (!courseId) {
      setError('Please select an assigned course.');
      return;
    }
    if (type === 'project' && place.covers === 'module') {
      setError('The project of a whole module is entered with the button “Module projects”, because every module has five.');
      return;
    }
    if (type !== 'quiz' && !content.trim() && !mediaUrl.trim()) {
      setError(
        type === 'question'
          ? 'Please enter the question or discussion prompt for learners.'
          : 'Please enter learning instructions or paste a primary source link.'
      );
      return;
    }
    if (type === 'quiz') {
      if (quizQuestions.length === 0) {
        setError('Please add at least one quiz question before saving this interactive quiz.');
        return;
      }
      const emptyQuestionIdx = quizQuestions.findIndex((q) => !q.question.trim());
      if (emptyQuestionIdx !== -1) {
        setError(`Please enter the question text for Question #${emptyQuestionIdx + 1}.`);
        return;
      }
      const emptyOptionIdx = quizQuestions.findIndex((q) => q.options.some((opt) => !opt.trim()));
      if (emptyOptionIdx !== -1) {
        setError(`Please fill in all answer options for Question #${emptyOptionIdx + 1}.`);
        return;
      }
    }

    const matchedCourse = courses.find(c => c.id === courseId);
    const matchedLesson = courseLessons.find(l => l.id === lessonId);
    const isAssessment = isGradable || isAssessmentType(type);

    const problem = placeProblem(place, isAssessment, resolvedUnitTopics.length, availableSubtopics.length);
    if (problem) {
      setError(problem);
      return;
    }
    const wholeModule = isAssessment && place.covers === 'module' ? orderedModules(matchedCourse).find((m) => m.id === place.moduleId) : undefined;
    const isNewTopic = topicId === '__custom__';
    const finalTopicId = isNewTopic ? 'top_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6) : topicId;
    const finalTopicTitle = topicTitle.trim();
    const finalSubtopicId = subtopicId === '__custom__' ? '' : subtopicId;
    const finalSubtopicTitle = finalSubtopicId ? subtopicTitle.trim() : '';

    // Quality Assurance gate for video lectures
    const requiredQaIds = buildPreLectureQAChecklist({
      mode: 'video_upload',
      brief: curriculumBrief,
    })
      .filter((item) => item.required)
      .map((item) => item.id);

    if (type === 'video') {
      const missingQa = requiredQaIds.filter((id) => !qaCheckedItemIds.includes(id));
      if (missingQa.length > 0) {
        setQaHighlightError(true);
        setError(
          'Please review the Pre-Upload Video Lecture Quality & Curriculum Notice and confirm all QA readiness checks so your lecture aligns with the topic outcomes, competences, and tools.'
        );
        return;
      }
    }
    setQaHighlightError(false);

    // Auto-sync this topic into the course unit in Cloud Firestore (Admin direct write only)
    if (isAdmin && selectedLesson && finalTopicTitle) {
      const existingLessonTopics = selectedLesson.topics || [];
      const hasTopic = existingLessonTopics.some((t: any) => {
        const tTitle = typeof t === 'string' ? t : (t.title || t.name || '');
        return tTitle.toLowerCase() === finalTopicTitle.toLowerCase();
      });
      if (!hasTopic) {
        const newTopicObj: UnitTopic = {
          id: finalTopicId || `top_${Date.now()}`,
          title: finalTopicTitle,
          description: `Topic created for: ${title.trim()}`,
          duration: '20 mins',
        };
        educationService.saveLesson(courseId, {
          ...selectedLesson,
          topics: [...existingLessonTopics, newTopicObj],
        }).catch((err) => console.warn('Could not auto-sync new topic to lesson:', err));
      }
    }

    // Normalize source media URL
    const cleanedMediaUrl = mediaUrl.trim() ? normalizeSourceUrl(mediaUrl.trim()) : undefined;

    // Auto-commit any pending resourceLinkUrl so it is never dropped on submit
    let finalResourceLinks = [...resourceLinks];
    if (resourceLinkUrl.trim()) {
      const normPendingUrl = normalizeSourceUrl(resourceLinkUrl.trim());
      const fallbackTitle = resourceLinkTitle.trim() ||
        (normPendingUrl.includes('drive.google.com') ? 'Google Drive Resource' :
         normPendingUrl.includes('docs.google.com') ? 'Google Document' : 'Referenced Study Resource');
      finalResourceLinks.push({
        title: fallbackTitle,
        url: normPendingUrl,
        fileType: normPendingUrl.includes('.pdf') ? 'pdf' : type === 'video' ? 'video' : type === 'audio' ? 'audio' : 'document',
      });
    }

    // If mediaUrl is supplied and resourceLinks is empty, also add mediaUrl to resourceLinks
    if (cleanedMediaUrl && finalResourceLinks.length === 0) {
      finalResourceLinks.push({
        title: title.trim() || 'Primary Source Resource',
        url: cleanedMediaUrl,
        fileType: type === 'video' ? 'video' : type === 'audio' ? 'audio' : 'document',
      });
    }

    // Calculate total points for gradable assessments
    let computedPoints = 0;
    if (isGradable) {
      if (type === 'quiz' && quizQuestions.length > 0) {
        computedPoints = quizQuestions.reduce((acc, q) => acc + (q.points || 0), 0);
      } else {
        computedPoints = Math.max(1, totalPoints || 100);
      }
    }

    const data: LearningMaterial = {
      id: material?.id || 'mat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      courseId,
      courseTitle: matchedCourse?.title || '',
      serviceId: matchedCourse?.serviceId,
      category: matchedCourse?.category || matchedLesson?.category || undefined,
      subcategoryId: matchedLesson?.subcategoryId || matchedCourse?.subcategoryId || undefined,
      subcategory: matchedLesson?.subcategory || matchedCourse?.subcategory || undefined,
      year: wholeModule?.year || matchedLesson?.year || matchedCourse?.year || undefined,
      semester: wholeModule?.semester || matchedLesson?.semester || matchedCourse?.semester || undefined,
      lessonId: wholeModule ? undefined : lessonId || undefined,
      lessonTitle: wholeModule ? `Whole module: ${wholeModule.title}` : matchedLesson?.title || undefined,
      moduleId: wholeModule?.id,
      topicId: finalTopicId || undefined,
      topicTitle: finalTopicTitle || undefined,
      subtopicId: finalSubtopicId || undefined,
      subtopicTitle: finalSubtopicTitle || undefined,
      mediaUrl: cleanedMediaUrl,
      title: title.trim(),
      type,
      isGradable,
      description: description.trim(),
      content: content.trim(),
      format: type === 'video' ? 'video' : type === 'audio' ? 'audio' : type === 'quiz' ? 'interactive_quiz' : type === 'document' ? 'document' : 'text',
      duration: (type === 'video' || type === 'audio') && duration.trim() ? duration.trim() : undefined,
      pageCount: typeof pageCount === 'number' && pageCount > 0 ? Math.round(pageCount) : undefined,
      totalPoints: computedPoints,
      dueDate: isGradable && dueDate ? dueDate : undefined,
      publicationStatus: isAdmin ? publicationStatus : 'draft',
      approvalStatus: (isAdmin ? 'approved' : 'pending_approval') as ApprovalStatus,
      submittedByRole: isAdmin ? 'admin' : 'educator',
      submittedById: currentUserId,
      submittedByName: currentUserName,
      ...(isAdmin
        ? {
            reviewedById: currentUserId,
            reviewedByName: currentUserName,
            reviewedAt: new Date().toISOString(),
          }
        : {}),
      resourceLinks: finalResourceLinks,
      quizData: type === 'quiz' ? {
        questions: quizQuestions,
        passingScorePercentage: 75,
      } : undefined,
      ...(type === 'video' || qaCheckedItemIds.length > 0
        ? {
            qaDeliveryAck: {
              confirmedAt: new Date().toISOString(),
              confirmedBy: currentUserId,
              confirmedByName: currentUserName,
              mode: 'video_upload' as const,
              checkedItems: qaCheckedItemIds,
              scopeSummary: curriculumBrief.scopePath,
              missingAdminSpecs: curriculumBrief.completeness.missingAdminSpecs,
            },
          }
        : {}),
      createdBy: currentUserId,
      createdByName: currentUserName,
      createdAt: material?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    setError(null);
    try {
      await onSave(data);
      if (isGuideTyped) await educationService.saveMarkingGuide(data.id, isGradable && type !== 'quiz' ? guide : '');
      onClose();
    } catch (err: any) {
      console.info('Learning material save notice:', err);
      setError(getReadableErrorMessage(err, 'Failed to save learning material. Please check required fields and try again.'));
    } finally {
      setSaving(false);
    }
  };

  // Live media embed info for preview
  const liveMediaInfo = mediaUrl.trim() ? parseEmbeddableMedia(mediaUrl, type) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl text-slate-900 my-8 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50 rounded-t-2xl">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${isAdmin ? 'bg-black/5 text-black/70 border-black/10' : 'bg-black/5 text-black/70 border-black/10'}`}>
                {isAdmin ? 'Admin Curriculum Module' : 'Educator Submission (Admin Approval Required)'}
              </span>
              <span className="text-xs text-slate-500 font-medium">
                {material ? 'Edit Material' : 'Create New Learning Material'}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              {material ? `Edit: ${material.title}` : 'Add Learning Material / Assignment / Quiz'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form noValidate onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto grow">
          {error && (
            <PopupMessageNotice
              variant="error"
              title="Learning Material Notice"
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          {/* Optional Category & Subcategory Filter for easier Course Selection */}
          {(categoryFilterOptions.length > 0 || subcategoryFilterOptions.length > 0) && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-black/70" />
                  <span>Curriculum Placement (Category › Subcategory › Course › Module)</span>
                </span>
                {(() => {
                  const chosen = courses.find((c) => c.id === courseId);
                  if (!chosen) return null;
                  return (
                    <span className="text-[11px] font-semibold text-black/70 bg-black/5 border border-black/10 px-2.5 py-0.5 rounded-lg">
                      {chosen.category}
                      {chosen.subcategory ? ` › ${chosen.subcategory}` : ''}
                    </span>
                  );
                })()}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={selectedCategoryFilter}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setSelectedCategoryFilter(nextCat);
                    setSelectedSubcategoryFilter('all');
                    const firstMatching = serviceScopedCourses.find(
                      (c) => nextCat === 'all' || courseInCategory(c, nextCat)
                    );
                    if (firstMatching && firstMatching.id !== courseId) {
                      setCourseId(firstMatching.id);
                      setPlace(NO_PLACE);
                    }
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 font-medium"
                >
                  <option value="all">Filter by Major Category: All ({categoryFilterOptions.length})</option>
                  {categoryFilterOptions.map((catName) => (
                    <option key={catName} value={catName}>
                      Category: {catName}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedSubcategoryFilter}
                  onChange={(e) => {
                    const nextSub = e.target.value;
                    setSelectedSubcategoryFilter(nextSub);
                    const firstMatching = serviceScopedCourses.find(
                      (c) =>
                        (selectedCategoryFilter === 'all' || courseInCategory(c, selectedCategoryFilter)) &&
                        (nextSub === 'all' || courseInSubcategory(c, nextSub, [], selectedCategoryFilter === 'all' ? undefined : selectedCategoryFilter))
                    );
                    if (firstMatching && firstMatching.id !== courseId) {
                      setCourseId(firstMatching.id);
                      setPlace(NO_PLACE);
                    }
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 font-medium"
                >
                  <option value="all">Filter by Subcategory: All ({subcategoryFilterOptions.length})</option>
                  {subcategoryFilterOptions.map((subName) => (
                    <option key={subName} value={subName}>
                      Subcategory: {subName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* 1. Course, Course Unit & Material Type Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Course *
              </label>
              <select
                required
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setPlace((p) => ({ ...NO_PLACE, covers: p.covers }));
                }}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
              >
                {availableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{placementSummary(c)}] {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Learning Material Type *
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as MaterialType)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF] font-medium"
              >
                <optgroup label="Study materials (not graded)">
                  <option value="document">Document or notes (PDF, Google Doc)</option>
                  <option value="video">Video (YouTube or stream)</option>
                  <option value="audio">Audio lecture</option>
                  <option value="tactical_diagram">Tactical board or drill</option>
                  <option value="question">Discussion question</option>
                </optgroup>
                <optgroup label="Graded work">
                  <option value="assignment">Assignment (practical task or case study)</option>
                  <option value="test">Test or module exam</option>
                  <option value="project">Project</option>
                  <option value="quiz">Quiz (multiple choice, marked automatically)</option>
                </optgroup>
              </select>
            </div>
          </div>

          <MaterialPlacePicker
            value={place}
            onChange={(change) => {
              setPlace((p) => ({ ...p, ...change }));
              setQaHighlightError(false);
            }}
            isAssessment={isGradable || isAssessmentType(type)}
            course={selectedCourseObj}
            lessons={courseLessons}
            loading={loadingLessons}
            topics={resolvedUnitTopics}
            subtopics={availableSubtopics}
          />

          {/* PEDAGOGICAL & QUALITY ASSURANCE NOTIFICATION FOR EDUCATORS & ADMINS */}
          {courseId && type === 'video' && (
            <EducatorLectureQualityNotice
              mode="video_upload"
              brief={curriculumBrief}
              checkedItemIds={qaCheckedItemIds}
              onCheckedItemsChange={(ids) => {
                setQaCheckedItemIds(ids);
                setQaHighlightError(false);
              }}
              requireConfirmation={type === 'video'}
              defaultExpandedBrief={type === 'video'}
              highlightError={qaHighlightError}
            />
          )}

          {/* UNIVERSAL IN-APP PRIMARY SOURCE LINK / GOOGLE DRIVE / STREAM URL */}
          <div className="p-4 rounded-xl bg-linear-to-r from-blue-50/80 via-slate-50 to-black/5 border border-[#245BFF]/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div className="flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-[#245BFF]" />
                <label className="font-bold text-slate-900 text-xs">
                  Primary Material Source Link (Google Drive, Docs, Video, or Audio URL)
                </label>
              </div>
              <span className="text-[10px] font-bold text-[#245BFF] bg-[#245BFF]/10 px-2 py-0.5 rounded self-start sm:self-auto">
                Embeds & Plays in Study Room
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Paste any source link: <strong>Google Drive</strong> files, <strong>Google Docs / Sheets / Slides</strong>, <strong>YouTube</strong>, <strong>Vimeo</strong>, direct <strong>MP4/MP3</strong> audio, or Dropbox. Links are automatically formatted so learners view, read, and listen directly inside the study room.
            </p>

            <div className="relative">
              <input
                type="text"
                placeholder="Paste a link"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
              />
            </div>

            {/* Instant In-Modal Live Detection & Preview */}
            {mediaUrl.trim() && liveMediaInfo && (
              <div className="p-3 bg-white rounded-xl border border-[#245BFF]/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Detected Source: {liveMediaInfo.platform?.toUpperCase().replace('_', ' ') || 'WEB LINK'}</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                    Ready for Study Room
                  </span>
                </div>

                {liveMediaInfo.type === 'video_direct' || liveMediaInfo.type === 'video_embed' ? (
                  <div className="aspect-video w-full max-w-lg bg-black rounded-lg overflow-hidden border border-slate-200">
                    {liveMediaInfo.type === 'video_direct' ? (
                      <video
                        controls
                        className="w-full h-full object-contain"
                        src={liveMediaInfo.embedUrl}
                      />
                    ) : (
                      <iframe
                        title="Video Preview"
                        src={liveMediaInfo.embedUrl}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                      />
                    )}
                  </div>
                ) : liveMediaInfo.type === 'audio' ? (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <audio controls src={liveMediaInfo.embedUrl} className="w-full" />
                  </div>
                ) : (
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0 wrap-anywhere">
                      <FileText className="w-4 h-4 text-[#245BFF] shrink-0" />
                      <span className="text-xs text-slate-700 font-mono min-w-0 wrap-anywhere">{liveMediaInfo.embedUrl}</span>
                    </div>
                    <a
                      href={liveMediaInfo.embedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded bg-[#245BFF]/10 text-[#245BFF] hover:bg-[#245BFF]/10 text-[10px] font-semibold flex items-center gap-1 shrink-0"
                    >
                      <span>Test Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Title & Selective Grading (Requirement 2: Only assignments, tests, and projects have marks) */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Material Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="A short, clear title"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
              />
            </div>

            {/* Grading Mode Toggle & Fields */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className={`w-4 h-4 ${isGradable ? 'text-black/70' : 'text-slate-400'}`} />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Assessment & Grading Configuration
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {isGradable
                        ? 'Marks and grading rubric are enabled for this assessment.'
                        : 'Ungraded study material — no marks or grading required.'}
                    </span>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isGradable}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsGradable(checked);
                      if (checked && totalPoints === 0) setTotalPoints(100);
                      if (!checked) setTotalPoints(0);
                    }}
                    className="w-4 h-4 text-[#245BFF] rounded border-slate-300 focus:ring-[#245BFF]"
                  />
                  <span className="text-xs font-semibold text-slate-700">Assign Grades / Marks</span>
                </label>
              </div>

              {isGradable && type !== 'quiz' && (
                <div className="rounded-xl border border-[#C9D6FF] bg-[#F5F8FF] p-3.5">
                  <label htmlFor="material-marking-guide" className="block text-[14px] font-semibold text-slate-900">Marking guide <span className="font-normal text-slate-600">(if you want one)</span></label>
                  <p id="material-marking-guide-hint" className="text-[13px] text-slate-600">What a good answer has, and what to look for. Only staff can read it; learners never see it.</p>
                  <textarea id="material-marking-guide" aria-describedby="material-marking-guide-hint" rows={4} maxLength={20000} value={guide} onChange={(e) => { setGuide(e.target.value); setIsGuideTyped(true); }} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px] text-slate-900 focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20" />
                </div>
              )}

              {isGradable ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Total Points / Marks *
                    </label>
                    <div className="relative">
                      <Award className="absolute left-3 top-2.5 w-4 h-4 text-black/70" />
                      <input
                        type="number"
                        min="1"
                        max="1000"
                        value={safeFiniteNumber(totalPoints, 100)}
                        onChange={(e) => setTotalPoints(Math.max(1, Math.min(1000, safeFiniteNumber(e.target.value, 100))))}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Due Date (Optional)
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Publication Status
                    </label>
                    {isAdmin ? (
                      <select
                        value={publicationStatus}
                        onChange={(e) => setPublicationStatus(e.target.value as any)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                      >
                        <option value="published">Published (Visible to Learners)</option>
                        <option value="draft">Draft (Educator Only)</option>
                      </select>
                    ) : (
                      <div className="px-3 py-2 rounded-xl bg-black/5 border border-black/10 text-black/70 text-[11px] font-semibold">
                        Saved as Draft — Pending Administrator Approval before going live to students.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Study Material: Ungraded (No marks or scoring assigned to learners).</span>
                  </div>
                  {isAdmin ? (
                    <select
                      value={publicationStatus}
                      onChange={(e) => setPublicationStatus(e.target.value as any)}
                      className="px-2 py-1 bg-white border border-emerald-300 rounded-lg text-[11px] text-emerald-900 font-medium"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-black/5 border border-black/10 text-black/70 text-[10px] font-bold">
                      Draft • Pending Admin Approval
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 3. Short Summary */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Short Summary Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What it is about"
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
            />
          </div>

          {/* 4. Content / Instructions / Prompt */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {type === 'quiz'
                ? 'Quiz Instructions & Overview'
                : type === 'question'
                ? 'Question / Discussion Prompt for Learners *'
                : type === 'video'
                ? 'Video Analysis Guidance & Video URL *'
                : 'Assignment Instructions & Assessment Rubric *'}
            </label>
            <textarea
              required
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                type === 'question'
                  ? 'Enter the tactical or reflection question that learners must answer in their submission.'
                  : type === 'video'
                  ? 'Video Embed Link (e.g. YouTube/Vimeo/Cloud Storage URL) and key tactical observation pointers.'
                  : 'Specify instructions, required submission format, microcycle days, or code requirements.'
              }
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF] leading-relaxed font-mono text-[11px]"
            />
          </div>

          {/* 4b. MEDIA DURATION (for Video / Audio) OR DOCUMENT PAGE COUNT & EDUCATIONAL CONSULTANT TIME PACING */}
          {(type === 'video' || type === 'audio') ? (
            <div className="p-4 rounded-xl bg-black/5 border border-black/10 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-black/70" />
                  <span className="text-xs font-bold text-slate-900">
                    {type === 'video' ? 'Video Length & Synchronized Countdown' : 'Audio Length & Synchronized Countdown'}
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-black/70 border border-black/10">
                  Auto-Detected from Player
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Fallback Duration Label (Optional — e.g. 08:30 or 12 mins)
                  </label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="Auto-detected on playback (e.g. 05:30)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black/10"
                  />
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  For MP4, MP3, YouTube, and Vimeo streams, the learner&apos;s timer and countdown automatically lock to the exact media length so they finish at 00:00 together.
                </p>
              </div>
            </div>
          ) : (type === 'document' || type === 'tactical_diagram' || !isGradable) && (
            (() => {
              const previewPacing = calculateEducationalPacing(
                content,
                typeof pageCount === 'number' && pageCount > 0 ? pageCount : undefined,
                description
              );
              return (
                <div className="p-4 rounded-xl bg-black/5 border border-black/10 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-black/70" />
                      <span className="text-xs font-bold text-slate-900">
                        Document Page Count & Educational Consultant Pacing
                      </span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-black/70 border border-black/10">
                      {previewPacing.pageCount > 15 ? '> 15 Pages => 30 Min Minimum' : '≤ 15 Pages => 10 Min Minimum'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Document Page Count (Optional — auto-estimated if blank)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={pageCount}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPageCount(val === '' ? '' : Math.max(1, parseInt(val, 10) || 1));
                        }}
                        placeholder={`Auto-estimated: ${previewPacing.pageCount} page(s)`}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-black/10 text-[11px] text-slate-700 space-y-1">
                      <div className="font-bold text-black/70 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-black/70" />
                        <span>
                          Mandatory Min: {previewPacing.minimumRequiredMinutes} mins • Consultant Rec: {previewPacing.recommendedMinutes} mins
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-relaxed">
                        {previewPacing.readingPaceLabel} ({previewPacing.studyIntensity})
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()
          )}

          {/* 5. INTERACTIVE QUIZ BUILDER (If type === 'quiz') */}
          {type === 'quiz' && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <HelpCircle className="w-4 h-4 text-[#245BFF]" />
                    <span>Quiz questions ({quizQuestions.length})</span>
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Add multiple-choice questions with options, explanations, and points.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddQuizQuestion}
                  className="px-3 py-1.5 rounded-lg bg-[#245BFF] hover:bg-[#1d4ed8] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Question</span>
                </button>
              </div>

              {quizQuestions.length === 0 ? (
                <div className="text-center py-6 border border-dashed border-slate-300 rounded-xl text-slate-500 text-xs">
                  No questions created yet. Click &quot;Add Question&quot; to build the quiz.
                </div>
              ) : (
                <div className="space-y-4">
                  {quizQuestions.map((q, qIndex) => (
                    <div
                      key={q.id || qIndex}
                      className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">
                          Question #{qIndex + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] text-slate-500 font-medium">Points:</label>
                          <input
                            type="number"
                            min="1"
                            max="50"
                            value={safeFiniteNumber(q.points, 5)}
                            onChange={(e) =>
                              handleQuizQuestionChange(qIndex, 'points', Math.max(1, Math.min(50, safeFiniteNumber(e.target.value, 5))))
                            }
                            className="w-16 px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveQuizQuestion(qIndex)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                            title="Remove Question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        required
                        placeholder="Enter the question text here..."
                        value={q.question}
                        onChange={(e) =>
                          handleQuizQuestionChange(qIndex, 'question', e.target.value)
                        }
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900"
                      />

                      <div className="space-y-2">
                        <div className="text-[11px] text-slate-600 font-semibold">
                          Answer Options (Select the radio of the correct answer):
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIndex) => (
                            <div
                              key={optIndex}
                              className={`flex items-center gap-2 p-2 rounded-lg border text-xs transition-colors ${
                                q.correctOptionIndex === optIndex
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`correct_opt_${q.id || qIndex}`}
                                checked={q.correctOptionIndex === optIndex}
                                onChange={() =>
                                  handleQuizQuestionChange(qIndex, 'correctOptionIndex', optIndex)
                                }
                                className="text-emerald-600 focus:ring-emerald-500"
                              />
                              <input
                                type="text"
                                required
                                value={opt}
                                onChange={(e) =>
                                  handleQuizOptionChange(qIndex, optIndex, e.target.value)
                                }
                                placeholder={`Option ${String.fromCharCode(65 + optIndex)}`}
                                className="w-full px-2 py-1 bg-transparent border-0 text-xs focus:outline-none"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <input
                          type="text"
                          placeholder="Explanation for learners after grading (optional)..."
                          value={q.explanation || ''}
                          onChange={(e) =>
                            handleQuizQuestionChange(qIndex, 'explanation', e.target.value)
                          }
                          className="w-full px-2.5 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded-lg text-slate-600 placeholder:text-slate-400"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6. ATTACHED DOCUMENTS & RESOURCE LINKS */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <LinkIcon className="w-3.5 h-3.5 text-[#245BFF]" />
                <span>Supplementary Learning Resource Links</span>
              </h4>
              <span className="text-[10px] text-slate-500 font-medium">Opens in new tab</span>
            </div>

            {/* Device upload policy notice per requirements */}
            <div className="p-3 bg-[#245BFF]/5 border border-[#245BFF]/30/80 rounded-xl text-[11px] text-[#245BFF] space-y-0.5">
              <div className="font-semibold flex items-center gap-1.5 text-[#245BFF]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#245BFF]" />
                <span>Direct Link Delivery Protocol</span>
              </div>
              <p className="text-blue-950/80 leading-relaxed text-[11px]">
                Uploading files directly from local devices is restricted. Please provide a direct link (e.g. Google Drive, YouTube, OneDrive, GitHub, or web documentation). All links automatically open in a new tab so learners remain seamlessly inside the app.
              </p>
            </div>

            {resourceLinks.length > 0 && (
              <div className="space-y-1.5">
                {resourceLinks.map((link, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 wrap-break-word">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                        {link.fileType}
                      </span>
                      <span className="font-semibold text-slate-900 min-w-0 wrap-break-word">{link.title}</span>
                      <a
                        href={sanitizeSafeHref(link.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#245BFF] hover:underline font-mono text-[10px] min-w-0 wrap-anywhere max-w-xs flex items-center gap-0.5"
                      >
                        <span className="min-w-0 wrap-anywhere">{link.url}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveResourceLink(idx)}
                      className="p-1 text-slate-400 hover:text-[#D92D20] rounded transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-2">
              <input
                type="text"
                placeholder="Name of the resource"
                value={resourceLinkTitle}
                onChange={(e) => setResourceLinkTitle(e.target.value)}
                className="w-full sm:w-1/2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#245BFF]"
              />
              <input
                type="url"
                placeholder="Paste its link"
                value={resourceLinkUrl}
                onChange={(e) => setResourceLinkUrl(e.target.value)}
                className="w-full sm:w-1/2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#245BFF]"
              />
              <button
                type="button"
                onClick={handleAddResourceLink}
                className="w-full sm:w-auto px-4 py-1.5 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
              >
                Attach Link
              </button>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  <span>
                    {isAdmin
                      ? material
                        ? 'Save Changes'
                        : 'Create material'
                      : material
                      ? 'Submit Changes for Approval'
                      : 'Send for approval'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
