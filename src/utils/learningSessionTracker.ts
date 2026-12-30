/**
 * Sportech Professional Educational Consultant & Learning Session Tracker
 *
 * Implements:
 * 1. Pedagogical reading pace & workload calculations (Professional Educational Consultant standards):
 *    - Documents > 15 pages: Minimum 30 minutes mandatory analytical reading time
 *    - Documents <= 15 pages: Minimum 10 minutes mandatory active study time
 *    - Relevant consultant recommended study duration scaled directly to exact page count
 * 2. Strict scroll-to-end validation (must open document and scroll to the end)
 * 3. Video & Audio full-completion validation (must be watched/listened up to the end without skipping ahead)
 * 4. "Begin where you left off" persistence across units, documents, scroll offsets, and video/audio timestamps.
 */

export interface EducationalPacing {
  pageCount: number;
  wordCount: number;
  minimumRequiredMinutes: number;
  minimumRequiredSeconds: number;
  recommendedMinutes: number;
  studyIntensity: 'Focused Brief' | 'Standard Analytical' | 'Deep Academic Study' | 'Extended Monograph';
  readingPaceLabel: string;
  consultantGuidance: string;
  studyCheckpoints: string[];
}

export function parseDurationToSeconds(durationStr?: string): number {
  if (!durationStr) return 0;
  const s = durationStr.trim().toLowerCase();
  if (!s) return 0;

  // Format MM:SS or HH:MM:SS
  if (s.includes(':')) {
    const parts = s.split(':').map((p) => parseInt(p, 10)).filter((n) => !isNaN(n));
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  let totalSeconds = 0;
  const hourMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)/);
  const minMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)/);
  const secMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)/);

  if (hourMatch) totalSeconds += Math.round(parseFloat(hourMatch[1]) * 3600);
  if (minMatch) totalSeconds += Math.round(parseFloat(minMatch[1]) * 60);
  if (secMatch) totalSeconds += Math.round(parseFloat(secMatch[1]));

  if (totalSeconds === 0) {
    const rawNum = parseFloat(s);
    if (!isNaN(rawNum) && rawNum > 0) {
      totalSeconds = Math.round(rawNum * 60);
    }
  }

  return totalSeconds;
}

