/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  SUPER_ADMIN_EMAIL,
  EDUCATION_ACADEMY_IDS,
  CORE_ADMIN_PLATFORM_IDS,
  ROLE_PERMISSION_MATRIX,
  type AppRole,
  type RbacContext,
  isAccountSuspended,
  resolveEffectiveRole,
  canAccessAdminConsole,
  canManageAdminAccounts,
  canManageCompanyPortal,
  canManageSystemPurge,
  getAllowedAdminPlatforms,
  hasPlatformAdminAccess,
  getAllowedEducationAcademies,
  hasAcademyAdminAccess,
  hasEducatorServiceAccess,
  hasEducatorCourseAccess,
  hasPermission,
  assertAuthenticatedUidMatch,
  sanitizeProfileSelfUpdate,
} from '../src/utils/rbac';

import { buildServerMonitorUrl, isAllowedYouTubeHost } from '../src/utils/youtubeLiveProbe';
import { EndpointRateLimiter, sanitizeLogText, sanitizeSecurityEventPayload } from '../src/utils/serverAuthGuard';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

describe('A. Role Model Integrity (Exact 5 Roles, Default-Deny & Suspension)', () => {
  it('defines the exact 5 existing application roles without inventing extra roles', () => {
    const roles = ROLE_PERMISSION_MATRIX.map((r) => r.role);
    assert.deepEqual(roles, ['visitor', 'learner', 'educator', 'admin', 'super_admin']);
    assert.equal(roles.length, 5);
  });

  it('denies privileges by default when context is missing, unauthenticated, or suspended', () => {
    assert.equal(resolveEffectiveRole(null), 'visitor');
    assert.equal(resolveEffectiveRole(undefined), 'visitor');
    assert.equal(resolveEffectiveRole({ uid: '', role: 'admin', isAdminFlag: true }), 'visitor');

    assert.equal(canAccessAdminConsole(null), false);
    assert.equal(canManageAdminAccounts(null), false);
    assert.equal(canManageCompanyPortal(null), false);
    assert.equal(canManageSystemPurge(null), false);
    assert.deepEqual(getAllowedAdminPlatforms(null), []);
    assert.deepEqual(getAllowedEducationAcademies(null), []);

    // Even if a suspended user holds admin flags, effective role demotes to visitor
    const suspendedAdmin: RbacContext = {
      uid: 'u_suspended',
      email: 'ops@example.com',
      role: 'admin',
      status: 'suspended',
      isAdminFlag: true,
      assignedPlatforms: ['all'],
      assignedServices: ['all'],
    };
    assert.equal(isAccountSuspended(suspendedAdmin), true);
    assert.equal(resolveEffectiveRole(suspendedAdmin), 'visitor');
    assert.equal(canAccessAdminConsole(suspendedAdmin), false);
    assert.equal(hasPlatformAdminAccess(suspendedAdmin, 'sportech-education'), false);
    assert.equal(hasAcademyAdminAccess(suspendedAdmin, 'code-academy'), false);
    assert.equal(hasPermission(suspendedAdmin, 'manage_education_catalog'), false);
  });

  it('requires verified Super Admin email for super_admin privilege unless explicitly flagged', () => {
    const unverifiedSuperEmail: RbacContext = {
      uid: 'u_unverified',
      email: SUPER_ADMIN_EMAIL,
      emailVerified: false,
      role: 'learner',
    };
    assert.notEqual(resolveEffectiveRole(unverifiedSuperEmail), 'super_admin');

    const verifiedSuperAdmin: RbacContext = {
      uid: 'u_super',
      email: SUPER_ADMIN_EMAIL,
      emailVerified: true,
      role: 'admin',
      adminTier: 'super_admin',
      status: 'active',
    };
    assert.equal(resolveEffectiveRole(verifiedSuperAdmin), 'super_admin');
    assert.equal(canManageAdminAccounts(verifiedSuperAdmin), true);
    assert.equal(canManageCompanyPortal(verifiedSuperAdmin), true);
    assert.equal(canManageSystemPurge(verifiedSuperAdmin), true);
  });
});

