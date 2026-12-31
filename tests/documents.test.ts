import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { certificatePage, type DocumentExtras } from '../src/documents/certificateLayout';
import { transcriptPages } from '../src/documents/transcriptLayout';
import { PT, wrapText, type Measure, type PaperPage } from '../src/documents/shapes';
import { bakeBadge, linkedInAddress } from '../src/documents/badgeImage';
import { badgeIssuer, makeBadge, publicBadgeKey, readBadgeCertificate } from '../src/utils/openBadge';
import type { IssuedCertificate, IssuedTranscript } from '../src/types';

// A letter is a little more than half as wide as it is high.
const measure: Measure = (text, size) => text.length * size * PT * 0.58;
const extras: DocumentExtras = { measure, site: 'example.com', signers: [], logo: null, qr: 'data:image/png;base64,AAAA' };
const cert: IssuedCertificate = {
  id: 'SPT-COD-C0A1B2C-0123456789AB', verificationId: 'SPT-COD-C0A1B2C-0123456789AB', userId: 'u', recipientName: 'Nakató Ŋgũgĩ Elizabeth', courseId: 'c', courseTitle: 'ICT Diploma', serviceId: 'code-academy',
  category: 'Technology', completedUnitsCount: 114, totalUnitsCount: 114, approvedScorePercent: 82, approvedGradeLetter: 'A', cgpa: 3.91, awardClass: 'Second Class, Upper Division (Credit)', status: 'active', issuedAt: '2026-12-31T22:30:00Z', issuedBy: 'system_completion', securityFingerprint: 'x',
};
const moduleCert = { ...cert, cgpa: undefined, awardClass: undefined, moduleId: 'm', moduleTitle: 'Communication Skills', moduleCode: 'TDCH 111', moduleTerm: 'Year 1, Semester 1' };
const words = (pages: PaperPage[]) => pages.flatMap((p) => p.shapes.flatMap((s) => (s.kind === 'text' ? [s.text] : [])));
const inside = (page: PaperPage) => {
  for (const s of page.shapes) {
    if (s.kind !== 'text' || s.turn) continue;
    const w = measure(s.text, s.size, s.weight);
    const left = s.align === 'center' ? s.x - w / 2 : s.align === 'right' ? s.x - w : s.x;
    assert.ok(left >= 5 && left + w <= page.width - 4, `"${s.text}" sticks out: ${left.toFixed(1)} to ${(left + w).toFixed(1)}`);
    assert.ok(s.y > 5 && s.y < page.height - 3, `"${s.text}" at ${s.y}`);
  }
};

test('a certificate has the name with its own letters, the date in Uganda and the number', () => {
  const page = certificatePage(cert, extras);
  const all = words([page]).join(' | ');
  assert.match(all, /Nakató Ŋgũgĩ Elizabeth/);
  assert.match(all, /1 January 2027/);
  assert.match(all, /Class of the award \| Second Class, Upper Division \(Credit\) \| CGPA \| 3\.91 of 5\.00/);
  assert.doesNotMatch(all, /82|%|Grade/, 'no marks on a certificate');
  assert.match(all, /Check it at example\.com with the number SPT-COD-C0A1B2C-0123456789AB/);
  assert.match(all, /not an award or licence of a national/);
  inside(page);
});

test('the certificate of a module says that it is not the whole course, and has another colour', () => {
  const page = certificatePage(moduleCert, extras);
  assert.match(words([page]).join(' '), /Certificate of module completion.*One module of the course ICT Diploma, not the whole course/s);
  assert.match(words([page]).join(' | '), /Grade \| A(?: \||$)/);
  assert.doesNotMatch(words([page]).join(' '), /82|%|CGPA/);
  assert.match(words([certificatePage({ ...cert, cgpa: undefined, awardClass: undefined }, extras)]).join(' | '), /Parts completed \| 114 of 114/, 'without marks it shows the parts');
  const has = (p: PaperPage, color: string) => p.shapes.some((s) => s.kind === 'rect' && s.h === 194 && s.fill === color);
  assert.ok(has(page, '#245BFF'));
  assert.ok(!has(certificatePage(cert, extras), '#245BFF'));
  const pictures = (c: IssuedCertificate) => certificatePage(c, { ...extras, textures: { field: 'data:field', page: 'data:page' } }).shapes.flatMap((s) => (s.kind === 'image' ? [s.href] : []));
  assert.ok(pictures(moduleCert).includes('data:page') && !pictures(moduleCert).includes('data:field'));
  assert.ok(pictures(cert).includes('data:field') && !pictures(cert).includes('data:page'));
});