export function calculateEducationalPacing(
  content?: string,
  pageCount?: number,
  description?: string,
  fileSize?: string
): EducationalPacing {
  const fullText = `${description || ''}\n${content || ''}`.trim();
  const words = fullText.length > 0 ? fullText.split(/\s+/).filter(Boolean).length : 0;

  // Determine accurate page count:
  // 1. Explicit pageCount provided by educator/curriculum
  // 2. Estimate from word count (~250 words per academic page) if content exists
  // 3. Fallback estimate from fileSize if PDF/Doc URL without inline content (~200 KB per rich page)
  let calculatedPages = 1;
  if (pageCount && pageCount > 0) {
    calculatedPages = Math.round(pageCount);
  } else if (words >= 250) {
    calculatedPages = Math.max(1, Math.ceil(words / 250));
  } else if (fileSize) {
    const mbMatch = fileSize.toLowerCase().match(/(\d+(?:\.\d+)?)\s*mb/);
    const kbMatch = fileSize.toLowerCase().match(/(\d+(?:\.\d+)?)\s*kb/);
    if (mbMatch) {
      const mb = parseFloat(mbMatch[1]);
      calculatedPages = Math.max(2, Math.round(mb * 6));
    } else if (kbMatch) {
      const kb = parseFloat(kbMatch[1]);
      calculatedPages = Math.max(1, Math.round(kb / 180));
    }
  } else if (words > 0) {
    calculatedPages = Math.max(1, Math.ceil(words / 250));
  }

  if (calculatedPages > 15) {
    // Document > 15 pages: Mandatory minimum 30 minutes reading time
    // Educational consultant recommendation: ~2.2 mins/page for deep technical comprehension + note-taking
    const recommendedMinutes = Math.max(30, Math.round(calculatedPages * 2.2));
    const intensity: EducationalPacing['studyIntensity'] =
      calculatedPages > 35 ? 'Extended Monograph' : 'Deep Academic Study';

    return {
      pageCount: calculatedPages,
      wordCount: words || calculatedPages * 250,
      minimumRequiredMinutes: 30,
      minimumRequiredSeconds: 30 * 60,
      recommendedMinutes,
      studyIntensity: intensity,
      readingPaceLabel: '~2.2 mins/page (Deep Academic Comprehension & Synthesis)',
      consultantGuidance: `Educational Consultant Advisory (${calculatedPages} pages): Documents exceeding 15 pages require sustained cognitive engagement. Minimum mandatory study time is 30 minutes, with a recommended total allocation of ${recommendedMinutes} minutes to analyse frameworks, take structured notes, and complete comprehension checkpoints.`,
      studyCheckpoints: [
        `Phase 1 (0–8 mins): Preview headings, diagrams & core objectives across all ${calculatedPages} pages`,
        `Phase 2 (8–${Math.max(24, recommendedMinutes - 6)} mins): Deep analytical reading & annotation of key sections`,
        `Phase 3 (Final 6 mins): Synthesise takeaways & scroll to the document conclusion to verify study`,
      ],
    };
  } else {
    // Document <= 15 pages: Mandatory minimum 10 minutes reading time
    // Educational consultant scaling relative to exact page count (1 to 15 pages)
    let recommendedMinutes = 10;
    let intensity: EducationalPacing['studyIntensity'] = 'Focused Brief';
    let paceLabel = '~2.0–2.5 mins/page (Active Reading & Note-Taking)';

    if (calculatedPages <= 4) {
      recommendedMinutes = 10;
      intensity = 'Focused Brief';
      paceLabel = '~2.5 mins/page (Focused Conceptual Mastery)';
    } else if (calculatedPages <= 9) {
      recommendedMinutes = Math.max(10, Math.round(calculatedPages * 2.1));
      intensity = 'Standard Analytical';
      paceLabel = '~2.1 mins/page (Structured Analytical Review)';
    } else {
      // 10 to 15 pages
      recommendedMinutes = Math.max(10, Math.round(calculatedPages * 1.9));
      intensity = 'Standard Analytical';
      paceLabel = '~1.9 mins/page (Comprehensive Module Synthesis)';
    }

    return {
      pageCount: calculatedPages,
      wordCount: words || calculatedPages * 250,
      minimumRequiredMinutes: 10,
      minimumRequiredSeconds: 10 * 60,
      recommendedMinutes,
      studyIntensity: intensity,
      readingPaceLabel: paceLabel,
      consultantGuidance: `Educational Consultant Advisory (${calculatedPages} page${calculatedPages === 1 ? '' : 's'}): For documents up to 15 pages, the mandatory minimum reading time is 10 minutes. Based on ${calculatedPages} page${calculatedPages === 1 ? '' : 's'}, we recommend ${recommendedMinutes} minutes for complete comprehension and reflective note-taking.`,
      studyCheckpoints: [
        `Phase 1 (0–3 mins): Identify key terminology & module learning outcomes`,
        `Phase 2 (3–${Math.max(8, recommendedMinutes - 2)} mins): Read every section carefully & review examples`,
        `Phase 3 (Final 2 mins): Scroll cleanly to the end of the document & verify completion`,
      ],
    };
  }
}

export interface MaterialStudyProgress {
  materialId: string;
  courseId: string;
  lessonId: string;
  hasOpened: boolean;
  timeSpentSeconds: number;
  scrollPercent: number; // 0 to 100
  scrollTop: number;
  hasScrolledToEnd: boolean;
  videoTimestamp: number; // current video position in seconds
  videoDuration: number;
  maxWatchedSeconds: number; // cumulative active seconds watched
  videoWatchedToEnd: boolean;
  audioTimestamp: number;
  audioDuration: number;
  audioWatchedSeconds: number;
  audioListenedToEnd: boolean;
  isCompleted: boolean;
  completedAt?: string;
  lastStudiedAt: number;
  materialTitle?: string;
}

export interface LearnerJourneyPosition {
  lastCourseId?: string;
  lastCourseTitle?: string;
  lastServiceId?: string;
  lastLessonId?: string;
  lastLessonTitle?: string;
  lastMaterialId?: string;
  lastMaterialTitle?: string;
  lastMaterialType?: string;
  scrollPercent?: number;
  videoTimestamp?: number;
  timeSpentSeconds?: number;
  lastStudiedAt: number;
}

const STORAGE_PREFIX = 'sportech_learner_study_';
const JOURNEY_KEY_PREFIX = 'sportech_journey_pos_';

