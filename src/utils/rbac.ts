import type { ServiceId, UserProfile } from '../types';

export const SUPER_ADMIN_EMAIL = 'sportechinnovationsug@gmail.com';

export const EDUCATION_ACADEMY_IDS: ServiceId[] = [
  'code-academy',
  'athlete-education',
  'coach-education',
  'referees-academy',
];

export const CORE_ADMIN_PLATFORM_IDS = [
  'sportech-innovations',
  'sportech-education',
  'sportech-podcast',
  'sportech-shop',
  'sportech-fitness',
] as const;

export type CoreAdminPlatformId = (typeof CORE_ADMIN_PLATFORM_IDS)[number];

/**
 * Exact 5 roles in Sportech Innovations (no artificial roles added).
 */
export type AppRole = 'visitor' | 'learner' | 'educator' | 'admin' | 'super_admin';

export type PermissionAction =
  | 'view_public_catalog'
  | 'submit_enquiry'
  | 'submit_error_report'
  | 'enrol_course'
  | 'submit_assessment'
  | 'place_shop_order'
  | 'view_own_learning_records'
  | 'view_own_orders'
  | 'view_learner_dashboard'
  | 'manage_educator_materials'
  | 'stage_grades'
  | 'host_live_lecture'
  | 'manage_own_talks'
  | 'manage_education_catalog'
  | 'approve_materials_and_grades'
  | 'manage_educators'
  | 'manage_innovations_cms'
  | 'manage_podcast_cms'
  | 'manage_shop_catalog_and_orders'
  | 'manage_enquiries_and_errors'
  | 'manage_company_portal'
  | 'manage_admin_accounts'
  | 'purge_seeded_data';

export interface RbacContext {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  role?: UserProfile['role'] | string | null;
  adminTier?: UserProfile['adminTier'] | string | null;
  status?: UserProfile['status'] | string | null;
  assignedPlatforms?: string[] | null;
  assignedServices?: (ServiceId | 'all')[] | null;
  isAdminFlag?: boolean;
  isSuperAdminFlag?: boolean;
  isEducatorFlag?: boolean;
  educatorAssignedServices?: (ServiceId | 'all')[] | null;
}

export interface RolePermissionMatrixRow {
  role: AppRole;
  label: string;
  scope: string;
  permissions: PermissionAction[];
  explicitRestrictions: string[];
}

