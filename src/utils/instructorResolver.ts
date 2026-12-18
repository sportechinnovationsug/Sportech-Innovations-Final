import { Course, EducatorAccount, LearningMaterial, Lesson } from '../types';

export interface ResolvedInstructor {
  instructorId?: string;
  instructorName: string;
  instructorEmail?: string;
  instructorRole: string;
  source: 'material' | 'unit' | 'course' | 'faculty';
}

export interface ActiveInstructorResolution {
  isAssigned: boolean;
  isDeletedOrMissing: boolean;
  instructorId?: string;
  instructorName: string;
  instructorEmail?: string;
  instructorRole?: string;
  educator?: EducatorAccount;
}

export function isEducatorActive(edu?: Partial<EducatorAccount> | null): boolean {
  if (!edu) return false;
  const status = String(edu.status || 'active').toLowerCase();
  return status !== 'suspended' && (status as string) !== 'deleted';
}

export function getActiveEducators(educators?: EducatorAccount[] | null): EducatorAccount[] {
  if (!Array.isArray(educators)) return [];
  return educators.filter((edu) => isEducatorActive(edu));
}

function findMatchingEducatorInList(
  educators: EducatorAccount[],
  id?: string,
  email?: string,
  name?: string
): EducatorAccount | undefined {
  const cleanId = (id || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (name || '').trim().toLowerCase();
  return educators.find(
    (ed) =>
      (cleanId && (ed.id === cleanId || ed.uid === cleanId)) ||
      (cleanEmail && (ed.email || '').trim().toLowerCase() === cleanEmail) ||
      (!cleanId && !cleanEmail && cleanName && (ed.displayName || '').trim().toLowerCase() === cleanName)
  );
}

/**
 * Resolves a course, unit, or session instructor assignment against the live Educators directory.
 * If an educator was deleted or suspended, returns `isAssigned: false` and clears their stale name
 * so they no longer appear on courses/units and Admins are prompted to reassign.
 */
export function resolveActiveInstructor(
  target: {
    instructorId?: string;
    instructorName?: string;
    instructorEmail?: string;
    instructorRole?: string;
  } | null | undefined,
  educators?: EducatorAccount[] | null
): ActiveInstructorResolution {
  if (!target) {
    return { isAssigned: false, isDeletedOrMissing: false, instructorName: '' };
  }

  const rawId = (target.instructorId || '').trim();
  const rawName = (target.instructorName || '').trim();
  const rawEmail = (target.instructorEmail || '').trim();
  const rawRole = (target.instructorRole || '').trim();

  if (!rawId && !rawName && !rawEmail) {
    return { isAssigned: false, isDeletedOrMissing: false, instructorName: '' };
  }

  // If educators directory was provided, verify the referenced educator still exists and is active
  if (Array.isArray(educators)) {
    const matched = findMatchingEducatorInList(educators, rawId, rawEmail, rawName);
    if (matched) {
      if (!isEducatorActive(matched)) {
        return { isAssigned: false, isDeletedOrMissing: true, instructorName: '' };
      }
      return {
        isAssigned: true,
        isDeletedOrMissing: false,
        instructorId: matched.uid || matched.id || rawId || undefined,
        instructorName: matched.displayName || rawName,
        instructorEmail: matched.email || rawEmail || undefined,
        instructorRole: rawRole || matched.title || 'Course Instructor',
        educator: matched,
      };
    }

    // Preserve legitimate Admin host records when explicitly marked as Admin host
    if (rawRole.toLowerCase().includes('admin') && rawId) {
      return {
        isAssigned: true,
        isDeletedOrMissing: false,
        instructorId: rawId,
        instructorName: rawName || 'Administrator',
        instructorEmail: rawEmail || undefined,
        instructorRole: rawRole,
      };
    }

    return {
      isAssigned: false,
      isDeletedOrMissing: true,
      instructorName: '',
    };
  }

  return {
    isAssigned: true,
    isDeletedOrMissing: false,
    instructorId: rawId || undefined,
    instructorName: rawName,
    instructorEmail: rawEmail || undefined,
    instructorRole: rawRole || undefined,
  };
}

/**
 * Resolves the specific instructor teaching a given material, topic, or course unit.
 * Priority:
 *  1. Material creator (`material.createdBy` / `material.createdByName`) when specifically assigned
 *  2. Course Unit assigned instructor (`lesson.instructorName` / `lesson.instructorId` / `lesson.instructorEmail`)
 *  3. Course Lead instructor (`course.instructorName` / `course.instructorId` / `course.instructorEmail`)
 *  4. Default Sportech Faculty fallback
 */
export function resolveTargetInstructor(params: {
  material?: Pick<LearningMaterial, 'createdBy' | 'createdByName'> | null;
  lesson?: Pick<Lesson, 'instructorId' | 'instructorName' | 'instructorEmail' | 'instructorRole'> | null;
  course?: Pick<Course, 'instructorId' | 'instructorName' | 'instructorEmail' | 'instructorRole'> | null;
  educators?: EducatorAccount[];
}): ResolvedInstructor {
  const { material, lesson, course, educators } = params;
  const activeEducators = Array.isArray(educators) ? getActiveEducators(educators) : undefined;

  const findEducatorMatch = (id?: string, name?: string, email?: string) => {
    if (!activeEducators || !activeEducators.length) return undefined;
    return findMatchingEducatorInList(activeEducators, id, email, name);
  };

  // 1. Check specific material instructor (createdBy / createdByName)
  const matName = material?.createdByName?.trim();
  const isGenericMatName =
    !matName ||
    matName.toLowerCase() === 'educator' ||
    matName.toLowerCase() === 'course educator' ||
    matName.toLowerCase() === 'admin';

  if (!isGenericMatName || (material?.createdBy && material.createdBy !== 'admin')) {
    const matchedEd = findEducatorMatch(material?.createdBy, matName);
    const activeUnit = resolveActiveInstructor(lesson, activeEducators);
    const activeCourse = resolveActiveInstructor(course, activeEducators);
    const matActive =
      !activeEducators || matchedEd || (material?.createdBy && material.createdBy === 'admin');
    const resolvedName =
      (matActive ? matName : undefined) ||
      matchedEd?.displayName ||
      (activeUnit.isAssigned ? activeUnit.instructorName : undefined) ||
      (activeCourse.isAssigned ? activeCourse.instructorName : undefined);
    if (resolvedName) {
      const sameAsLesson =
        activeUnit.isAssigned &&
        activeUnit.instructorName &&
        resolvedName.toLowerCase() === activeUnit.instructorName.trim().toLowerCase();

      return {
        instructorId:
          matchedEd?.uid ||
          matchedEd?.id ||
          (matActive ? material?.createdBy : undefined) ||
          (sameAsLesson ? activeUnit.instructorId : undefined),
        instructorName: resolvedName,
        instructorEmail: matchedEd?.email || (sameAsLesson ? activeUnit.instructorEmail : undefined),
        instructorRole:
          matchedEd?.title ||
          (sameAsLesson ? activeUnit.instructorRole : undefined) ||
          'Material & Unit Instructor',
        source: 'material',
      };
    }
  }

  // 2. Check assigned Course Unit instructor
  const activeUnit = resolveActiveInstructor(lesson, activeEducators);
  if (activeUnit.isAssigned && activeUnit.instructorName) {
    return {
      instructorId: activeUnit.instructorId,
      instructorName: activeUnit.instructorName,
      instructorEmail: activeUnit.instructorEmail,
      instructorRole: activeUnit.instructorRole || 'Course Unit Instructor',
      source: 'unit',
    };
  }

  // 3. Check Course Lead instructor
  const activeCourse = resolveActiveInstructor(course, activeEducators);
  if (activeCourse.isAssigned && activeCourse.instructorName) {
    return {
      instructorId: activeCourse.instructorId,
      instructorName: activeCourse.instructorName,
      instructorEmail: activeCourse.instructorEmail,
      instructorRole: activeCourse.instructorRole || 'Course Lead Instructor',
      source: 'course',
    };
  }

  // 4. Fallback
  return {
    instructorName: 'Sportech Faculty Instructor',
    instructorRole: 'Course Unit Mentor',
    source: 'faculty',
  };
}

/**
 * Returns all distinct active instructors associated with a course unit/material/course
 * so learners can either message the default specific instructor or pick another unit/course lead if needed.
 */
export function collectAvailableUnitInstructors(params: {
  material?: Pick<LearningMaterial, 'createdBy' | 'createdByName'> | null;
  lesson?: Pick<Lesson, 'instructorId' | 'instructorName' | 'instructorEmail' | 'instructorRole'> | null;
  course?: Pick<Course, 'instructorId' | 'instructorName' | 'instructorEmail' | 'instructorRole'> | null;
  educators?: EducatorAccount[];
}): ResolvedInstructor[] {
  const list: ResolvedInstructor[] = [];
  const primary = resolveTargetInstructor(params);
  list.push(primary);

  const activeEducators = Array.isArray(params.educators) ? getActiveEducators(params.educators) : undefined;

  const addIfDistinct = (candidate: ResolvedInstructor) => {
    const candidateName = (candidate.instructorName || '').trim().toLowerCase();
    const exists = list.some(
      (item) =>
        (item.instructorName || '').trim().toLowerCase() === candidateName ||
        (candidate.instructorId && item.instructorId === candidate.instructorId)
    );
    if (!exists && candidateName) {
      list.push(candidate);
    }
  };

  const activeUnit = resolveActiveInstructor(params.lesson, activeEducators);
  if (activeUnit.isAssigned && activeUnit.instructorName) {
    addIfDistinct({
      instructorId: activeUnit.instructorId,
      instructorName: activeUnit.instructorName,
      instructorEmail: activeUnit.instructorEmail,
      instructorRole: activeUnit.instructorRole || 'Course Unit Instructor',
      source: 'unit',
    });
  }

  const activeCourse = resolveActiveInstructor(params.course, activeEducators);
  if (activeCourse.isAssigned && activeCourse.instructorName) {
    addIfDistinct({
      instructorId: activeCourse.instructorId,
      instructorName: activeCourse.instructorName,
      instructorEmail: activeCourse.instructorEmail,
      instructorRole: activeCourse.instructorRole || 'Course Lead Instructor',
      source: 'course',
    });
  }

  return list;
}