export const learningSessionTracker = {
  formatTime(totalSeconds: number): string {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(s / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const seconds = s % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  },

  formatCountdown(remainingSeconds: number): string {
    if (remainingSeconds <= 0.25) return '00:00';
    return this.formatTime(Math.ceil(remainingSeconds));
  },

  saveLastPosition(
    userId: string,
    position: {
      courseId: string;
      courseTitle?: string;
      serviceId?: string;
      lessonId: string;
      lessonTitle?: string;
      materialId?: string;
      materialTitle?: string;
      materialType?: string;
      scrollPercent?: number;
      videoTimestamp?: number;
      timeSpentSeconds?: number;
    }
  ): LearnerJourneyPosition | null {
    if (!userId) return null;
    try {
      const existingGlobal = this.getLastPosition(userId);
      const existingCourse = this.getLastPosition(userId, position.courseId);
      const data: LearnerJourneyPosition = {
        lastCourseId: position.courseId,
        lastCourseTitle: position.courseTitle ?? existingCourse?.lastCourseTitle ?? existingGlobal?.lastCourseTitle,
        lastServiceId: position.serviceId ?? existingCourse?.lastServiceId ?? existingGlobal?.lastServiceId,
        lastLessonId: position.lessonId,
        lastLessonTitle: position.lessonTitle ?? existingCourse?.lastLessonTitle,
        lastMaterialId: position.materialId !== undefined ? position.materialId : existingCourse?.lastMaterialId,
        lastMaterialTitle: position.materialTitle !== undefined ? position.materialTitle : existingCourse?.lastMaterialTitle,
        lastMaterialType: position.materialType !== undefined ? position.materialType : existingCourse?.lastMaterialType,
        scrollPercent: position.scrollPercent !== undefined ? position.scrollPercent : existingCourse?.scrollPercent,
        videoTimestamp: position.videoTimestamp !== undefined ? position.videoTimestamp : existingCourse?.videoTimestamp,
        timeSpentSeconds: position.timeSpentSeconds !== undefined ? position.timeSpentSeconds : existingCourse?.timeSpentSeconds,
        lastStudiedAt: Date.now(),
      };
      localStorage.setItem(`${JOURNEY_KEY_PREFIX}${userId}`, JSON.stringify(data));
      localStorage.setItem(`${JOURNEY_KEY_PREFIX}${userId}_${position.courseId}`, JSON.stringify(data));
      return data;
    } catch (e) {
      console.warn('Could not save learner position:', e);
      return null;
    }
  },

  getLastPosition(userId: string, courseId?: string): LearnerJourneyPosition | null {
    if (!userId) return null;
    try {
      const key = courseId
        ? `${JOURNEY_KEY_PREFIX}${userId}_${courseId}`
        : `${JOURNEY_KEY_PREFIX}${userId}`;
      const stored = localStorage.getItem(key);
      if (!stored && courseId) {
        const globalStored = localStorage.getItem(`${JOURNEY_KEY_PREFIX}${userId}`);
        if (globalStored) {
          const parsed = JSON.parse(globalStored) as LearnerJourneyPosition;
          if (parsed.lastCourseId === courseId) return parsed;
        }
      }
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  },

  getMaterialProgress(
    userId: string,
    courseId: string,
    materialId: string
  ): MaterialStudyProgress {
    const defaultProgress: MaterialStudyProgress = {
      materialId,
      courseId,
      lessonId: '',
      hasOpened: false,
      timeSpentSeconds: 0,
      scrollPercent: 0,
      scrollTop: 0,
      hasScrolledToEnd: false,
      videoTimestamp: 0,
      videoDuration: 0,
      maxWatchedSeconds: 0,
      videoWatchedToEnd: false,
      audioTimestamp: 0,
      audioDuration: 0,
      audioWatchedSeconds: 0,
      audioListenedToEnd: false,
      isCompleted: false,
      lastStudiedAt: Date.now(),
    };

    if (!userId || !materialId) return defaultProgress;

    try {
      const key = `${STORAGE_PREFIX}${userId}_${courseId}_${materialId}`;
      const stored = localStorage.getItem(key);
      if (stored) {
        return { ...defaultProgress, ...JSON.parse(stored) };
      }
    } catch (e) {
      console.warn('Error reading material progress:', e);
    }
    return defaultProgress;
  },

  saveMaterialProgress(
    userId: string,
    courseId: string,
    progress: Partial<MaterialStudyProgress> & { materialId: string; lessonId: string }
  ): MaterialStudyProgress {
    const existing = this.getMaterialProgress(userId, courseId, progress.materialId);
    const updated: MaterialStudyProgress = {
      ...existing,
      ...progress,
      hasOpened: progress.hasOpened ?? existing.hasOpened ?? true,
      hasScrolledToEnd: existing.hasScrolledToEnd || !!progress.hasScrolledToEnd,
      videoWatchedToEnd: existing.videoWatchedToEnd || !!progress.videoWatchedToEnd,
      audioListenedToEnd: existing.audioListenedToEnd || !!progress.audioListenedToEnd,
      isCompleted: existing.isCompleted || !!progress.isCompleted,
      lastStudiedAt: Date.now(),
    };

    if (!userId || !progress.materialId) return updated;

    try {
      const key = `${STORAGE_PREFIX}${userId}_${courseId}_${progress.materialId}`;
      localStorage.setItem(key, JSON.stringify(updated));
    } catch (e) {
      console.warn('Error saving material progress:', e);
    }

    return updated;
  },
};