describe('B. Scoped Admin & Educator RBAC Boundaries', () => {
  const shopOnlyAdmin: RbacContext = {
    uid: 'admin_shop_1',
    email: 'shop.admin@example.com',
    role: 'admin',
    status: 'active',
    isAdminFlag: true,
    assignedPlatforms: ['sportech-shop'],
  };

  const codeAcademyAdmin: RbacContext = {
    uid: 'admin_code_1',
    email: 'code.admin@example.com',
    role: 'admin',
    status: 'active',
    isAdminFlag: true,
    assignedPlatforms: ['sportech-education'],
    assignedServices: ['code-academy'],
  };

  const coachEducator: RbacContext = {
    uid: 'edu_1',
    email: 'coach@example.com',
    role: 'educator',
    status: 'active',
    isEducatorFlag: true,
    educatorAssignedServices: ['coach-education'],
  };

  const learner: RbacContext = {
    uid: 'learner_1',
    email: 'student@example.com',
    role: 'learner',
    status: 'active',
  };

  it('an admin with no assigned platform has no platform (task 7.2, S1-06)', () => {
    const noPlatformAdmin: RbacContext = {
      uid: 'admin_none_1',
      email: 'none.admin@example.com',
      role: 'admin',
      status: 'active',
      isAdminFlag: true,
      assignedPlatforms: [],
    };
    assert.equal(hasPlatformAdminAccess(noPlatformAdmin, 'sportech-education'), false);
    assert.equal(hasPlatformAdminAccess(noPlatformAdmin, 'sportech-shop'), false);
    assert.deepEqual(getAllowedAdminPlatforms(noPlatformAdmin), []);
  });

  it('restricts platform admins strictly to assignedPlatforms and blocks Super Admin capabilities', () => {
    assert.deepEqual(getAllowedAdminPlatforms(shopOnlyAdmin), ['sportech-shop']);
    assert.equal(hasPlatformAdminAccess(shopOnlyAdmin, 'sportech-shop'), true);
    assert.equal(hasPlatformAdminAccess(shopOnlyAdmin, 'sportech-education'), false);
    assert.equal(hasPlatformAdminAccess(shopOnlyAdmin, 'sportech-podcast'), false);
    assert.equal(hasPlatformAdminAccess(shopOnlyAdmin, 'sportech-innovations'), false);

    assert.equal(hasPermission(shopOnlyAdmin, 'manage_shop_catalog_and_orders'), true);
    assert.equal(hasPermission(shopOnlyAdmin, 'manage_education_catalog'), false);
    assert.equal(hasPermission(shopOnlyAdmin, 'manage_podcast_cms'), false);
    assert.equal(hasPermission(shopOnlyAdmin, 'manage_admin_accounts'), false);
    assert.equal(hasPermission(shopOnlyAdmin, 'manage_company_portal'), false);
    assert.equal(hasPermission(shopOnlyAdmin, 'purge_seeded_data'), false);
  });

  it('restricts Education Admins strictly to assignedServices academies', () => {
    assert.deepEqual(getAllowedEducationAcademies(codeAcademyAdmin), ['code-academy']);
    assert.equal(hasAcademyAdminAccess(codeAcademyAdmin, 'code-academy'), true);
    assert.equal(hasAcademyAdminAccess(codeAcademyAdmin, 'coach-education'), false);
    assert.equal(hasAcademyAdminAccess(codeAcademyAdmin, 'athlete-education'), false);
    assert.equal(hasAcademyAdminAccess(codeAcademyAdmin, 'referees-academy'), false);
    assert.equal(hasAcademyAdminAccess(codeAcademyAdmin, 'all'), false);

    assert.equal(
      hasPermission(codeAcademyAdmin, 'manage_education_catalog', { serviceId: 'code-academy' }),
      true
    );
    assert.equal(
      hasPermission(codeAcademyAdmin, 'manage_education_catalog', { serviceId: 'referees-academy' }),
      false
    );
  });

  it('scopes Educators to assigned academies and directly instructed courses', () => {
    assert.deepEqual(getAllowedAdminPlatforms(coachEducator), ['sportech-education']);
    assert.deepEqual(getAllowedEducationAcademies(coachEducator), ['coach-education']);
    assert.equal(hasEducatorServiceAccess(coachEducator, 'coach-education'), true);
    assert.equal(hasEducatorServiceAccess(coachEducator, 'code-academy'), false);

    assert.equal(
      hasEducatorCourseAccess(coachEducator, { serviceId: 'coach-education', instructorId: 'other_edu' }),
      true
    );
    assert.equal(
      hasEducatorCourseAccess(coachEducator, { serviceId: 'code-academy', instructorId: 'edu_1' }),
      true
    );
    assert.equal(
      hasEducatorCourseAccess(coachEducator, { serviceId: 'code-academy', instructorId: 'other_edu' }),
      false
    );

    assert.equal(hasPermission(coachEducator, 'stage_grades', { serviceId: 'coach-education' }), true);
    assert.equal(hasPermission(coachEducator, 'stage_grades', { serviceId: 'code-academy' }), false);
    assert.equal(hasPermission(coachEducator, 'approve_materials_and_grades'), false);
    assert.equal(hasPermission(coachEducator, 'manage_education_catalog'), false);
    assert.equal(hasPermission(coachEducator, 'manage_educators'), false);
  });

  it('confines Learners to self-owned actions and blocks all administrative permissions', () => {
    assert.equal(canAccessAdminConsole(learner), false);
    assert.equal(hasPermission(learner, 'view_learner_dashboard'), true);
    assert.equal(hasPermission(learner, 'enrol_course'), true);
    assert.equal(hasPermission(learner, 'place_shop_order'), true);

    assert.equal(
      hasPermission(learner, 'view_own_learning_records', { ownerUid: 'learner_1' }),
      true
    );
    assert.equal(
      hasPermission(learner, 'view_own_learning_records', { ownerUid: 'learner_2' }),
      false
    );
    assert.equal(
      hasPermission(learner, 'view_own_orders', { ownerUid: 'learner_2' }),
      false
    );

    const adminOnlyActions = [
      'manage_education_catalog',
      'approve_materials_and_grades',
      'manage_educators',
      'manage_shop_catalog_and_orders',
      'manage_podcast_cms',
      'manage_innovations_cms',
      'manage_company_portal',
      'manage_admin_accounts',
      'purge_seeded_data',
    ] as const;

    for (const action of adminOnlyActions) {
      assert.equal(hasPermission(learner, action), false, `Learner unexpectedly granted ${action}`);
    }
  });
});

