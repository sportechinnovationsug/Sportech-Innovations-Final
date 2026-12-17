/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  UPLOAD_MAX_BYTES,
  isBlockedDangerousFilename,
  detectBinaryMagicMime,
  validateBinaryUploadBytes,
  sanitizeSvgMarkupStrict,
  isSafeMediaUrl,
} from '../src/utils/fileSecurity';
import { resolveAppCheckSiteKey } from '../src/firebase/config';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

function bytesFromAsciiAndHex(textPrefix: string, extra: number[] = []): Uint8Array {
  const arr = Array.from(textPrefix).map((c) => c.charCodeAt(0));
  return new Uint8Array([...arr, ...extra]);
}

describe('A. File Upload Binary Magic-Byte & Sanitization Security', () => {
  it('accepts authentic binary headers for PNG, JPEG, WebP, GIF, PDF, DOCX/ZIP, MP4, WebM, and MP3', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const webp = bytesFromAsciiAndHex('RIFF\x24\x00\x00\x00WEBP');
    const gif = bytesFromAsciiAndHex('GIF89a\x01\x00');
    const pdf = bytesFromAsciiAndHex('%PDF-1.7\n');
    const zipDocx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);
    const mp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86]);
    const mp3 = bytesFromAsciiAndHex('ID3\x04\x00\x00');

    assert.equal(validateBinaryUploadBytes(png, 'kit.png', 'image').valid, true);
    assert.equal(validateBinaryUploadBytes(jpg, 'photo.jpg', 'image').valid, true);
    assert.equal(validateBinaryUploadBytes(webp, 'banner.webp', 'image').valid, true);
    assert.equal(validateBinaryUploadBytes(gif, 'anim.gif', 'image').valid, true);
    assert.equal(validateBinaryUploadBytes(pdf, 'syllabus.pdf', 'document').valid, true);
    assert.equal(validateBinaryUploadBytes(zipDocx, 'assignment.docx', 'document').valid, true);
    assert.equal(validateBinaryUploadBytes(mp4, 'highlight.mp4', 'video').valid, true);
    assert.equal(validateBinaryUploadBytes(webm, 'clip.webm', 'video').valid, true);
    assert.equal(validateBinaryUploadBytes(mp3, 'podcast.mp3', 'audio').valid, true);
  });

  it('rejects disguised executables (MZ/PE, ELF, Mach-O, shell shebang) regardless of extension', () => {
    const mzExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const elfBin = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01]);
    const machO = new Uint8Array([0xcf, 0xfa, 0xed, 0xfe, 0x07, 0x00]);
    const shebang = bytesFromAsciiAndHex('#!/bin/bash\nrm -rf /');

    assert.equal(detectBinaryMagicMime(mzExe).category, 'dangerous');
    assert.equal(detectBinaryMagicMime(elfBin).category, 'dangerous');
    assert.equal(detectBinaryMagicMime(machO).category, 'dangerous');
    assert.equal(detectBinaryMagicMime(shebang).category, 'dangerous');

    // Disguised as safe extensions
    assert.equal(validateBinaryUploadBytes(mzExe, 'notes.pdf', 'document').valid, false);
    assert.equal(validateBinaryUploadBytes(mzExe, 'avatar.png', 'image').valid, false);
    assert.equal(validateBinaryUploadBytes(elfBin, 'drill.mp4', 'video').valid, false);
    assert.equal(validateBinaryUploadBytes(machO, 'voice.mp3', 'audio').valid, false);
    assert.equal(validateBinaryUploadBytes(shebang, 'roster.csv', 'document').valid, false);
  });

  it('rejects HTML/XSS or PHP payloads disguised as plain text/PDF/image files', () => {
    const htmlXss = bytesFromAsciiAndHex('<!DOCTYPE html><html><script>alert(1)</script></html>');
    const phpPayload = bytesFromAsciiAndHex('<?php echo shell_exec($_GET["c"]); ?>');

    assert.equal(validateBinaryUploadBytes(htmlXss, 'readme.txt', 'document').valid, false);
    assert.equal(validateBinaryUploadBytes(htmlXss, 'logo.jpg', 'image').valid, false);
    assert.equal(validateBinaryUploadBytes(phpPayload, 'sheet.csv', 'document').valid, false);
  });

  it('blocks dangerous filenames, path traversal, double extensions, and oversized uploads', () => {
    assert.equal(isBlockedDangerousFilename('payload.exe').blocked, true);
    assert.equal(isBlockedDangerousFilename('launcher.bat').blocked, true);
    assert.equal(isBlockedDangerousFilename('widget.html').blocked, true);
    assert.equal(isBlockedDangerousFilename('module.js').blocked, true);
    assert.equal(isBlockedDangerousFilename('report.exe.pdf').blocked, true);
    assert.equal(isBlockedDangerousFilename('../../etc/passwd').blocked, true);
    assert.equal(isBlockedDangerousFilename('valid-handbook.pdf').blocked, false);

    const tinyPdf = bytesFromAsciiAndHex('%PDF-1.7\n');
    assert.equal(
      validateBinaryUploadBytes(tinyPdf, 'huge.pdf', 'document', UPLOAD_MAX_BYTES.document, UPLOAD_MAX_BYTES.document + 1).valid,
      false
    );
    assert.equal(validateBinaryUploadBytes(new Uint8Array(0), 'empty.pdf', 'document').valid, false);
  });

  it('strictly strips active XSS/XXE vectors from SVG logos and validates media URLs', () => {
    const dirtySvg =
      '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg onload="alert(1)"><script>fetch("//evil")</script><foreignObject><div>x</div></foreignObject><iframe src="https://evil"></iframe><a xlink:href="javascript:alert(2)"><rect width="10" height="10" /></a></svg>';
    const cleaned = sanitizeSvgMarkupStrict(dirtySvg);

    assert.equal(cleaned.includes('<script'), false);
    assert.equal(cleaned.includes('<foreignObject'), false);
    assert.equal(cleaned.includes('<iframe'), false);
    assert.equal(cleaned.includes('<!DOCTYPE'), false);
    assert.equal(cleaned.includes('<!ENTITY'), false);
    assert.equal(/\bonload\s*=/i.test(cleaned), false);
    assert.equal(/javascript:/i.test(cleaned), false);
    assert.equal(cleaned.includes('<svg'), true);

    assert.equal(isSafeMediaUrl('https://cdn.sportech.ug/photo.jpg'), true);
    assert.equal(isSafeMediaUrl('/images/kit.png'), true);
    assert.equal(isSafeMediaUrl('http://insecure.example.com/a.jpg'), false);
    assert.equal(isSafeMediaUrl('//protocol-relative.example.com/a.jpg'), false);
    assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeMediaUrl('data:text/html,<script>alert(1)</script>'), false);
  });
});