export const ROLE_PERMISSION_MATRIX: RolePermissionMatrixRow[] = [
  {
    role: 'visitor',
    label: 'Public Visitor (Unauthenticated)',
    scope: 'Public landing pages, published catalogs, QR verification',
    permissions: ['view_public_catalog', 'submit_enquiry', 'submit_error_report'],
    explicitRestrictions: [
      'Cannot view user profiles, enrolments, submissions, orders, or admin workspaces',
      'Cannot modify courses, products, branding, or CMS entries',
      'Cannot submit unverified draft materials or impersonate user IDs on error reports',
    ],
  },
  {
    role: 'learner',
    label: 'Registered Learner / Shop Customer',
    scope: 'Self-owned enrolments, progress, submissions, certificates, transcripts, and shop orders',
    permissions: [
      'view_public_catalog',
      'submit_enquiry',
      'submit_error_report',
      'enrol_course',
      'submit_assessment',
      'place_shop_order',
      'view_own_learning_records',
      'view_own_orders',
      'view_learner_dashboard',
    ],
    explicitRestrictions: [
      'Strictly isolated to own uid (cannot read/modify another learner profile, enrolment, submission, or order)',
      'Cannot self-escalate role, adminTier, status, assignedPlatforms, or assignedServices',
      'Cannot access /admin console, grade submissions, approve materials, or mutate shop prices/inventory arbitrarily',
    ],
  },
  {
    role: 'educator',
    label: 'Educator / Instructor',
    scope: 'Assigned academies (assignedServices) & own authored/instructed sessions or talks',
    permissions: [
      'view_public_catalog',
      'submit_enquiry',
      'submit_error_report',
      'view_own_learning_records',
      'manage_educator_materials',
      'stage_grades',
      'host_live_lecture',
      'manage_own_talks',
    ],
    explicitRestrictions: [
      'Cannot create/delete courses, modules, categories, sports, branding, admins, or educators',
      'Draft materials and graded scores remain pending_approval until Education Admin approves',
      'Cannot access courses, live sessions, or grading outside assignedServices',
      'Cannot edit or delete another educator’s live sessions or Sportech Talks',
    ],
  },
  {
    role: 'admin',
    label: 'Scoped Platform Administrator',
    scope: 'Assigned platforms (assignedPlatforms) & academies (assignedServices)',
    permissions: [
      'view_public_catalog',
      'submit_enquiry',
      'submit_error_report',
      'view_own_learning_records',
      'manage_educator_materials',
      'stage_grades',
      'host_live_lecture',
      'manage_own_talks',
      'manage_education_catalog',
      'approve_materials_and_grades',
      'manage_educators',
      'manage_innovations_cms',
      'manage_podcast_cms',
      'manage_shop_catalog_and_orders',
      'manage_enquiries_and_errors',
    ],
    explicitRestrictions: [
      'Cannot access admin platforms not present in assignedPlatforms (e.g., Shop admin cannot manage Education courses/enrolments)',
      'Cannot access Education academies outside assignedServices when scoped',
      'Cannot create/modify/revoke Admin accounts, view Admin vault, manage Company Portal, or purge seeded DB',
    ],
  },
  {
    role: 'super_admin',
    label: 'Overall Super Administrator',
    scope: 'Global governance across all platforms, academies, Company Portal, and Admin provisioning',
    permissions: [
      'view_public_catalog',
      'submit_enquiry',
      'submit_error_report',
      'enrol_course',
      'submit_assessment',
      'place_shop_order',
      'view_own_learning_records',
      'view_own_orders',
      'view_learner_dashboard',
      'manage_educator_materials',
      'stage_grades',
      'host_live_lecture',
      'manage_own_talks',
      'manage_education_catalog',
      'approve_materials_and_grades',
      'manage_educators',
      'manage_innovations_cms',
      'manage_podcast_cms',
      'manage_shop_catalog_and_orders',
      'manage_enquiries_and_errors',
      'manage_company_portal',
      'manage_admin_accounts',
      'purge_seeded_data',
    ],
    explicitRestrictions: [
      'Cannot delete own Super Admin account or bypass data schema/plaintext-password blocks',
    ],
  },
];

export function isAccountRevokedOrDeleted(ctx?: RbacContext | null): boolean {
  if (!ctx) return false;
  const status = String(ctx.status || '').trim().toLowerCase();
  const role = String(ctx.role || '').trim().toLowerCase();
  return status === 'deleted' || role === 'revoked';
}

export function isAccountSuspended(ctx?: RbacContext | null): boolean {
  if (!ctx) return false;
  const status = String(ctx.status || '').trim().toLowerCase();
  return status === 'suspended' || isAccountRevokedOrDeleted(ctx);
}

export function resolveEffectiveRole(ctx?: RbacContext | null): AppRole {
  if (!ctx || !ctx.uid) return 'visitor';
  if (isAccountSuspended(ctx) || isAccountRevokedOrDeleted(ctx)) return 'visitor';

  const normalizedEmail = String(ctx.email || '').trim().toLowerCase();
  const normalizedRole = String(ctx.role || '').trim().toLowerCase();
  const isVerifiedSuperEmail =
    normalizedEmail === SUPER_ADMIN_EMAIL.toLowerCase() && ctx.emailVerified !== false;

  if (ctx.isSuperAdminFlag || (isVerifiedSuperEmail && (normalizedRole === 'admin' || ctx.adminTier === 'super_admin' || !normalizedRole))) {
    return 'super_admin';
  }
  if (ctx.isAdminFlag || normalizedRole === 'admin') {
    return 'admin';
  }
  if (ctx.isEducatorFlag || normalizedRole === 'educator' || normalizedRole === 'instructor') {
    return 'educator';
  }
  return 'learner';
}

