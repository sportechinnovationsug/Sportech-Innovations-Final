/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  classifyConsoleWarning,
  isGenuineBrowserNoise,
} from '../src/utils/runtimeMonitor';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

describe('Runtime Sign-In, Permission, Noise Filtering & Build Fixes', () => {
  it('filters Cross-Origin-Opener-Policy and window.closed messages as benign browser noise', () => {
    assert.equal(
      isGenuineBrowserNoise('Cross-Origin-Opener-Policy policy would block the window.closed call.'),
      true
    );
    assert.equal(
      classifyConsoleWarning('Cross-Origin-Opener-Policy policy would block the window.closed call.'),
      null
    );
  });

  it('prevents handled console logs for permission-denied or network fallback from spawning PERMISSION REQUIRED modals', () => {
    assert.equal(
      classifyConsoleWarning('permission-denied: Missing or insufficient permissions.', {
        fromHandledLog: true,
      }),
      null
    );
    assert.equal(
      classifyConsoleWarning('auth/popup-blocked', { fromHandledLog: true }),
      null
    );
  });

  it('still surfaces quota exhaustion and React state errors immediately even from console logs', () => {
    const quotaAlert = classifyConsoleWarning('Quota exceeded for quota metric', {
      fromHandledLog: true,
    });
    assert.ok(quotaAlert);

    const nanAlert = classifyConsoleWarning('Warning: Received `NaN` for the `value` attribute.', {
      fromHandledLog: true,
    });
    assert.ok(nanAlert);
    assert.equal(nanAlert?.title, 'Please Check Your Inputs');
  });

  it('preserves transient browser user activation in Google signInWithPopup without blocking await beforehand', () => {
    const authSrc = readWorkspaceFile('src/context/AuthContext.tsx');
    const googleFnStart = authSrc.indexOf('const signInWithGoogle');
    const googleFnEnd = authSrc.indexOf('const signInWithEmail', googleFnStart);
    assert.ok(googleFnStart > -1 && googleFnEnd > googleFnStart);
    const googleBlock = authSrc.slice(googleFnStart, googleFnEnd);

    assert.match(googleBlock, /void\s+notifyServerSecurityCheck\([^)]*\)\.catch/);
    assert.doesNotMatch(
      googleBlock.slice(0, googleBlock.indexOf('signInWithPopup')),
      /\bawait\b/
    );
  });

  it('keeps AuthModal inline handling for popup-blocked and permission-denied without duplicate modal overlays', () => {
    const modalSrc = readWorkspaceFile('src/components/AuthModal.tsx');
    const infraBlockMatch = modalSrc.match(/const INFRA_AUTH_ERROR_CODES\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
    assert.ok(infraBlockMatch);
    assert.equal(infraBlockMatch[1].includes('auth/popup-blocked'), false);
    assert.equal(infraBlockMatch[1].includes('permission-denied'), false);
    assert.match(modalSrc, /emailInputRef/);
  });

  it('skips unauthorized /educators list queries during learner sign-in and refreshes tokens after email verification', () => {
    const authSrc = readWorkspaceFile('src/context/AuthContext.tsx');
    assert.match(authSrc, /skipRemoteListIfUnauthorized:\s*true/);
    assert.match(authSrc, /profileData\.assignedServices\s*=\s*eduDocServices/);
    assert.match(authSrc, /await\s+current\.getIdToken\(true\)/);
  });

  it('uses targeted educator_usernames doc lookup and gates unfiltered learning_materials queries to admins', () => {
    const svcSrc = readWorkspaceFile('src/services/educationService.ts');
    assert.match(svcSrc, /doc\(db,\s*'educator_usernames',\s*validKey\)/);
    assert.match(svcSrc, /const\s+isAdminCaller\s*=\s*Boolean\(options\?\.isAdmin\)/);

    const adminPageSrc = readWorkspaceFile('src/pages/AdminPage.tsx');
    assert.match(adminPageSrc, /getLearningMaterials\([\s\S]*isAdmin/);
    assert.match(adminPageSrc, /syncEducatorUsernamesIndex/);

    const detailPageSrc = readWorkspaceFile('src/pages/CourseDetailPage.tsx');
    assert.match(detailPageSrc, /isAdmin:\s*hasCourseAdminPrivilege/);
  });

  it('secures /educator_usernames without list access and permits legacy user doc updates in firestore.rules', () => {
    const rulesSrc = readWorkspaceFile('firestore.rules');
    assert.match(rulesSrc, /match \/educator_usernames\/\{username\}/);
    assert.match(rulesSrc, /allow list:\s*if false;/);
    assert.match(rulesSrc, /\(!\('uid' in existing\(\)\)\s*\|\|\s*incoming\(\)\.uid == existing\(\)\.uid\)/);
  });

  it('uses explicit .ts imports in Vite Node middleware files and lazy-loads heavy page chunks in App.tsx', () => {
    const backendSecSrc = readWorkspaceFile('src/utils/backendSecurity.ts');
    const ytProbeSrc = readWorkspaceFile('src/utils/youtubeLiveProbe.ts');
    assert.match(backendSecSrc, /from\s+['"]\.\/fileSecurity\.ts['"]/);
    assert.match(ytProbeSrc, /from\s+['"]\.\/backendSecurity\.ts['"]/);

    const appSrc = readWorkspaceFile('src/App.tsx');
    assert.match(appSrc, /const AdminPage = lazy\(/);
    assert.match(appSrc, /const SportechTalksPage = lazy\(/);
    assert.match(appSrc, /<Suspense\s+fallback=/);
  });
});