test('very long names and titles stay on the page and are never cut', () => {
  const name = 'Nabukeera Nantongo Kyomuhendo Elizabeth Margaret Namubiru Ssekandi Kiwanuka';
  const title = 'Advanced Scientific Tactical Periodisation, Youth Player Development and Performance Analysis for Regional Academy Coaches in East Africa';
  for (const c of [{ ...cert, recipientName: name, courseTitle: title }, { ...moduleCert, recipientName: name, moduleTitle: title, courseTitle: title }]) {
    const page = certificatePage(c, extras);
    inside(page);
    const all = words([page]).join(' ');
    assert.ok(all.includes(name) && all.includes(title));
  }
});

test('without a signer the certificate says that it is electronic; with signers it shows them', () => {
  assert.match(words([certificatePage(cert, extras)]).join(' '), /valid without a signature/);
  const signed = certificatePage(cert, { ...extras, signers: [{ slot: 1, fullName: 'Okello James', jobTitle: 'Director', picture: { href: 'data:,', width: 300, height: 100 } }] });
  const all = words([signed]).join(' ');
  assert.match(all, /Okello James/);
  assert.doesNotMatch(all, /valid without a signature/);
});

test('a cancelled document and a sample say so', () => {
  assert.match(words([certificatePage({ ...cert, status: 'revoked' }, extras)]).join(' '), /Cancelled, not valid/);
  assert.match(words([certificatePage(cert, { ...extras, isSample: true })]).join(' '), /Sample, not valid/);
});

test('a transcript is always one page: every module once, the GPA of each semester and the class', () => {
  const long = 'Advanced Scientific Tactical Periodisation, Youth Player Development and Performance Analysis for Regional Academy Coaches';
  for (const count of [1, 6, 19, 26, 40]) {
    const modules = Array.from({ length: count }, (_, i) => ({
      number: String(i + 1), title: i === 4 ? long : `Module title ${i + 1}`, code: `NCITM${111 + i}, NCITM${211 + i}`, term: `Year ${1 + Math.floor((i * 2) / count)}, Semester ${1 + (Math.floor((i * 4) / count) % 2)}`,
      hours: 60, percent: i % 3 ? 70 : undefined, letter: i % 3 ? 'B' : 'P', gradePoint: i % 3 ? 4 : undefined, parts: [{ number: '1.1', title: 'A part' }],
    }));
    const tr = {
      id: 'T', verificationId: 'SPT-TRN-FUL-0A1B2C3-0123456789AB', studentName: 'Nabukeera Nantongo Kyomuhendo Elizabeth Margaret Namubiru', scopeLabel: 'ICT', status: 'active', issuedAt: '2026-12-31T08:00:00Z', overallAveragePercent: 70, overallGradeLetter: 'B', cgpa: 4,
      academicStanding: 'Second Class, Upper Division (Credit)', completedUnitsTotal: 150, courses: [{ courseId: 'c', courseTitle: 'ICT Diploma', serviceId: 'code-academy', modules, terms: [{ term: 'Year 1, Semester 1', gpa: 4 }] }],
    } as unknown as IssuedTranscript;
    const pages = transcriptPages(tr, extras);
    assert.equal(pages.length, 1, `${count} modules`);
    inside(pages[0]);
    const all = words(pages);
    for (const m of modules) if (m.title !== long) assert.equal(all.filter((t) => t === m.title).length, 1, m.title);
    if (count > 4) assert.ok(all.join(' ').includes('Regional Academy Coaches'));
    assert.ok(!all.some((t) => /^\d+%/.test(t)), 'no marks of the learner');
    const rows = pages[0].shapes.flatMap((s) => (s.kind === 'text' && /^Module title/.test(s.text) ? [s] : []));
    rows.slice(1).forEach((r, i) => assert.ok(r.y - rows[i].y >= r.size * PT, 'the lines do not touch'));
    assert.ok(rows.at(-1)!.y < 211 && rows.every((r) => r.size >= 5.4), `${count}: ${rows[0].size}`);
    assert.match(all.join(' '), /Semester GPA 4\.00.*Grade B.*4\.00 of 5\.00.*Second Class, Upper Division \(Credit\)/);
  }
});