export function canAccessAdminConsole(ctx?: RbacContext | null): boolean {
  const role = resolveEffectiveRole(ctx);
  return role === 'super_admin' || role === 'admin' || role === 'educator';
}

export function canManageAdminAccounts(ctx?: RbacContext | null): boolean {
  return resolveEffectiveRole(ctx) === 'super_admin';
}

export function canManageCompanyPortal(ctx?: RbacContext | null): boolean {
  return resolveEffectiveRole(ctx) === 'super_admin';
}

export function canManageSystemPurge(ctx?: RbacContext | null): boolean {
  return resolveEffectiveRole(ctx) === 'super_admin';
}

export function getAllowedAdminPlatforms(
  ctx?: RbacContext | null,
  availablePlatformIds: string[] = [...CORE_ADMIN_PLATFORM_IDS]
): string[] {
  const role = resolveEffectiveRole(ctx);
  if (role === 'super_admin') {
    return availablePlatformIds;
  }
  if (role === 'educator') {
    return ['sportech-education'];
  }
  if (role !== 'admin') {
    return [];
  }
  const assigned = (ctx?.assignedPlatforms || []).map((p) => String(p || '').trim()).filter(Boolean);
  // Task 7.2 (S1-06): no assigned platform means no platform.
  if (assigned.length === 0) {
    return [];
  }
  if (assigned.includes('all')) {
    return availablePlatformIds;
  }
  const filtered = availablePlatformIds.filter((id) => assigned.includes(id));
  if (filtered.length > 0) return filtered;
  return [assigned[0]];
}

export function hasPlatformAdminAccess(ctx?: RbacContext | null, platformId?: string | null): boolean {
  const role = resolveEffectiveRole(ctx);
  if (role === 'super_admin') return true;
  if (role !== 'admin' || !platformId) return false;
  const assigned = (ctx?.assignedPlatforms || []).map((p) => String(p || '').trim()).filter(Boolean);
  if (assigned.includes('all')) return true;
  // Task 7.2 (S1-06): an admin with no assigned platform has no platform.
  return assigned.includes(platformId);
}

export function getAllowedEducationAcademies(ctx?: RbacContext | null): ServiceId[] {
  const role = resolveEffectiveRole(ctx);
  if (role === 'super_admin') {
    return [...EDUCATION_ACADEMY_IDS];
  }
  if (role === 'admin') {
    if (!hasPlatformAdminAccess(ctx, 'sportech-education')) return [];
    const assigned = (ctx?.assignedServices || []).filter(Boolean);
    if (assigned.length === 0 || assigned.includes('all')) {
      return [...EDUCATION_ACADEMY_IDS];
    }
    const valid = assigned.filter((s): s is ServiceId =>
      EDUCATION_ACADEMY_IDS.includes(s as ServiceId)
    );
    return valid.length > 0 ? valid : [];
  }
  if (role === 'educator') {
    const raw =
      ctx?.educatorAssignedServices && ctx.educatorAssignedServices.length > 0
        ? ctx.educatorAssignedServices
        : ctx?.assignedServices || [];
    if (raw.includes('all')) return [...EDUCATION_ACADEMY_IDS];
    const valid = raw.filter((s): s is ServiceId =>
      EDUCATION_ACADEMY_IDS.includes(s as ServiceId)
    );
    return valid;
  }
  return [];
}