describe('C. Anti-IDOR, Vertical Privilege Escalation & Profile Tampering Defenses', () => {
  it('blocks horizontal IDOR mismatches via assertAuthenticatedUidMatch', () => {
    assert.equal(assertAuthenticatedUidMatch('uid_a', 'uid_a', 'view enrolments'), 'uid_a');
    assert.equal(assertAuthenticatedUidMatch('uid_a', undefined, 'view enrolments'), 'uid_a');

    assert.throws(
      () => assertAuthenticatedUidMatch(null, 'uid_a', 'submit assessment'),
      /Authentication required/
    );

    assert.throws(
      () => assertAuthenticatedUidMatch('uid_attacker', 'uid_victim', 'view enrolments'),
      (err: any) => err?.code === 'permission-denied' && /another user/i.test(err.message)
    );
  });

  it('strips privileged and immutable identity fields in sanitizeProfileSelfUpdate', () => {
    const cleaned = sanitizeProfileSelfUpdate({
      displayName: 'Grace Namukasa',
      photoURL: 'https://cdn.example.com/avatar.png',
      uid: 'hijack_uid',
      email: 'super@evil.example',
      role: 'admin',
      adminTier: 'super_admin',
      status: 'active',
      assignedPlatforms: ['all'],
      assignedServices: ['all'],
      adminService: 'code-academy',
      createdByAdmin: true,
      emailVerified: true,
      initialPassword: 'leaked',
      createdAt: '1999-01-01',
    });

    assert.equal(cleaned.displayName, 'Grace Namukasa');
    assert.equal(cleaned.photoURL, 'https://cdn.example.com/avatar.png');
    for (const forbidden of [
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
    ]) {
      assert.equal(forbidden in cleaned, false, `Immutable field leaked: ${forbidden}`);
    }
  });

  it('covers all core admin platform and academy constants consistently', () => {
    assert.deepEqual(CORE_ADMIN_PLATFORM_IDS, [
      'sportech-innovations',
      'sportech-education',
      'sportech-podcast',
      'sportech-shop',
      'sportech-fitness',
    ]);
    assert.deepEqual(EDUCATION_ACADEMY_IDS, [
      'code-academy',
      'athlete-education',
      'coach-education',
      'referees-academy',
    ]);
  });
});