test('a long word is broken, not lost', () => {
  assert.equal(wrapText('a verylongwordwithoutanyspace b', 12, 10, 400, measure).join('').replace(/ /g, ''), 'averylongwordwithoutanyspaceb');
});

test('the digital badge is signed, has no email in it, and goes inside the picture', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const secret = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
  const row = { id: cert.id, recipient_name: 'Nakató', course_title: 'ICT Diploma', module_title: 'Communication Skills', module_code: 'TDCH 111', status: 'active', issued_at: '2026-12-31T08:00:00Z' };
  const badge = (await makeBadge(row, 'nakato@example.com', 'https://example.com', secret))!;
  const [head, body, sig] = badge.split('.');
  assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey, Buffer.from(sig, 'base64url'), new TextEncoder().encode(`${head}.${body}`)));
  const text = Buffer.from(body, 'base64url').toString();
  const data = JSON.parse(text);
  assert.doesNotMatch(text, /nakato@example/);
  assert.equal(data.iss, badgeIssuer('https://example.com').id);
  assert.equal(data.credentialSubject.achievement.name, 'Communication Skills');
  assert.equal(data.id, `https://example.com/?verify=${cert.id}`);
  const open = publicBadgeKey(secret)!;
  assert.deepEqual(Object.keys(open).sort(), ['alg', 'e', 'kty', 'n', 'use'], 'nothing of the private key is public');
  assert.equal(await makeBadge(row, undefined, 'https://example.com', undefined), null, 'no key, no badge');

  const png = new Uint8Array(33 + 12);
  const baked = bakeBadge(png, badge);
  assert.equal(new DataView(baked.buffer).getUint32(33), badge.length + 24);
  assert.ok(Buffer.from(baked).includes(`iTXtopenbadgecredential\0\0\0\0\0${badge}`));
});

test('the Worker reads the certificate with the sign-in of the learner and only their own', async () => {
  let asked = '';
  let headers: Record<string, string> = {};
  await readBadgeCertificate({ number: cert.id, uid: 'u1', authorization: 'Bearer t', supabaseUrl: 'https://x.supabase.co/', apiKey: 'k', fetcher: (async (u: string, init: RequestInit) => { asked = u; headers = init.headers as Record<string, string>; return new Response('[]'); }) as unknown as typeof fetch });
  assert.match(asked, /^https:\/\/x\.supabase\.co\/rest\/v1\/certificates\?.*user_id=eq\.u1/);
  assert.equal(headers.Authorization, 'Bearer t');
});

test('LinkedIn gets the name, the date and the address to check', () => {
  const u = new URL(linkedInAddress(moduleCert, 'https://example.com/?verify=1'));
  assert.equal(u.searchParams.get('name'), 'Communication Skills (module of ICT Diploma)');
  assert.equal(u.searchParams.get('certUrl'), 'https://example.com/?verify=1');
});

test('the browser makes no certificate or transcript itself', () => {
  const service = readFileSync('src/services/educationService.ts', 'utf8');
  assert.doesNotMatch(service, /setDoc\((certRef|trnRef)/);
  assert.match(service, /issue_course_certificate/);
  assert.match(service, /issue_transcript/);
});

test('the badge addresses of the Worker: no key says so, and nobody gets a badge without signing in', async () => {
  const { handleWorkerRequest } = await import('../worker');
  const get = (path: string, init?: RequestInit) => handleWorkerRequest(new Request(`https://example.com${path}`, init) as never, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' });
  assert.equal((await get('/api/badges/key')).status, 503);
  const make = await get('/api/badges/make', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://example.com', 'X-Sportech-Request': '1' }, body: JSON.stringify({ number: cert.id }) });
  assert.equal(make.status, 401);
});