export function hasAcademyAdminAccess(ctx?: RbacContext | null, serviceId?: ServiceId | 'all' | null): boolean {
  const role = resolveEffectiveRole(ctx);
  if (role === 'super_admin') return true;
  if (role !== 'admin') return false;
  if (!hasPlatformAdminAccess(ctx, 'sportech-education')) return false;
  const allowed = getAllowedEducationAcademies(ctx);
  if (serviceId === 'all' || !serviceId) {
    return allowed.length === EDUCATION_ACADEMY_IDS.length;
  }
  return allowed.includes(serviceId);
}

export function hasEducatorServiceAccess(ctx?: RbacContext | null, serviceId?: ServiceId | null): boolean {
  const role = resolveEffectiveRole(ctx);
  if (role === 'super_admin') return true;
  if (role === 'admin') return hasAcademyAdminAccess(ctx, serviceId || undefined);
  if (role !== 'educator' || !serviceId) return false;
  const allowed = getAllowedEducationAcademies(ctx);
  return allowed.includes(serviceId);
}

export function hasEducatorCourseAccess(
  ctx?: RbacContext | null,
  course?: { serviceId?: ServiceId | null; instructorId?: string | null; instructorEmail?: string | null } | null
): boolean {
  const role = resolveEffectiveRole(ctx);
  if (role === 'super_admin') return true;
  if (role === 'admin') return hasAcademyAdminAccess(ctx, course?.serviceId || undefined);
  if (role !== 'educator' || !course) return false;
  if (ctx?.uid && course.instructorId && course.instructorId === ctx.uid) return true;
  if (
    ctx?.email &&
    course.instructorEmail &&
    course.instructorEmail.trim().toLowerCase() === ctx.email.trim().toLowerCase()
  ) {
    return true;
  }
  return hasEducatorServiceAccess(ctx, course.serviceId || undefined);
}

export interface EducatorAssignmentIdentity {
  uid?: string | null;
  educatorRecordId?: string | null;
  email?: string | null;
  displayName?: string | null;
}

export interface CourseInstructorTarget {
  instructorId?: string | null;
  instructorEmail?: string | null;
  instructorName?: string | null;
}

export function isInstructorAssignedTarget(
  identity: EducatorAssignmentIdentity | null | undefined,
  target: CourseInstructorTarget | null | undefined
): boolean {
  if (!identity || !target) return false;

  const uid = (identity.uid || '').trim();
  const educatorRecordId = (identity.educatorRecordId || '').trim();
  const emailLower = (identity.email || '').trim().toLowerCase();
  const nameLower = (identity.displayName || '').trim().toLowerCase();

  const targetId = (target.instructorId || '').trim();
  const targetEmailLower = (target.instructorEmail || '').trim().toLowerCase();
  const targetNameLower = (target.instructorName || '').trim().toLowerCase();

  if (targetId && ((uid && targetId === uid) || (educatorRecordId && targetId === educatorRecordId))) {
    return true;
  }
  if (targetEmailLower && emailLower && targetEmailLower === emailLower) {
    return true;
  }
  // Safe legacy fallback: only match by name when neither ID nor email is bound on the course/unit
  if (!targetId && !targetEmailLower && targetNameLower && nameLower) {
    return targetNameLower === nameLower;
  }
  return false;
}

export function getEducatorCourseAssignmentRole(
  identity: EducatorAssignmentIdentity | null | undefined,
  course: CourseInstructorTarget | null | undefined,
  units: CourseInstructorTarget[] = []
): 'lead' | 'unit' | null {
  if (isInstructorAssignedTarget(identity, course)) {
    return 'lead';
  }
  if (units.some((u) => isInstructorAssignedTarget(identity, u))) {
    return 'unit';
  }
  return null;
}

export function isCourseAssignedToEducator(
  identity: EducatorAssignmentIdentity | null | undefined,
  course: CourseInstructorTarget | null | undefined,
  units: CourseInstructorTarget[] = []
): boolean {
  return getEducatorCourseAssignmentRole(identity, course, units) !== null;
}