describe('D. Server & Edge Endpoint Security Guards', () => {
  it('enforces strict HTTPS-only YouTube allowlist without credentials, ports, or oversized URLs', () => {
    assert.equal(isAllowedYouTubeHost('www.youtube.com'), true);
    assert.equal(isAllowedYouTubeHost('studio.youtube.com'), true);
    assert.equal(isAllowedYouTubeHost('youtu.be'), true);
    assert.equal(isAllowedYouTubeHost('youtube.com.evil.example'), false);
    assert.equal(isAllowedYouTubeHost('169.254.169.254'), false);
    assert.equal(isAllowedYouTubeHost('127.0.0.1'), false);

    assert.equal(buildServerMonitorUrl('http://www.youtube.com/@sportech'), null);
    assert.equal(buildServerMonitorUrl('https://user:pass@www.youtube.com/@sportech'), null);
    assert.equal(buildServerMonitorUrl('https://www.youtube.com:8443/@sportech'), null);
    assert.equal(buildServerMonitorUrl('https://localhost:3000/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(buildServerMonitorUrl(`https://www.youtube.com/watch?v=${'a'.repeat(520)}`), null);

    assert.equal(
      buildServerMonitorUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    assert.equal(buildServerMonitorUrl('@SportechUG'), 'https://www.youtube.com/@SportechUG/live');
  });

  it('sanitizes control characters and newlines to block CRLF/log injection', () => {
    const clean = sanitizeLogText('Error title\r\nFAKE_LOG_ENTRY\t\x00with control\u007fchars', 200);
    assert.equal(clean.includes('\r'), false);
    assert.equal(clean.includes('\n'), false);
    assert.equal(clean.includes('\u0000'), false);
    assert.equal(clean.includes('\u007f'), false);

    const sanitizedObj = sanitizeSecurityEventPayload({
      category: 'signin\r\nFORGED',
      nested: { note: 'line1\nline2', token: 'secret_abc' },
    }) as Record<string, any>;
    assert.equal(sanitizedObj.category, 'signin FORGED');
    assert.equal(sanitizedObj.nested.note, 'line1 line2');
    assert.equal(sanitizedObj.nested.token, '[redacted]');
  });

  it('rate-limits public probe and telemetry endpoints per IP and route', () => {
    const limiter = new EndpointRateLimiter();
    const base = 1_700_000_000_000;

    for (let i = 0; i < 3; i++) {
      const ok = limiter.check({
        ip: '198.51.100.10',
        route: 'youtube-live-status',
        limit: 3,
        windowMs: 60_000,
        nowMs: base + i * 100,
      });
      assert.equal(ok.allowed, true);
    }

    const throttled = limiter.check({
      ip: '198.51.100.10',
      route: 'youtube-live-status',
      limit: 3,
      windowMs: 60_000,
      nowMs: base + 500,
    });
    assert.equal(throttled.allowed, false);
    assert.ok(throttled.retryAfterSeconds > 0);

    // Different IP remains unaffected
    const otherIp = limiter.check({
      ip: '198.51.100.11',
      route: 'youtube-live-status',
      limit: 3,
      windowMs: 60_000,
      nowMs: base + 600,
    });
    assert.equal(otherIp.allowed, true);

    // Window resets automatically
    const afterWindow = limiter.check({
      ip: '198.51.100.10',
      route: 'youtube-live-status',
      limit: 3,
      windowMs: 60_000,
      nowMs: base + 61_000,
    });
    assert.equal(afterWindow.allowed, true);
  });
});

describe('E. Backend Firestore Rules, Service UID Checks & UI Route Guards', () => {
  it('enforces default-deny, scoped admins, UID isolation, atomic orders, and draft privacy in firestore.rules', () => {
    const rules = readWorkspaceFile('firestore.rules');

    // Default deny catch-all
    assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));

    // Scoped platform and academy helpers
    assert.ok(rules.includes('function adminHasPlatform(platformId)'));
    assert.ok(rules.includes('function isEducationAdmin()'));
    assert.ok(rules.includes('function isInnovationsAdmin()'));
    assert.ok(rules.includes('function isPodcastAdmin()'));
    assert.ok(rules.includes('function isShopAdmin()'));
    assert.ok(rules.includes('function adminHasEducationService(serviceId)'));
    assert.ok(rules.includes('function educatorHasServiceAccess(serviceId)'));

    // Learning materials block unverified drafts for learners/visitors
    assert.ok(rules.includes("resource.data.publicationStatus == 'published'"));
    assert.ok(rules.includes("incoming().approvalStatus == 'pending_approval'"));

    // Enrolments & progress use deterministic UID-prefixed IDs and active enrolment verification
    assert.ok(rules.includes("enrolmentId == request.auth.uid + '_' + incoming().courseId"));
    assert.ok(rules.includes("progressId == request.auth.uid + '_' + incoming().courseId + '_' + incoming().lessonId"));

    // Shop stock decrement requires atomic existsAfter pending order belonging to caller
    assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/orders/$(incoming().lastOrderId))'));
    assert.ok(rules.includes('getAfter(/databases/$(database)/documents/orders/$(incoming().lastOrderId)).data.customerId == request.auth.uid'));
    assert.ok(rules.includes("incoming().orderStatus == 'pending'"));
  });

  it('enforces authenticated UID assertions and fail-closed mutations across client services and Admin UI', () => {
    const eduService = readWorkspaceFile('src/services/educationService.ts');
    const shopService = readWorkspaceFile('src/services/shop/shopProductsService.ts');
    const adminPage = readWorkspaceFile('src/pages/AdminPage.tsx');
    const appTsx = readWorkspaceFile('src/App.tsx');
    const authCtx = readWorkspaceFile('src/context/AuthContext.tsx');

    assert.ok(eduService.includes('assertAuthenticatedUidMatch'));
    assert.ok(eduService.includes('requireAuthUid'));
    assert.ok(eduService.includes("where('publicationStatus', '==', 'published')"));

    assert.ok(shopService.includes('assertAuthenticatedUidMatch'));
    assert.ok(shopService.includes("Administrator sign-in is required to save shop products."));
    assert.ok(shopService.indexOf('await setDoc(doc(db, PRODUCTS_COL, safeId)') < shopService.indexOf('saveProductLocally(sanitizedProduct)'));

    assert.ok(adminPage.includes('canAccessAdminConsole(rbacCtx)'));
    assert.ok(adminPage.includes('hasPlatformAdminAccess(rbacCtx'));
    assert.ok(adminPage.includes('hasAcademyAdminAccess(rbacCtx'));
    assert.ok(adminPage.includes('canManageAdminAccounts(rbacCtx)'));
    assert.ok(adminPage.includes('canManageCompanyPortal(rbacCtx)'));
    assert.ok(adminPage.includes('canManageSystemPurge(rbacCtx)'));

    assert.ok(appTsx.includes('canAccessAdminConsole(rbacCtx)'));
    assert.ok(appTsx.includes('getAllowedAdminPlatforms(rbacCtx)'));
    assert.ok(appTsx.includes('Your Learner Dashboard, enrolments, submissions, and certificates are protected.'));

    assert.ok(authCtx.includes('sanitizeProfileSelfUpdate'));
  });
});
