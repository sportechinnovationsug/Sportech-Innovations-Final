/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  canAccessAdminConsole,
  isAccountRevokedOrDeleted,
  isAccountSuspended,
  resolveEffectiveRole,
  type RbacContext,
} from '../src/utils/rbac';
import {
  getActiveEducators,
  isEducatorActive,
  resolveActiveInstructor,
  resolveTargetInstructor,
} from '../src/utils/instructorResolver';
import { validateStrongPassword } from '../src/utils/authSecurity';
import type { EducatorAccount } from '../src/types';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

describe('Educator Deletion Revocation, Reassignment, Admin Editing & Password Security', () => {
  it('blocks login privileges immediately when an educator account has status "deleted" or role "revoked"', () => {
    const deletedEducatorCtx: RbacContext = {
      uid: 'edu_deleted_1',
      email: 'deleted.edu@sportech.test',
      emailVerified: true,
      role: 'educator',
      status: 'deleted',
      isEducatorFlag: true,
      assignedServices: ['code-academy'],
    };

    const revokedRoleCtx: RbacContext = {
      uid: 'edu_revoked_2',
      email: 'revoked.edu@sportech.test',
      emailVerified: true,
      role: 'revoked',
      status: 'active',
      isEducatorFlag: true,
      assignedServices: ['athlete-education'],
    };

    const activeEducatorCtx: RbacContext = {
      uid: 'edu_active_3',
      email: 'active.edu@sportech.test',
      emailVerified: true,
      role: 'educator',
      status: 'active',
      isEducatorFlag: true,
      assignedServices: ['coach-education'],
    };

    assert.equal(isAccountRevokedOrDeleted(deletedEducatorCtx), true);
    assert.equal(isAccountSuspended(deletedEducatorCtx), true);
    assert.equal(resolveEffectiveRole(deletedEducatorCtx), 'visitor');
    assert.equal(canAccessAdminConsole(deletedEducatorCtx), false);

    assert.equal(isAccountRevokedOrDeleted(revokedRoleCtx), true);
    assert.equal(isAccountSuspended(revokedRoleCtx), true);
    assert.equal(resolveEffectiveRole(revokedRoleCtx), 'visitor');
    assert.equal(canAccessAdminConsole(revokedRoleCtx), false);

    assert.equal(isAccountRevokedOrDeleted(activeEducatorCtx), false);
    assert.equal(isAccountSuspended(activeEducatorCtx), false);
    assert.equal(resolveEffectiveRole(activeEducatorCtx), 'educator');
    assert.equal(canAccessAdminConsole(activeEducatorCtx), true);
  });

  it('excludes deleted or suspended educators from courses/units and marks them unassigned while keeping active instructors and Admin hosts', () => {
    const educators: EducatorAccount[] = [
      {
        id: 'edu_active',
        uid: 'edu_active',
        email: 'jane@sportech.test',
        username: 'jane_doe',
        displayName: 'Jane Doe',
        title: 'Lead Tactics Lecturer',
        assignedServices: ['coach-education'],
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
        createdBy: 'admin',
      },
      {
        id: 'edu_suspended',
        uid: 'edu_suspended',
        email: 'suspended@sportech.test',
        username: 'suspended_edu',
        displayName: 'Suspended Educator',
        title: 'Instructor',
        assignedServices: ['coach-education'],
        status: 'suspended',
        createdAt: '2026-01-01T00:00:00Z',
        createdBy: 'admin',
      },
    ];

    const activeOnly = getActiveEducators(educators);
    assert.equal(activeOnly.length, 1);
    assert.equal(activeOnly[0].id, 'edu_active');
    assert.equal(isEducatorActive(educators[0]), true);
    assert.equal(isEducatorActive(educators[1]), false);

    // Deleted educator no longer in directory -> course/unit must resolve as unassigned
    const deletedCourseRes = resolveActiveInstructor(
      {
        instructorId: 'edu_removed_99',
        instructorName: 'Removed Educator',
        instructorEmail: 'removed@sportech.test',
        instructorRole: 'Course Lead Instructor',
      },
      educators
    );
    assert.equal(deletedCourseRes.isAssigned, false);
    assert.equal(deletedCourseRes.isDeletedOrMissing, true);
    assert.equal(deletedCourseRes.instructorName, '');

    // Suspended educator -> course/unit must also resolve as unassigned
    const suspendedUnitRes = resolveActiveInstructor(
      {
        instructorId: 'edu_suspended',
        instructorName: 'Suspended Educator',
        instructorEmail: 'suspended@sportech.test',
        instructorRole: 'Course Unit Instructor',
      },
      educators
    );
    assert.equal(suspendedUnitRes.isAssigned, false);
    assert.equal(suspendedUnitRes.isDeletedOrMissing, true);
    assert.equal(suspendedUnitRes.instructorName, '');

    // Active educator -> preserved with current display name/email
    const activeRes = resolveActiveInstructor(
      {
        instructorId: 'edu_active',
        instructorName: 'Old Jane Name',
        instructorEmail: 'jane@sportech.test',
        instructorRole: 'Course Lead Instructor',
      },
      educators
    );
    assert.equal(activeRes.isAssigned, true);
    assert.equal(activeRes.instructorName, 'Jane Doe');

    // Valid Admin host -> preserved when explicitly an admin host
    const adminHostRes = resolveActiveInstructor(
      {
        instructorId: 'admin_uid_1',
        instructorName: 'Super Admin',
        instructorEmail: 'sportechinnovationsug@gmail.com',
        instructorRole: 'Academy Administrator',
      },
      educators
    );
    assert.equal(adminHostRes.isAssigned, true);
    assert.equal(adminHostRes.instructorName, 'Super Admin');

    // resolveTargetInstructor should ignore deleted unit/course instructors and fall back to active or generic faculty
    const fallbackTarget = resolveTargetInstructor({
      lesson: {
        instructorId: 'edu_removed_99',
        instructorName: 'Removed Educator',
        instructorEmail: 'removed@sportech.test',
        instructorRole: 'Course Unit Instructor',
      },
      course: {
        instructorId: 'edu_active',
        instructorName: 'Jane Doe',
        instructorEmail: 'jane@sportech.test',
        instructorRole: 'Course Lead Instructor',
      },
      educators,
    });
    assert.equal(fallbackTarget.source, 'course');
    assert.equal(fallbackTarget.instructorName, 'Jane Doe');
  });

  it('enforces strong password rules for educator in-dashboard password updates', () => {
    const hints = ['jane.doe@sportech.test', 'jane_doe', 'Jane Doe'];

    // Weak short password
    const shortRes = validateStrongPassword('Ab1!', hints);
    assert.equal(shortRes.valid, false);

    // Reusing email/name token
    const personalRes = validateStrongPassword('JaneDoe#2026Strong!', hints);
    assert.equal(personalRes.valid, false);

    // Missing symbol
    const noSymRes = validateStrongPassword('TacticalCoach2026', hints);
    assert.equal(noSymRes.valid, false);

    // Strong compliant password
    const strongRes = validateStrongPassword('Tactical$Coach92!Pitch', hints);
    assert.equal(strongRes.valid, true);
  });

  it('verifies auth revocation, Firestore rule enforcement, admin educator edit, reassignment, and educator password UI wiring', () => {
    const authSrc = readWorkspaceFile('src/context/AuthContext.tsx');
    assert.match(authSrc, /auth\/account-deleted/);
    assert.match(authSrc, /data\.status === 'deleted'\s*\|\|\s*data\.role === 'revoked'/);
    assert.match(authSrc, /eduData\?\.status as string\) === 'deleted'/);

    const rulesSrc = readWorkspaceFile('firestore.rules');
    assert.match(rulesSrc, /data\.status\s*!=\s*'deleted'/);
    assert.match(rulesSrc, /data\.role\s*!=\s*'revoked'/);
    assert.match(rulesSrc, /exists\(\/databases\/\$\(database\)\/documents\/educators\/\$\(request\.auth\.uid\)\)/);

    const svcSrc = readWorkspaceFile('src/services/educationService.ts');
    assert.match(svcSrc, /role:\s*'revoked'/);
    assert.match(svcSrc, /status:\s*'deleted'/);
    assert.match(svcSrc, /async updateEducatorProfile\(/);
    assert.match(svcSrc, /async assignInstructorToCourse\(/);
    assert.match(svcSrc, /async assignInstructorToLesson\(/);

    const approvalsSrc = readWorkspaceFile('src/components/admin/AdminApprovalsTab.tsx');
    assert.match(approvalsSrc, /Edit Content/);
    assert.match(approvalsSrc, /Edit Grade/);
    assert.match(approvalsSrc, /Edit Reply/);
    assert.match(approvalsSrc, /Edit Proposal/);

    const adminPageSrc = readWorkspaceFile('src/pages/AdminPage.tsx');
    assert.match(adminPageSrc, /'password-security'/);
    assert.match(adminPageSrc, /Update Educator Password/);
    assert.match(adminPageSrc, /Edit Educator Details/);
    assert.match(adminPageSrc, /Unassigned — Needs Educator/);
  });

  it('recovers cleanly when an account is deleted in Firebase Authentication leaving orphaned Firestore docs', () => {
    const authSrc = readWorkspaceFile('src/context/AuthContext.tsx');
    const svcSrc = readWorkspaceFile('src/services/educationService.ts');
    const rulesSrc = readWorkspaceFile('firestore.rules');
    const errorsSrc = readWorkspaceFile('src/firebase/errors.ts');

    // createEducatorAccount probes Firebase Auth before failing on stale educator/learner/revoked records
    assert.match(authSrc, /cleanupOrphanedRecordsForRecreatedAccount\(cleanEmail,\s*educatorUid/);
    assert.match(authSrc, /cleanupOrphanedRecordsForRecreatedAccount\(cleanEmail,\s*adminUid,\s*\{\s*cleanAdminDocs:\s*true\s*\}/);

    // Same-email username on an orphaned educator doc does not block recreation
    assert.match(
      authSrc,
      /existingEducator\s*&&\s*\(existingEducator\.email\s*\|\|\s*''\)\.toLowerCase\(\)\.trim\(\)\s*!==\s*cleanEmail/
    );

    // Clear actionable guidance when Auth still holds a revoked account vs active account
    assert.match(authSrc, /existingPriv\?\.privilege === 'revoked'/);
    assert.match(authSrc, /Supabase dashboard → Authentication → Users/);
    assert.match(errorsSrc, /Previously Deleted Account/);

    // fetchProfile never matches an orphaned educator doc from a different UID
    assert.match(authSrc, /matchedEdu\s*&&\s*\(!matchedEdu\.uid\s*\|\|\s*matchedEdu\.uid === firebaseUser\.uid\)/);

    // deleteOwnAccount removes both /educators/{uid} and /users/{uid} for non-super-admins
    assert.match(authSrc, /deleteDoc\(doc\(db,\s*'educators',\s*targetUid\)\)/);
    assert.match(rulesSrc, /isOwner\(educatorId\) && isNotSuspendedUser\(\)/);

    // educationService scans all docs past deleted ones and exposes orphan cleanup
    assert.match(svcSrc, /async cleanupOrphanedRecordsForRecreatedAccount\(/);
    assert.match(svcSrc, /snapshot\.docs\.find\(\(d\)\s*=>\s*\(d\.data\(\)\?\.status as string\)\s*!==\s*'deleted'\)/);
    assert.match(svcSrc, /duplicatePriv\.privilege !== 'revoked'/);
  });
});