describe('B. Firestore Security Rules Hardening & Coverage', () => {
  const rules = readWorkspaceFile('firestore.rules');

  it('contains an explicit default-deny catch-all rule and zero blanket public/authenticated write rules', () => {
    assert.match(rules, /match \s*\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
    assert.equal(/allow read, write:\s*if true\s*;/.test(rules), false);
    assert.equal(/allow write:\s*if isSignedIn\(\)\s*;/.test(rules), false);
    assert.equal(/allow read, write:\s*if isSignedIn\(\)\s*;/.test(rules), false);
  });

  it('defines hardened rules for every Firestore collection used in the application', () => {
    const requiredCollections = [
      'users',
      'educators',
      'admins',
      'admin_credentials',
      'services',
      'test',
      'sports',
      'categories',
      'courses',
      'learning_materials',
      'submissions',
      'enrolments',
      'progress',
      'enquiries',
      'course_interactions',
      'course_suggestions',
      'partner_logos',
      'sport_logos',
      'live_sessions',
      'site_content',
      'site_branding',
      'error_reports',
      'sportech_talks',
      'sportech_talk_showcase',
      'certificates',
      'transcripts',
      'innovations_nav',
      'innovations_services',
      'news_categories',
      'news_articles',
      'company_categories',
      'company_entries',
      'products',
      'orders',
      'pickup_locations',
    ];

    for (const col of requiredCollections) {
      assert.ok(
        new RegExp(`match\\s+/${col}/\\{[^}]+\\}`).test(rules),
        `Missing Firestore rules match block for /${col}`
      );
    }
  });

  it('enforces PII isolation for users/educators/enquiries/orders and academy scoping on submissions/enrolments', () => {
    // Educators may only read learner profiles, never admin/educator profiles
    assert.match(rules, /allow list:\s*if isEducationAdmin\(\) \|\| \(isEducator\(\) && resource\.data\.role == 'learner'\)/);
    // Submissions & enrolments list must check academy access for Educators
    assert.match(
      rules,
      /match \/submissions\/\{submissionId\}[\s\S]*?allow list:[\s\S]*?educatorHasServiceAccess\(resource\.data\.serviceId\)/
    );
    assert.match(
      rules,
      /match \/enrolments\/\{enrolmentId\}[\s\S]*?allow list:[\s\S]*?educatorHasServiceAccess\(resource\.data\.serviceId\)/
    );
    // Legacy password vault locked permanently
    assert.match(rules, /match \/admin_credentials\/\{adminId\}[\s\S]*?allow read, create, update: if false;/);
    // Enquiries isolated strictly to Active Admins & update fields protected
    assert.match(rules, /match \/enquiries\/\{enquiryId\}[\s\S]*?allow get:\s*if isActiveAdmin\(\);[\s\S]*?allow list:\s*if isActiveAdmin\(\);/);
    assert.match(rules, /match \/enquiries\/\{enquiryId\}[\s\S]*?incoming\(\)\.email == existing\(\)\.email/);
    // Orders isolated strictly to customerId owner and Shop Admins
    assert.match(rules, /match \/orders\/\{orderId\}[\s\S]*?resource\.data\.customerId == request\.auth\.uid/);
  });
});

describe('C. Firebase Storage Rules & CLI Config Integrity', () => {
  const storageRules = readWorkspaceFile('storage.rules');
  const firebaseJson = JSON.parse(readWorkspaceFile('firebase.json')) as {
    firestore?: { database?: string; rules?: string };
    storage?: { rules?: string };
  };
  const appletConfig = JSON.parse(readWorkspaceFile('firebase-applet-config.json')) as {
    projectId: string;
    firestoreDatabaseId: string;
    storageBucket: string;
  };

  it('wires firebase.json to the named Firestore database, firestore.rules, and storage.rules', () => {
    assert.equal(firebaseJson.firestore?.database, appletConfig.firestoreDatabaseId);
    assert.equal(firebaseJson.firestore?.rules, 'firestore.rules');
    assert.equal(firebaseJson.storage?.rules, 'storage.rules');
  });

  it('enforces default-deny, ownership isolation, file size caps, MIME allowlists, and anti-overwrite in storage.rules', () => {
    assert.match(storageRules, /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
    assert.match(storageRules, /match \/users\/\{userId\}\/private\/\{fileName\}[\s\S]*?request\.auth\.uid == userId[\s\S]*?resource == null[\s\S]*?allow update: if false;/);
    assert.match(storageRules, /match \/submissions\/\{courseId\}\/\{userId\}\/\{fileName\}[\s\S]*?request\.auth\.uid == userId[\s\S]*?resource == null[\s\S]*?allow update: if false;/);
    assert.match(storageRules, /request\.resource\.size <= 5 \* 1024 \* 1024/);
    assert.match(storageRules, /request\.resource\.size <= 25 \* 1024 \* 1024/);
    assert.match(storageRules, /isSafeFilename\(fileName\)/);
  });
});

describe('D. Firebase App Check & Secrets Hygiene', () => {
  it('resolves App Check site key from VITE env first with config fallback', () => {
    assert.equal(resolveAppCheckSiteKey('  env-key-123  ', 'cfg-key'), 'env-key-123');
    assert.equal(resolveAppCheckSiteKey('', '  cfg-key-456  '), 'cfg-key-456');
    assert.equal(resolveAppCheckSiteKey('', ''), '');
  });

  it('wires initializeAppCheck & ReCaptchaV3Provider in src/firebase/config.ts without exposing debug tokens in production', () => {
    const firebaseCfg = readWorkspaceFile('src/firebase/config.ts');
    assert.match(firebaseCfg, /initializeAppCheck/);
    assert.match(firebaseCfg, /ReCaptchaV3Provider/);
    assert.match(firebaseCfg, /isDevBuild && debugToken/);
    assert.match(firebaseCfg, /isTokenAutoRefreshEnabled:\s*true/);
  });

  it('contains zero firebase-admin or service account private keys anywhere in source or server files', () => {
    const serverTs = readWorkspaceFile('server.ts');
    const workerTs = readWorkspaceFile('worker.ts');
    const firebaseCfg = readWorkspaceFile('src/firebase/config.ts');

    for (const content of [serverTs, workerTs, firebaseCfg]) {
      assert.equal(content.includes('BEGIN PRIVATE KEY'), false);
      assert.equal(content.includes('firebase-admin'), false);
    }
  });
});