export function hasPermission(
  ctx: RbacContext | null | undefined,
  action: PermissionAction,
  resource?: { platformId?: string; serviceId?: ServiceId; ownerUid?: string }
): boolean {
  const role = resolveEffectiveRole(ctx);
  const row = ROLE_PERMISSION_MATRIX.find((r) => r.role === role);
  if (!row || !row.permissions.includes(action)) {
    return false;
  }

  if (role === 'super_admin') return true;

  if (action === 'view_own_learning_records' || action === 'view_own_orders') {
    if (resource?.ownerUid && ctx?.uid && resource.ownerUid !== ctx.uid) {
      return false;
    }
  }

  if (role === 'admin') {
    if (action === 'manage_innovations_cms') {
      return (
        hasPlatformAdminAccess(ctx, 'sportech-innovations') ||
        hasPlatformAdminAccess(ctx, 'sportech-education')
      );
    }
    if (action === 'manage_podcast_cms') {
      return hasPlatformAdminAccess(ctx, 'sportech-podcast');
    }
    if (action === 'manage_shop_catalog_and_orders') {
      return hasPlatformAdminAccess(ctx, 'sportech-shop');
    }
    if (
      action === 'manage_education_catalog' ||
      action === 'approve_materials_and_grades' ||
      action === 'manage_educators'
    ) {
      return resource?.serviceId
        ? hasAcademyAdminAccess(ctx, resource.serviceId)
        : hasPlatformAdminAccess(ctx, 'sportech-education');
    }
  }

  if (role === 'educator') {
    if (
      (action === 'manage_educator_materials' ||
        action === 'stage_grades' ||
        action === 'host_live_lecture') &&
      resource?.serviceId
    ) {
      return hasEducatorServiceAccess(ctx, resource.serviceId);
    }
  }

  if (resource?.platformId && role === 'admin') {
    return hasPlatformAdminAccess(ctx, resource.platformId);
  }

  return true;
}

/**
 * Throws a structured authorization error when frontend-supplied userId does not match authenticated user.
 */
export function assertAuthenticatedUidMatch(
  authenticatedUid: string | null | undefined,
  targetUid: string | null | undefined,
  operationLabel = 'this operation'
): string {
  const authUid = String(authenticatedUid || '').trim();
  if (!authUid) {
    const err = new Error(`Authentication required to perform ${operationLabel}.`);
    (err as any).code = 'auth/unauthenticated';
    throw err;
  }
  const claimedUid = String(targetUid || '').trim();
  if (claimedUid && claimedUid !== authUid) {
    const err = new Error(`Access denied: cannot act on behalf of another user for ${operationLabel}.`);
    (err as any).code = 'permission-denied';
    throw err;
  }
  return authUid;
}

const IMMUTABLE_SELF_PROFILE_FIELDS = new Set<string>([
  'uid',
  'email',
  'role',
  'adminTier',
  'status',
  'assignedPlatforms',
  'assignedServices',
  'adminService',
  'createdByAdmin',
  'emailVerified',
  'initialPassword',
  'createdAt',
  'trialStartedAt',
  'trialEndsAt',
]);

/**
 * Strips privileged/immutable identity fields from self-service profile updates so learners/educators
 * cannot inject role, adminTier, status, assignedPlatforms, or assignedServices client-side.
 */
export function sanitizeProfileSelfUpdate(
  updates: Partial<UserProfile> | Record<string, unknown>
): Partial<UserProfile> {
  const sanitized: Record<string, unknown> = {};
  if (!updates || typeof updates !== 'object') {
    return sanitized as Partial<UserProfile>;
  }
  for (const [key, value] of Object.entries(updates)) {
    if (IMMUTABLE_SELF_PROFILE_FIELDS.has(key)) continue;
    if (value === undefined) continue;
    sanitized[key] = value;
  }
  return sanitized as Partial<UserProfile>;
}
