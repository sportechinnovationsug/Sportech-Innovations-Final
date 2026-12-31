/**
 * Sportech Education on the Supabase backend, exercised through the SAME
 * service functions the app calls (educationService), against a running stack.
 *
 *   SUPABASE_IT=1 npx tsx --test tests/integration/supabaseEducation.integration.test.ts
 *
 * Journey: an Education admin publishes a course with units; a learner enrols,
 * completes the units, submits an assignment, asks a question, joins a live
 * lecture and earns a certificate and transcript that the public can verify.
 * An educator grades and replies. Other learners and other services' admins
 * are kept out. Every row and account it creates is removed afterwards.
 *
 * Uses SUPABASE_IT_URL / _PUBLISHABLE_KEY / _SECRET_KEY if set (else the local stack).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { checkRequest } from '../../src/utils/modulePayment';
import type { Enrolment } from '../../src/types';

const enabled = process.env.SUPABASE_IT === '1';

function keys(): { url: string; publishable: string; secret: string } {
  if (process.env.SUPABASE_IT_URL) {
    return {
      url: process.env.SUPABASE_IT_URL,
      publishable: process.env.SUPABASE_IT_PUBLISHABLE_KEY || '',
      secret: process.env.SUPABASE_IT_SECRET_KEY || '',
    };
  }
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' });
  const status = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  return { url: status.API_URL, publishable: status.PUBLISHABLE_KEY, secret: status.SECRET_KEY };
}

function installStorage(): void {
  const make = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      setItem: (k: string, v: string) => void m.set(k, String(v)),
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
    };
  };
  const g = globalThis as Record<string, unknown>;
  if (!g.localStorage) g.localStorage = make();
  if (!g.sessionStorage) g.sessionStorage = make();
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('Sportech Education on Supabase', { skip: !enabled && 'set SUPABASE_IT=1 to run' }, async (t) => {
  const k = keys();
  process.env.VITE_BACKEND_PROVIDER = 'supabase';
  process.env.VITE_SUPABASE_URL = k.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = k.publishable;
  installStorage();

  const A = await import('../../src/backend/compat/auth');
  const { auth } = await import('../../src/backend/compat/instances');
  const { educationService: S } = await import('../../src/services/educationService');
  /** Confirms as the admin window does: by the prices of the course. */
  const confirmByCourse = async (enrolment: Enrolment) => {
    const checked = checkRequest(enrolment, (await S.getCourseById(enrolment.courseId))!, await S.getCourseLessons(enrolment.courseId));
    assert.ok(checked, 'the request can be checked');
    return S.confirmEnrolmentPayment(enrolment.id, checked);
  };
  const { createClient } = await import('@supabase/supabase-js');
  const { getSupabase: getSupabaseClient } = await import('../../src/backend/supabase/client');
  const admin = createClient(k.url, k.secret, { auth: { persistSession: false } });

  const suffix = Date.now().toString(36);
  const password = 'Education-Passw0rd!' + suffix;
  const userIds: string[] = [];
  const courseId = `it-course-${suffix}`;

  async function makeUser(label: string, role: string): Promise<{ id: string; email: string }> {
    const email = `it-edu-${label}-${suffix}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { sportech_signup: { adult: 'yes' } } });
    if (error) throw error;
    const id = data.user.id;
    userIds.push(id);
    const p = await admin.from('profiles').insert({
      id,
      app_uid: id,
      email,
      role,
      display_name: `IT ${label}`,
      email_verified: true,
    });
    if (p.error) throw p.error;
    return { id, email };
  }

  t.after(async () => {
    await A.signOut(auth).catch(() => undefined);
    // Children first, then the course; certificates/transcripts by course.
    await admin.from('certificates').delete().eq('course_id', courseId);
    // Transcripts belong to the learner, not to one course.
    for (const id of userIds) await admin.from('transcripts').delete().eq('user_id', id);
    await admin.from('live_sessions').delete().eq('course_id', courseId);
    for (const table of ['submissions', 'learning_materials', 'course_interactions', 'progress', 'enrolments']) {
      await admin.from(table).delete().eq('course_id', courseId);
    }
    await admin.from('lessons').delete().eq('course_id', courseId);
    await admin.from('courses').delete().eq('id', courseId);
    await admin.from('educator_usernames').delete().like('username', `it-edu-%`);
    for (const id of userIds) {
      await admin.from('admins').delete().eq('id', id);
      await admin.from('educators').delete().eq('id', id);
      await admin.from('notifications').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  const eduAdmin = await makeUser('admin', 'admin');
  await admin.from('admins').insert({
    id: eduAdmin.id,
    email: eduAdmin.email,
    status: 'active',
    assigned_platforms: ['sportech-education'],
    assigned_services: ['all'],
  });
  const educator = await makeUser('educator', 'educator');
  const ed = await admin.from('educators').insert({
    id: educator.id,
    uid: educator.id,
    username: `it-edu-teacher-${suffix}`,
    email: educator.email,
    display_name: 'IT Educator',
    title: 'Coach',
    assigned_services: ['code-academy'],
    status: 'active',
  });
  if (ed.error) throw ed.error;
  const learner = await makeUser('learner', 'learner');
  const other = await makeUser('other', 'learner');
  const shopAdmin = await makeUser('shop', 'admin');
  await admin.from('admins').insert({
    id: shopAdmin.id,
    email: shopAdmin.email,
    status: 'active',
    assigned_platforms: ['sportech-shop'],
  });

  const now = new Date().toISOString();
  const course = {
    id: courseId,
    title: `IT Course ${suffix}`,
    slug: courseId,
    serviceId: 'code-academy',
    category: 'Programming',
    description: 'Integration test course.',
    learningObjectives: ['Learn'],
    level: 'Beginner',
    duration: '1 week',
    prerequisites: 'None',
    deliveryMode: 'Online',
    thumbnail: '',
    publicationStatus: 'published',
    isFree: true,
    price: 0,
    instructorId: educator.id,
    instructorName: 'IT Educator',
    createdAt: now,
    updatedAt: now,
  } as never as Parameters<typeof S.saveCourse>[0];
  const lessons = [1, 2].map((n) => ({
    id: `it-lesson-${n}-${suffix}`,
    courseId,
    title: `Unit ${n}`,
    description: 'Unit',
    content: 'Content',
    contentType: 'article',
    sortOrder: n,
    estimatedDuration: '10 min',
    publicationStatus: 'published',
  })) as never as Parameters<typeof S.saveLesson>[1][];

  const signIn = async (email: string) => {
    await A.signOut(auth).catch(() => undefined);
    await A.signInWithEmailAndPassword(auth, email, password);
  };

  await t.test('Education admin publishes a course with units', async () => {
    await signIn(eduAdmin.email);
    await S.saveCourse(course);
    for (const lesson of lessons) await S.saveLesson(courseId, lesson);
    const { data } = await admin.from('lessons').select('id').eq('course_id', courseId);
    assert.equal(data?.length, 2);
  });

  await t.test('visitor sees the course and its units', async () => {
    await A.signOut(auth);
    const courses = await S.getCourses();
    assert.ok(courses.some((c) => c.id === courseId), 'course listed');
    assert.equal((await S.getCourseById(courseId))?.title, course.title);
    assert.equal((await S.getCourseLessons(courseId)).length, 2);
  });

  await t.test('learners and Shop admins cannot change courses', async () => {
    await signIn(learner.email);
    await assert.rejects(S.saveCourse({ ...course, title: 'Hacked' }));
    await signIn(shopAdmin.email);
    await assert.rejects(S.saveCourse({ ...course, title: 'Hacked by shop' }));
    const { data } = await admin.from('courses').select('title').eq('id', courseId).single();
    assert.equal(data?.title, course.title, 'title unchanged');
  });

  await t.test('learner enrols and completes both units', async () => {
    await signIn(learner.email);
    const uid = auth.currentUser!.uid;
    const res = await S.enrolLearner(uid, course);
    assert.equal(res.success, true, res.message);
    const enrolments = await S.getUserEnrolments(uid);
    assert.ok(enrolments.some((e) => e.courseId === courseId), 'enrolment visible to the learner');
    for (const lesson of lessons) await S.updateLessonProgress(uid, courseId, lesson.id, true);
    const progress = await S.getUserProgress(uid, courseId);
    const done = (Array.isArray(progress) ? progress : [progress]).flat().filter(Boolean);
    assert.ok(done.length >= 1, 'progress stored');
    const { data } = await admin.from('progress').select('id').eq('course_id', courseId).eq('user_id', uid);
    assert.equal(data?.length, 2, 'two units completed');
  });

  let materialId = '';
  let submissionId = '';
  await t.test('educator posts an assignment; learner submits; educator grades', async () => {
    await signIn(educator.email);
    materialId = `it-mat-${suffix}`;
    await S.saveLearningMaterial({
      id: materialId,
      courseId,
      lessonId: lessons[0].id,
      courseTitle: course.title,
      serviceId: 'code-academy',
      title: 'Assignment 1',
      description: 'Do it',
      type: 'assignment',
      content: 'Write something.',
      questions: [],
      totalPoints: 10,
      attachments: [],
      publicationStatus: 'draft',
      approvalStatus: 'pending_approval',
      submittedById: auth.currentUser!.uid,
      submittedByName: 'IT Educator',
      createdBy: auth.currentUser!.uid,
      createdByName: 'IT Educator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as never);

    await signIn(eduAdmin.email);
    await S.reviewLearningMaterial(materialId, 'approved', { uid: auth.currentUser!.uid, name: 'IT admin' });
    const { data: mat } = await admin.from('learning_materials').select('approval_status,publication_status').eq('id', materialId).single();
    assert.equal(mat?.approval_status, 'approved', 'admin approved the assignment');

    await signIn(learner.email);
    const materials = await S.getLearningMaterials(courseId);
    assert.ok(materials.some((m) => m.id === materialId), 'learner sees the published assignment');
    submissionId = `it-sub-${suffix}`;
    await S.saveSubmission({
      id: submissionId,
      materialId,
      materialTitle: 'Assignment 1',
      courseId,
      courseTitle: course.title,
      serviceId: 'code-academy',
      userId: auth.currentUser!.uid,
      learnerName: 'IT learner',
      learnerEmail: learner.email,
      submissionType: 'assignment',
      submittedAt: new Date().toISOString(),
      content: 'My answer',
      status: 'pending',
      maxScore: 10,
    } as never);

    await signIn(other.email);
    const theirs = await S.getSubmissions({ userId: auth.currentUser!.uid } as never).catch(() => []);
    assert.ok(!theirs.some((s) => s.id === submissionId), "another learner cannot see this learner's work");
    const { data: peek } = await createClient(k.url, k.publishable, { auth: { persistSession: false } })
      .from('submissions')
      .select('id')
      .eq('id', submissionId);
    assert.equal(peek?.length ?? 0, 0, 'visitors cannot read submissions');

    await signIn(educator.email);
    await S.gradeSubmission(submissionId, {
      score: 8,
      maxScore: 10,
      feedback: 'Good',
      gradedBy: auth.currentUser!.uid,
      gradedByName: 'IT Educator',
      gradeLetter: 'B',
    } as never);
    const { data } = await admin.from('submissions').select('status,score').eq('id', submissionId).single();
    assert.equal(data?.status, 'graded');
    assert.equal(Number(data?.score), 8);
    // The learner is told once the grade can be seen (task 7.4).
    const { data: sub } = await admin.from('submissions').select('grade_approval_status').eq('id', submissionId).single();
    const { data: told } = await admin.from('notifications').select('user_id, kind').eq('source_id', submissionId);
    const visible = sub?.grade_approval_status == null || sub?.grade_approval_status === 'approved';
    assert.equal((told ?? []).length, visible ? 1 : 0, 'learner notified only when the grade is visible');
    if (visible) assert.equal(told![0].user_id, learner.id);
  });

  await t.test('learner asks a question; educator replies; admin approves the reply', async () => {
    await signIn(learner.email);
    const interaction = await S.createCourseInteraction({
      type: 'question',
      thumbsUp: false,
      courseId,
      courseTitle: course.title,
      serviceId: 'code-academy',
      lessonId: lessons[0].id,
      lessonTitle: 'Unit 1',
      instructorName: 'IT Educator',
      instructorId: educator.id,
      studentId: auth.currentUser!.uid,
      studentName: 'IT learner',
      studentEmail: learner.email,
      message: 'How does this work?',
    } as never);
    await signIn(educator.email);
    await S.replyToCourseInteraction(interaction.id, {
      replyText: 'Like this.',
      repliedById: auth.currentUser!.uid,
      repliedByName: 'IT Educator',
      status: 'replied',
    });
    const { data: pending } = await admin.from('course_interactions').select('status,reply_approval_status').eq('id', interaction.id).single();
    assert.equal(pending?.reply_approval_status, 'pending_approval', 'educator reply waits for approval');
    assert.equal(pending?.status, 'open');
    await signIn(eduAdmin.email);
    await S.reviewCourseInteractionReply(interaction.id, 'approved', { uid: auth.currentUser!.uid, name: 'IT admin' }, 'replied');
    const { data } = await admin.from('course_interactions').select('status').eq('id', interaction.id).single();
    assert.equal(data?.status, 'replied', 'learner now sees the reply');
  });

  await t.test('live lecture: educator schedules; learner joins and chats live', async () => {
    await signIn(educator.email);
    const session = await S.saveLiveLectureSession({
      courseId,
      courseTitle: course.title,
      serviceId: 'code-academy',
      title: 'Live 1',
      description: 'Live lecture',
      instructorId: auth.currentUser!.uid,
      instructorName: 'IT Educator',
      scheduledStart: new Date(Date.now() + 3600_000).toISOString(),
      durationMinutes: 30,
      status: 'scheduled',
      streamMode: 'external_stream',
      createdBy: auth.currentUser!.uid,
    } as never);
    // The learner opens the lecture chat (one session per person, as in the app).
    await signIn(learner.email);
    const seen: string[] = [];
    const stop = S.subscribeLiveLectureMessages(session.id, (msgs: { text?: string }[]) =>
      msgs.forEach((m) => seen.push(String(m.text ?? ''))),
    );
    t.after(() => stop());
    await wait(3000);

    await S.upsertLiveLectureParticipant(session.id, {
      userId: auth.currentUser!.uid,
      userName: 'IT learner',
      role: 'learner',
      joinedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    } as never);
    await S.sendLiveLectureMessage(session.id, {
      userId: auth.currentUser!.uid,
      userName: 'IT learner',
      role: 'learner',
      type: 'chat',
      text: `hello ${suffix}`,
    } as never);
    for (let i = 0; i < 60 && !seen.includes(`hello ${suffix}`); i++) await wait(250);
    const { data: msgs } = await admin.from('live_session_messages').select('id').eq('session_id', session.id);
    assert.equal(msgs?.length, 1, 'message stored');
    const { data: parts } = await admin.from('live_session_participants').select('user_id').eq('session_id', session.id);
    assert.equal(parts?.length, 1, 'participant stored');
    assert.ok(seen.includes(`hello ${suffix}`), 'the open chat received the message live');
    stop();
  });

  let certificateId = '';
  await t.test('certificates need real progress, the account name and true course details (S1-13)', async () => {
    // A learner enrolled in the course but with no completed units is refused,
    // even when the browser claims 2 of 2 units are done.
    await signIn(other.email);
    const otherUid = auth.currentUser!.uid;
    assert.equal((await S.enrolLearner(otherUid, course)).success, true);
    await assert.rejects(
      S.issueOrGetCanonicalCertificate({
        course, userId: otherUid, recipientName: 'IT other',
        completedUnitsCount: 2, totalUnitsCount: 2, issuedBy: 'system_completion', issuedByUid: otherUid,
      }),
      'no certificate without completed units'
    );
    // One unit done is still not enough. (Unit 1 holds an assignment this
    // learner has not submitted, so unit 2 is the one they can complete.)
    await S.updateLessonProgress(otherUid, courseId, lessons[1].id, true);
    await assert.rejects(
      S.issueOrGetCanonicalCertificate({
        course, userId: otherUid, recipientName: 'IT other',
        completedUnitsCount: 2, totalUnitsCount: 2, issuedBy: 'system_completion', issuedByUid: otherUid,
      }),
      'no certificate with one of two units done'
    );
    const { data: none } = await admin.from('certificates').select('id').eq('user_id', otherUid);
    assert.equal(none?.length ?? 0, 0, 'nothing was stored');

    // The learner who completed everything cannot put someone else's name on it.
    await signIn(learner.email);
    const uid = auth.currentUser!.uid;
    await assert.rejects(
      S.issueOrGetCanonicalCertificate({
        course, userId: uid, recipientName: 'Somebody Famous',
        completedUnitsCount: 2, totalUnitsCount: 2, issuedBy: 'system_completion', issuedByUid: uid,
      }),
      'name must be the account name or email'
    );
    // Nor date it in the future.
    await assert.rejects(
      S.issueOrGetCanonicalCertificate({
        course, userId: uid, recipientName: 'IT learner', issuedAtIso: '2099-01-01T00:00:00.000Z',
        completedUnitsCount: 2, totalUnitsCount: 2, issuedBy: 'system_completion', issuedByUid: uid,
      }),
      'issue date cannot be in the future'
    );
  });

  await t.test('a unit is completed only once its assessed work is submitted (task 4.2b)', async () => {
    // Unit 1 holds the published assignment from the journey above.
    await signIn(other.email);
    const otherUid = auth.currentUser!.uid;
    await assert.rejects(
      S.updateLessonProgress(otherUid, courseId, lessons[0].id, true),
      'cannot complete a unit with an unsubmitted assignment'
    );
    const direct = await getSupabaseClient().from('progress').upsert({
      id: `${otherUid}_${courseId}_${lessons[0].id}`, user_id: otherUid, course_id: courseId,
      lesson_id: lessons[0].id, completion_status: 'completed',
    }).select();
    assert.ok(direct.error, 'a direct database write is refused too');
    // In progress is still fine.
    await S.updateLessonProgress(otherUid, courseId, lessons[0].id, false);

    // After submitting the assignment, the unit can be completed.
    await S.saveSubmission({
      id: `it-sub-other-${suffix}`, materialId, materialTitle: 'Assignment 1', courseId,
      courseTitle: course.title, serviceId: 'code-academy', userId: otherUid,
      learnerName: 'IT other', learnerEmail: other.email, submissionType: 'assignment',
      submittedAt: new Date().toISOString(), content: 'My answer', status: 'pending', maxScore: 10,
    } as never);
    await S.updateLessonProgress(otherUid, courseId, lessons[0].id, true);
    const { data } = await admin.from('progress').select('completion_status')
      .eq('id', `${otherUid}_${courseId}_${lessons[0].id}`).single();
    assert.equal(data?.completion_status, 'completed');
    await admin.from('submissions').delete().eq('id', `it-sub-other-${suffix}`);
  });

  await t.test('learner earns a certificate that anyone can verify', async () => {
    await signIn(learner.email);
    const result = await S.issueOrGetCanonicalCertificate({
      course,
      userId: auth.currentUser!.uid,
      recipientName: 'IT learner',
      completedUnitsCount: 2,
      totalUnitsCount: 2,
      approvedScorePercent: 100,
      approvedGradeLetter: 'A',
      issuedBy: 'system_completion',
      issuedByUid: auth.currentUser!.uid,
    });
    certificateId = result.certificate.id;
    assert.ok(certificateId, 'certificate issued');
    // The database filled in the details itself.
    const { data: certRow } = await admin.from('certificates')
      .select('course_title,total_units_count,completed_units_count,approved_score_percent,approved_grade_letter')
      .eq('id', certificateId).single();
    const { data: sub } = await admin.from('submissions').select('grade_approval_status').eq('id', submissionId).single();
    const gradeCounts = sub?.grade_approval_status == null || sub?.grade_approval_status === 'approved';
    assert.equal(certRow?.course_title, course.title, 'course title from the course');
    assert.equal(Number(certRow?.total_units_count), 2, 'units counted by the database');
    assert.equal(Number(certRow?.completed_units_count), 2);
    assert.equal(certRow?.approved_score_percent == null ? null : Number(certRow.approved_score_percent), gradeCounts ? 80 : null,
      'score from approved graded work');
    assert.equal(certRow?.approved_grade_letter ?? null, gradeCounts ? 'B' : null);
    const mine = await S.getUserCertificates(auth.currentUser!.uid);
    assert.ok(mine.some((c) => c.id === certificateId));

    await signIn(other.email);
    const othersView = await S.getUserCertificates(learner.id).catch(() => []);
    assert.ok(!othersView.some((c) => c.id === certificateId), "others cannot list this learner's certificates");

    await A.signOut(auth);
    const verified = await S.verifyCertificateById(certificateId);
    assert.equal(verified.status, 'valid', `public verification: ${verified.status}`);
  });

  await t.test('Education admin can revoke and reinstate; public check follows', async () => {
    await signIn(eduAdmin.email);
    await S.revokeCertificate(certificateId, { uid: auth.currentUser!.uid, name: 'IT admin' }, 'Integration test');
    await A.signOut(auth);
    assert.equal((await S.verifyCertificateById(certificateId)).status, 'revoked');
    await signIn(eduAdmin.email);
    await S.reinstateCertificate(certificateId);
    await A.signOut(auth);
    assert.equal((await S.verifyCertificateById(certificateId)).status, 'valid');
  });

  await t.test('learner gets an academic transcript that anyone can verify', async () => {
    const { buildLearnerProgressReport } = await import('../../src/utils/learnerProgressReporting');
    const { buildAcademicTranscriptDraft } = await import('../../src/utils/transcriptConfig');
    // The educator's grade counts once it is approved, so the transcript carries a real score.
    // It belongs to unit 1, as assignments uploaded in the app do.
    await admin.from('learning_materials').update({ lesson_id: lessons[0].id }).eq('id', materialId);
    await admin.from('submissions').update({ grade_approval_status: 'approved', lesson_id: lessons[0].id })
      .eq('id', submissionId);
    await signIn(learner.email);
    const uid = auth.currentUser!.uid;
    const report = buildLearnerProgressReport({
      userId: uid,
      learnerName: 'IT learner',
      learnerEmail: learner.email,
      enrolments: await S.getUserEnrolments(uid),
      coursesMap: { [courseId]: course },
      lessonsMap: { [courseId]: await S.getCourseLessons(courseId) },
      progressRecords: await S.getUserAllProgress(uid),
      materials: await S.getLearningMaterials(courseId),
      submissions: await S.getSubmissions({ userId: uid }),
    });
    const draft = buildAcademicTranscriptDraft({
      userId: uid,
      studentName: 'IT learner',
      courseReports: report.courses,
      coursesMap: { [courseId]: course },
      scopeCourseId: courseId,
    });
    assert.ok(draft, 'transcript draft built from Supabase data');

    // Task 4.2c: tampered transcripts are refused by the database.
    type Draft = NonNullable<typeof draft>;
    const tampered = (change: (d: Draft) => void): Draft => {
      const copy = JSON.parse(JSON.stringify(draft)) as Draft;
      change(copy);
      return copy;
    };
    // Inflate a unit score to 100% (and make every total agree with it).
    const inflated = tampered((d) => {
      const c = d.courses[0];
      const u = c.units[0];
      u.scorePercent = 100; u.gradeLetter = 'A'; u.gradePoint = 4;
      const graded = c.units.filter((x) => x.gradePoint !== undefined);
      c.courseGpa = Number((graded.reduce((s, x) => s + (x.gradePoint ?? 0), 0) / graded.length).toFixed(2));
      c.courseAveragePercent = Math.round(graded.reduce((s, x) => s + (x.scorePercent ?? 0), 0) / graded.length);
      c.courseGradeLetter = c.courseAveragePercent >= 85 ? 'A' : c.courseAveragePercent >= 70 ? 'B' : 'C';
      c.gradedUnitsCount = graded.length;
      c.courseStanding = c.courseGpa >= 3.6 ? 'First Class Standing' : 'Second Class Upper Standing';
      d.cgpa = c.courseGpa; d.overallAveragePercent = c.courseAveragePercent;
      d.overallGradeLetter = c.courseGradeLetter; d.gradedUnitsCount = graded.length;
      d.academicStanding = c.courseStanding;
    });
    assert.ok(draft!.courses[0].units[0].scorePercent !== undefined, 'unit 1 carries a real graded score');
    await assert.rejects(S.issueOrGetCanonicalTranscript(inflated), /graded work/, 'an inflated grade is refused');
    await assert.rejects(
      S.issueOrGetCanonicalTranscript(tampered((d) => { d.studentName = 'Somebody Famous'; })),
      /name or email/,
      "someone else's name is refused"
    );
    await assert.rejects(
      S.issueOrGetCanonicalTranscript(tampered((d) => { d.courses[0].totalUnits = 1; d.totalUnitsAcrossScope = 1; })),
      /does not match your records/,
      'a wrong unit count is refused'
    );
    const { data: noneYet } = await admin.from('transcripts').select('id').eq('user_id', uid);
    assert.equal(noneYet?.length ?? 0, 0, 'no tampered transcript was stored');

    // The genuine transcript built by the app is accepted.
    const { transcript } = await S.issueOrGetCanonicalTranscript(draft!);
    assert.ok(transcript.id);
    await A.signOut(auth);
    const verified = await S.verifyTranscriptById(transcript.id);
    assert.equal(verified.status, 'valid', `public transcript check: ${verified.status}`);
  });

  await t.test('paid course: learner request needs an admin-confirmed payment (S1-12)', async () => {
    const paidId = `${courseId}-paid`;
    const paidCourse = { ...course, id: paidId, slug: paidId, isFree: false, priceUgx: 50000 } as typeof course;
    await signIn(eduAdmin.email);
    await S.saveCourse(paidCourse);
    const paidLessons = lessons.map((l, i) => ({ ...l, id: `${l.id}-paid`, courseId: paidId, sortOrder: i + 1 }));
    for (const l of paidLessons) await S.saveLesson(paidId, l);
    t.after(async () => {
      await admin.from('enrolments').delete().eq('course_id', paidId);
      await admin.from('lessons').delete().eq('course_id', paidId);
      await admin.from('courses').delete().eq('id', paidId);
    });
    await signIn(learner.email);
    const uid = auth.currentUser!.uid;
    const enrolmentId = `${uid}_${paidId}`;
    const res = await S.enrolCourseUnitsOrFull(uid, paidCourse, {
      mode: 'selected_units',
      unitIds: [paidLessons[0].id],
      allLessons: paidLessons,
      amountUgx: 25000,
      amountUsd: 7,
      exchangeRateUgxPerUsd: 3700,
      percentagePaid: 50,
      paymentMethod: 'mobile_money',
      reference: `IT-${suffix}`,
    });
    assert.equal(res.success, true, res.message);
    let { data } = await admin.from('enrolments').select('status,access_scope,paid_amount_ugx,payment_orders').eq('id', enrolmentId).single();
    assert.equal(data?.status, 'pending_payment', 'a paid order is only a request');
    assert.equal(data?.access_scope, null, 'nothing unlocked by the request');
    assert.equal(Number(data?.paid_amount_ugx || 0), 0, 'nothing recorded as paid');
    assert.equal((data?.payment_orders as Array<{ status?: string }>).at(-1)?.status, 'requested');

    // Direct attempts to unlock it from the browser are refused by the database.
    const client = getSupabaseClient();
    const selfActivate = await client.from('enrolments')
      .update({ status: 'active', access_scope: 'full', paid_amount_ugx: 50000 }).eq('id', enrolmentId).select();
    assert.ok(selfActivate.error || (selfActivate.data || []).length === 0, 'learner cannot activate a paid course');
    const onlyStatus = await client.from('enrolments').update({ status: 'active' }).eq('id', enrolmentId).select();
    assert.ok(onlyStatus.error || (onlyStatus.data || []).length === 0, 'learner cannot turn a request into access');
    await admin.from('enrolments').delete().eq('id', enrolmentId);
    const selfInsert = await client.from('enrolments').insert({
      id: enrolmentId, user_id: uid, course_id: paidId, service_id: paidCourse.serviceId,
      status: 'active', access_scope: 'full', paid_amount_ugx: 50000,
    });
    assert.ok(selfInsert.error, 'learner cannot insert a paid enrolment as active');
    const selfInsertPending = await client.from('enrolments').insert({
      id: enrolmentId, user_id: uid, course_id: paidId, service_id: paidCourse.serviceId,
      status: 'pending_payment', access_scope: 'full', paid_amount_ugx: 50000,
    });
    assert.ok(selfInsertPending.error, 'a request cannot carry a self-declared payment');

    // Send the request again through the app, then an Education admin confirms it.
    const again = await S.enrolCourseUnitsOrFull(uid, paidCourse, {
      mode: 'selected_units', unitIds: [paidLessons[0].id], allLessons: paidLessons,
      amountUgx: 25000, amountUsd: 7, exchangeRateUgxPerUsd: 3700, percentagePaid: 50,
    });
    assert.equal(again.success, true, again.message);
    await signIn(eduAdmin.email);
    const { data: row } = await admin.from('enrolments').select('*').eq('id', enrolmentId).single();
    const pending = (await S.getAllEnrolments()).find((e) => e.id === enrolmentId);
    assert.ok(pending, `admin sees the request (${row?.status})`);
    const confirmed = await confirmByCourse(pending!);
    assert.equal(confirmed.success, true, confirmed.message);
    ({ data } = await admin.from('enrolments').select('status,access_scope,paid_amount_ugx,payment_orders').eq('id', enrolmentId).single());
    assert.equal(data?.status, 'active', 'admin confirmation unlocks the course');
    const { data: told } = await admin.from('notifications').select('user_id, kind').eq('source_id', enrolmentId);
    assert.equal((told ?? []).filter((n) => n.user_id === learner.id).length, 1, 'learner notified of the confirmed payment (task 7.4)');
    assert.equal(data?.access_scope, 'partial_units', 'only the requested unit is unlocked');
    assert.equal(Number(data?.paid_amount_ugx), 25000);
    assert.equal((data?.payment_orders as Array<{ status?: string }>).at(-1)?.status, 'paid');

    // The learner still cannot raise the paid amount afterwards.
    await signIn(learner.email);
    const raise = await getSupabaseClient().from('enrolments')
      .update({ paid_amount_ugx: 50000, access_scope: 'full' }).eq('id', enrolmentId).select();
    assert.ok(raise.error || (raise.data || []).length === 0, 'learner cannot raise the paid amount');
  });

  await t.test('paid lesson content is protected in the database (task 4.1b)', async () => {
    const lockedId = `${courseId}-locked`;
    const lockedCourse = { ...course, id: lockedId, slug: lockedId, isFree: false, priceUgx: 80000 } as typeof course;
    await signIn(eduAdmin.email);
    await S.saveCourse(lockedCourse);
    const secret = `SECRET-${suffix}`;
    const unitIds = [`${lockedId}-u1`, `${lockedId}-u2`, `${lockedId}-draft`];
    const units = unitIds.map((id, i) => ({
      ...lessons[0],
      id,
      courseId: lockedId,
      title: `Locked unit ${i + 1}`,
      sortOrder: i + 1,
      content: `${secret} unit ${i + 1}`,
      readingMaterial: `${secret} reading`,
      topics: [{ id: `t${i}`, title: `Topic ${i + 1}`, content: `${secret} topic` }],
      videos: [{ id: `v${i}`, title: 'Video', url: `https://example.test/${secret}` }],
      feePercentage: 50,
      publicationStatus: i === 2 ? 'draft' : 'published',
    })) as never as Parameters<typeof S.saveLesson>[1][];
    for (const u of units) await S.saveLesson(lockedId, u);
    const materialId = `${lockedId}-mat`;
    const mat = await admin.from('learning_materials').insert({
      id: materialId, course_id: lockedId, service_id: lockedCourse.serviceId, lesson_id: unitIds[1],
      title: 'Unit 2 notes', type: 'document', content: `${secret} material`,
      publication_status: 'published', approval_status: 'approved',
    });
    if (mat.error) throw mat.error;
    t.after(async () => {
      await admin.from('learning_materials').delete().eq('course_id', lockedId);
      await admin.from('enrolments').delete().eq('course_id', lockedId);
      await admin.from('lessons').delete().eq('course_id', lockedId);
      await admin.from('courses').delete().eq('id', lockedId);
    });
    const hasSecret = (value: unknown) => JSON.stringify(value).includes(secret);
    const directLessons = async () =>
      (await getSupabaseClient().from('lessons').select('id,content').eq('course_id', lockedId)).data || [];
    const directMaterials = async () =>
      (await getSupabaseClient().from('learning_materials').select('id').eq('course_id', lockedId)).data || [];

    // Visitor and a signed-in learner who has not paid: outline only.
    for (const who of ['visitor', 'unpaid learner']) {
      if (who === 'visitor') await A.signOut(auth);
      else await signIn(other.email);
      const outline = await S.getCourseLessons(lockedId);
      assert.deepEqual(outline.map((l) => l.title), ['Locked unit 1', 'Locked unit 2'], `${who}: outline, no draft`);
      assert.equal(outline[0].feePercentage, 50, `${who}: unit fee still shown`);
      assert.equal(outline[0].topics?.[0]?.title, 'Topic 1', `${who}: topic titles still shown`);
      assert.equal(outline[0].videos?.length, 1, `${who}: video count still shown`);
      assert.ok(!hasSecret(outline), `${who}: no lesson content`);
      assert.equal((await directLessons()).length, 0, `${who}: table read returns nothing`);
      assert.equal((await directMaterials()).length, 0, `${who}: materials hidden`);
    }

    // Pending request: still locked.
    await signIn(learner.email);
    const uid = auth.currentUser!.uid;
    const req = await S.enrolCourseUnitsOrFull(uid, lockedCourse, {
      mode: 'selected_units', unitIds: [unitIds[0]], allLessons: units.slice(0, 2),
      amountUgx: 40000, amountUsd: 11, exchangeRateUgxPerUsd: 3700, percentagePaid: 50,
    });
    assert.equal(req.success, true, req.message);
    assert.ok(!hasSecret(await S.getCourseLessons(lockedId)), 'request alone unlocks nothing');

    // Admin confirms unit 1: learner reads unit 1 only.
    await signIn(eduAdmin.email);
    const pending = (await S.getAllEnrolments()).find((e) => e.id === `${uid}_${lockedId}`);
    assert.equal((await confirmByCourse(pending!)).success, true);
    await signIn(learner.email);
    const partial = await S.getCourseLessons(lockedId);
    assert.ok(hasSecret(partial[0]), 'paid unit 1 has its content');
    assert.ok(!hasSecret(partial[1]), 'unpaid unit 2 stays locked');
    assert.deepEqual((await directLessons()).map((l) => l.id), [unitIds[0]], 'table read: only the paid unit');
    assert.equal((await directMaterials()).length, 0, 'unit 2 material still hidden');

    // Full access: everything except the draft.
    await admin.from('enrolments').update({ access_scope: 'full' }).eq('id', `${uid}_${lockedId}`);
    const full = await S.getCourseLessons(lockedId);
    assert.equal(full.length, 2);
    assert.ok(full.every(hasSecret), 'full access reads every published unit');
    assert.equal((await directMaterials()).length, 1, 'material visible with full access');

    // Educator of the academy sees everything, including the draft.
    await signIn(educator.email);
    const staffView = await S.getCourseLessons(lockedId);
    assert.equal(staffView.length, 3, 'educator sees the draft too');
    assert.ok(staffView.every(hasSecret), 'educator reads all content');
  });

  await t.test('7-day free trial opens selected paid courses only, and only for 7 days (task 4.5b)', async () => {
    const trialId = `${courseId}-trial`;
    const plainId = `${courseId}-plainpaid`;
    const secret = `TRIAL-${suffix}`;
    await signIn(eduAdmin.email);
    const trialCourse = { ...course, id: trialId, slug: trialId, isFree: false, priceUgx: 90000, includedInTrial: true } as typeof course;
    const plainCourse = { ...course, id: plainId, slug: plainId, isFree: false, priceUgx: 90000 } as typeof course;
    await S.saveCourse(trialCourse);
    await S.saveCourse(plainCourse);
    const unitsFor = (cid: string) =>
      [1, 2].map((i) => ({
        ...lessons[0],
        id: `${cid}-u${i}`,
        courseId: cid,
        title: `Unit ${i}`,
        sortOrder: i,
        content: `${secret} ${cid} unit ${i}`,
        publicationStatus: 'published',
      })) as never as Parameters<typeof S.saveLesson>[1][];
    for (const cid of [trialId, plainId]) for (const u of unitsFor(cid)) await S.saveLesson(cid, u);
    t.after(async () => {
      for (const cid of [trialId, plainId]) {
        for (const table of ['certificates', 'progress', 'enrolments', 'lessons']) {
          await admin.from(table).delete().eq('course_id', cid);
        }
        await admin.from('courses').delete().eq('id', cid);
      }
    });
    const hasSecret = (cid: string, value: unknown) => JSON.stringify(value).includes(`${secret} ${cid}`);

    // A brand-new learner (account created minutes ago) is in the trial.
    await signIn(other.email);
    const uid = auth.currentUser!.uid;
    const trial = await S.getMyFreeTrial();
    assert.equal(trial.active, true, 'new learner is in the trial');
    assert.ok(trial.courseIds.includes(trialId), 'ticked course is in the trial');
    assert.ok(!trial.courseIds.includes(plainId), 'unticked paid course is not');
    const daysLeft = (new Date(trial.endsAt!).getTime() - Date.now()) / 86_400_000;
    assert.ok(daysLeft > 6.9 && daysLeft <= 7, `trial ends 7 days after sign-up (${daysLeft.toFixed(2)})`);

    // Before sending a request, nothing opens.
    assert.ok(!hasSecret(trialId, await S.getCourseLessons(trialId)), 'no request: still locked');

    // "Start free trial" sends the usual request; the trial course opens, the other does not.
    for (const c of [trialCourse, plainCourse]) {
      const req = await S.enrolCourseUnitsOrFull(uid, c, {
        mode: 'full', unitIds: [], allLessons: unitsFor(c.id),
        amountUgx: 90000, amountUsd: 24, exchangeRateUgxPerUsd: 3700, percentagePaid: 100,
      });
      assert.equal(req.success, true, req.message);
    }
    const enr = await admin.from('enrolments').select('status').eq('id', `${uid}_${trialId}`).single();
    assert.equal(enr.data?.status, 'pending_payment', 'the request still awaits payment');
    const trialLessons = await S.getCourseLessons(trialId);
    assert.ok(trialLessons.length === 2 && trialLessons.every((l) => hasSecret(trialId, l)), 'trial course content is open');
    assert.ok(!hasSecret(plainId, await S.getCourseLessons(plainId)), 'unticked paid course stays locked');

    // Progress can be saved during the trial; not for the unticked course.
    const prog = (cid: string) =>
      getSupabaseClient().from('progress').insert({
        id: `${uid}_${cid}_${cid}-u1`, user_id: uid, course_id: cid, lesson_id: `${cid}-u1`, completion_status: 'in_progress',
      });
    assert.equal((await prog(trialId)).error, null, 'trial learner saves progress');
    assert.ok((await prog(plainId)).error, 'no progress on an unpaid, untrial course');

    // Certificates and transcripts still need payment.
    const cert = await getSupabaseClient().from('certificates').insert({
      id: `cert-${trialId}-${uid}`.slice(0, 120), user_id: uid, course_id: trialId,
      service_id: trialCourse.serviceId, student_name: 'IT other', course_title: trialCourse.title,
    });
    assert.ok(cert.error, 'no certificate during the trial');
    const tr = await getSupabaseClient().from('transcripts').insert({
      id: `tr-${trialId}-${uid}`.slice(0, 120), user_id: uid, student_name: 'IT other',
      courses: [{ courseId: trialId }],
    });
    assert.match(String(tr.error?.message), /once the course is paid/, 'no transcript during the trial');

    // Day 8 (local stack only: move the sign-up date back 8 days).
    if (!process.env.SUPABASE_IT_URL) {
      execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-q', '-c',
        `update auth.users set created_at = now() - interval '8 days' where id = '${other.id}'`]);
      const after = await S.getMyFreeTrial();
      assert.equal(after.active, false, 'trial over on day 8');
      assert.deepEqual(after.courseIds, [], 'no trial courses after day 7');
      assert.ok(!hasSecret(trialId, await S.getCourseLessons(trialId)), 'content locks again on day 8');
      const kept = await admin.from('progress').select('id').eq('course_id', trialId).eq('user_id', uid);
      assert.equal(kept.data?.length, 1, 'progress is kept');
      execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-q', '-c',
        `update auth.users set created_at = now() where id = '${other.id}'`]);
    }

    // Admin confirms payment: the course stays open for good.
    await signIn(eduAdmin.email);
    const pending = (await S.getAllEnrolments()).find((e) => e.id === `${uid}_${trialId}`);
    assert.equal((await confirmByCourse(pending!)).success, true);
    await signIn(other.email);
    assert.ok((await S.getCourseLessons(trialId)).every((l) => hasSecret(trialId, l)), 'paid: open');
  });

  await t.test('a username no longer reveals the educator email before signing in (task 9.3)', async () => {
    await signIn(eduAdmin.email);
    await S.upsertEducatorUsernameIndex({
      id: educator.id,
      username: `it-edu-teacher-${suffix}`,
      email: educator.email,
      displayName: 'IT Educator',
      status: 'active',
    } as never);
    await A.signOut(auth);
    const found = await S.findEducatorByUsername(`it-edu-teacher-${suffix}`);
    assert.equal(found, null, 'a visitor cannot resolve a username to an email');
    const anon = createClient(k.url, k.publishable, { auth: { persistSession: false } });
    const direct = await anon.rpc('resolve_educator_username', { p_username: `it-edu-teacher-${suffix}` });
    assert.ok(direct.error, 'the database lookup is closed to visitors');
    await signIn(learner.email);
    const asLearner = await getSupabaseClient().rpc('resolve_educator_username', { p_username: `it-edu-teacher-${suffix}` });
    assert.ok(asLearner.error, 'the database lookup is closed to signed-in learners');

    // Server sign-in with the username: only the session comes back, never the email.
    await A.signOut(auth);
    const { signInWithUsername } = await import('../../src/utils/usernameSignIn');
    const cfg = { supabaseUrl: k.url, publishableKey: k.publishable, secretKey: k.secret };
    const ok = await signInWithUsername(cfg, { username: `IT-EDU-teacher-${suffix}`, password });
    assert.equal(ok.ok, true, 'username and password sign in');
    assert.ok(!JSON.stringify(ok).includes(educator.email), 'the answer does not contain the email');
    if (ok.ok) assert.equal(ok.displayName, 'IT Educator');
    const wrongPass = await signInWithUsername(cfg, { username: `it-edu-teacher-${suffix}`, password: 'wrong-password' });
    const wrongUser = await signInWithUsername(cfg, { username: `nobody-${suffix}`, password });
    assert.deepEqual(wrongPass, wrongUser, 'a wrong password and an unknown username get the same answer');
    assert.equal(wrongPass.ok, false);
  });

  await t.test('Shop admin cannot see learners, enrolments or certificates', async () => {
    await signIn(shopAdmin.email);
    const client = createClient(k.url, k.publishable, { auth: { persistSession: false } });
    await client.auth.signInWithPassword({ email: shopAdmin.email, password });
    for (const table of ['enrolments', 'progress', 'submissions', 'certificates']) {
      const { data } = await client.from(table).select('id').eq('course_id', courseId);
      assert.equal(data?.length ?? 0, 0, `${table} hidden from the Shop admin`);
    }
    await client.auth.signOut();
  });

  await t.test('educators see only the learners of their own academies (S1-08)', async () => {
    // A second educator who teaches a different academy, and a Shop-only customer.
    const athleteEducator = await makeUser('educator2', 'educator');
    const ed2 = await admin.from('educators').insert({
      id: athleteEducator.id, uid: athleteEducator.id, username: `it-edu-coach2-${suffix}`,
      email: athleteEducator.email, display_name: 'IT Educator 2', title: 'Coach',
      assigned_services: ['athlete-education'], status: 'active',
    });
    if (ed2.error) throw ed2.error;
    const shopper = await makeUser('shopper', 'learner');
    type Client = Awaited<ReturnType<typeof makeClient>>;
    const makeClient = () => createClient(k.url, k.publishable, { auth: { persistSession: false } });
    const asUser = async (email: string): Promise<Client> => {
      const client = makeClient();
      const s = await client.auth.signInWithPassword({ email, password });
      if (s.error) throw s.error;
      return client;
    };
    const seenProfiles = async (client: Client) =>
      ((await client.from('profiles').select('app_uid').in('app_uid', [learner.id, shopper.id])).data || [])
        .map((r) => (r as { app_uid: string }).app_uid);
    const seenProgress = async (client: Client) =>
      ((await client.from('progress').select('id').eq('course_id', courseId)).data || []).length;

    // The Code Academy educator sees the enrolled learner and their progress,
    // but not the Shop-only customer.
    const own = await asUser(educator.email);
    assert.deepEqual(await seenProfiles(own), [learner.id], 'own academy learner only');
    assert.ok((await seenProgress(own)) >= 2, 'progress of own academy course visible');
    await own.auth.signOut();

    // The Athlete Education educator sees neither.
    const otherAcademy = await asUser(athleteEducator.email);
    assert.deepEqual(await seenProfiles(otherAcademy), [], 'no learners from other academies');
    assert.equal(await seenProgress(otherAcademy), 0, 'no progress from other academies');
    const subs = await otherAcademy.from('submissions').select('id').eq('course_id', courseId);
    assert.equal(subs.data?.length ?? 0, 0, 'no submissions from other academies');
    await otherAcademy.auth.signOut();

    // Education admins and the learner themself keep their access.
    const eduAdminClient = await asUser(eduAdmin.email);
    assert.equal((await seenProfiles(eduAdminClient)).length, 2, 'Education admin sees both');
    await eduAdminClient.auth.signOut();
    const self = await asUser(shopper.email);
    assert.deepEqual(await seenProfiles(self), [shopper.id], 'a learner sees their own profile');
    await self.auth.signOut();
  });

  await t.test('quizzes are marked by the database, answers stay hidden (task 4.6)', async () => {
    const quizId = `it-quiz-${suffix}`;
    const ins = await admin.from('learning_materials').insert({
      id: quizId, course_id: courseId, course_title: course.title, service_id: 'code-academy',
      lesson_id: lessons[0].id, title: 'Quiz 1', description: 'Check', type: 'quiz', total_points: 3,
      publication_status: 'published', approval_status: 'approved',
      quiz_data: { questions: [
        { id: 'q1', question: 'One?', options: ['a', 'b'], correctOptionIndex: 1, explanation: 'Because b.', points: 1 },
        { id: 'q2', question: 'Two?', options: ['a', 'b'], correctOptionIndex: 0, points: 1 },
        { id: 'q3', question: 'Three?', options: ['a', 'b'], correctOptionIndex: 1, points: 1 },
      ] },
    });
    assert.equal(ins.error, null, ins.error?.message);

    // The answers are moved out of the material.
    const stored = await admin.from('learning_materials').select('quiz_data').eq('id', quizId).single();
    assert.ok(!JSON.stringify(stored.data?.quiz_data).includes('correctOptionIndex'), 'answers removed from the material');
    assert.ok(!JSON.stringify(stored.data?.quiz_data).includes('Because b.'), 'explanations removed from the material');

    // An enrolled learner sees the questions but not the answers.
    await signIn(learner.email);
    const uid = auth.currentUser!.uid;
    const seen = (await S.getLearningMaterials(courseId)).find((m) => m.id === quizId);
    assert.ok(seen && seen.quizData?.questions.length === 3, 'learner sees the quiz questions');
    assert.ok(!JSON.stringify(seen).includes('correctOptionIndex'), 'learner cannot see the answers');
    const keysForLearner = await getSupabaseClient().rpc('get_quiz_answer_keys', { p_material_ids: [quizId] });
    assert.deepEqual(keysForLearner.data, {}, 'learner gets no answer keys');

    // A learner can no longer save a quiz score themself.
    const fake = await getSupabaseClient().from('submissions').insert({
      id: `it-fake-${suffix}`, material_id: quizId, course_id: courseId, service_id: 'code-academy',
      user_id: uid, learner_name: 'x', learner_email: learner.email, submission_type: 'quiz',
      submission_method: 'interactive_quiz', status: 'graded', score: 3, max_score: 3, percentage: 100, grade_letter: 'A',
    });
    assert.ok(fake.error, 'a self-scored quiz is refused');

    // Unanswered questions are refused.
    await assert.rejects(S.submitQuiz(quizId, { q1: 1 }), /answer every question/i);

    // The database marks the answers: 2 of 3 correct.
    const result = await S.submitQuiz(quizId, { q1: 1, q2: 1, q3: 1 });
    assert.equal(result.score, 2);
    assert.equal(result.maxScore, 3);
    assert.equal(result.percentage, 67);
    assert.equal(result.gradeLetter, 'C');
    const q1 = result.review.find((r) => r.questionId === 'q1');
    assert.equal(q1?.isCorrect, true);
    assert.equal(q1?.explanation, 'Because b.', 'explanation shown after submitting');
    assert.equal(result.review.find((r) => r.questionId === 'q2')?.correctIndex, 0, 'correct answer shown after submitting');
    const row = await admin.from('submissions').select('status,score,user_id').eq('id', result.submissionId).single();
    assert.equal(row.data?.status, 'graded');
    assert.equal(Number(row.data?.score), 2);

    // The learner cannot raise the stored score.
    await getSupabaseClient().from('submissions').update({ score: 3, percentage: 100 }).eq('id', result.submissionId);
    const after = await admin.from('submissions').select('score').eq('id', result.submissionId).single();
    assert.equal(Number(after.data?.score), 2, 'stored score unchanged');

    // Re-taking replaces the same submission.
    const retake = await S.submitQuiz(quizId, { q1: 1, q2: 0, q3: 1 });
    assert.equal(retake.submissionId, result.submissionId, 'same submission updated');
    assert.equal(retake.score, 3);

    // A learner who is not enrolled cannot take it.
    const outsider = await makeUser('quizout', 'learner');
    await signIn(outsider.email);
    await assert.rejects(S.submitQuiz(quizId, { q1: 1, q2: 0, q3: 1 }), /enrol/i);

    // The academy's educator reads the answers, and editing keeps them.
    await signIn(educator.email);
    const staffView = (await S.getLearningMaterials(courseId, { includeDraftsForStaff: true })).find((m) => m.id === quizId);
    assert.equal(staffView?.quizData?.questions[1].correctOptionIndex, 0, 'educator sees the answers');
    await admin.from('learning_materials').update({ title: 'Quiz 1 (edited)', quiz_data: stored.data?.quiz_data }).eq('id', quizId);
    const keys = await admin.schema('private' as never).from('quiz_answer_keys').select('questions').eq('material_id', quizId).maybeSingle();
    if (!keys.error) {
      assert.ok(JSON.stringify(keys.data?.questions).includes('"correctOptionIndex": 1') || JSON.stringify(keys.data?.questions).includes('"correctOptionIndex":1'), 'answers kept when saved without them');
    }
    const again = (await S.getLearningMaterials(courseId, { includeDraftsForStaff: true })).find((m) => m.id === quizId);
    assert.equal(again?.quizData?.questions[0].correctOptionIndex, 1, 'answers kept after an edit without them');
  });

  await t.test('course files open only for course staff and learners with access (task 9.2)', async () => {
    const filesId = `${courseId}-files`;
    const filesCourse = { ...course, id: filesId, slug: filesId, isFree: false, priceUgx: 60000 } as typeof course;
    await signIn(eduAdmin.email);
    await S.saveCourse(filesCourse);
    const unitA = `${filesId}-ua`;
    const unitB = `${filesId}-ub`;
    const coursePath = `${filesId}/handbook.txt`;
    const unitAPath = `${filesId}/${unitA}/notes-a.txt`;
    const unitBPath = `${filesId}/${unitB}/notes-b.txt`;
    const bucket = admin.storage.from('course-materials');
    for (const path of [coursePath, unitAPath, unitBPath]) {
      const up = await bucket.upload(path, new Blob([`file ${path}`], { type: 'text/plain' }), { upsert: true });
      if (up.error) throw up.error;
    }
    const full = await makeUser('files-full', 'learner');
    const part = await makeUser('files-part', 'learner');
    const outsider = await makeUser('files-out', 'learner');
    const enrol = await admin.from('enrolments').insert([
      { id: `${filesId}-e1`, user_id: full.id, course_id: filesId, service_id: filesCourse.serviceId, status: 'active', access_scope: 'full' },
      { id: `${filesId}-e2`, user_id: part.id, course_id: filesId, service_id: filesCourse.serviceId, status: 'active', access_scope: 'partial_units', paid_unit_ids: [unitA] },
    ]);
    if (enrol.error) throw enrol.error;
    t.after(async () => {
      const paths = [coursePath, unitAPath, unitBPath, `${filesId}/educator-upload.txt`];
      await bucket.remove(paths);
      await admin.from('enrolments').delete().eq('course_id', filesId);
      await admin.from('courses').delete().eq('id', filesId);
    });

    const canRead = async (path: string) => {
      const r = await getSupabaseClient().storage.from('course-materials').download(path);
      return !r.error && !!r.data;
    };

    await signIn(outsider.email);
    assert.equal(await canRead(coursePath), false, 'a signed-in learner without access cannot read course files');
    assert.equal(await canRead(unitAPath), false);

    await signIn(shopAdmin.email);
    assert.equal(await canRead(coursePath), false, 'a Shop admin cannot read course files');

    await signIn(full.email);
    assert.equal(await canRead(coursePath), true, 'a fully enrolled learner reads course files');
    assert.equal(await canRead(unitBPath), true, 'a fully enrolled learner reads every unit file');

    await signIn(part.email);
    assert.equal(await canRead(unitAPath), true, 'a per-unit learner reads the unit they paid for');
    assert.equal(await canRead(unitBPath), false, 'a per-unit learner cannot read other units');

    await signIn(educator.email);
    assert.equal(await canRead(unitBPath), true, 'the academy educator reads course files');
    const edUp = await getSupabaseClient().storage.from('course-materials')
      .upload(`${filesId}/educator-upload.txt`, new Blob(['ok'], { type: 'text/plain' }), { upsert: true });
    assert.equal(edUp.error, null, 'the academy educator can upload to their course');
    const wrongUp = await getSupabaseClient().storage.from('course-materials')
      .upload(`not-a-course-${suffix}/x.txt`, new Blob(['no'], { type: 'text/plain' }));
    assert.ok(wrongUp.error, 'an educator cannot upload outside their courses');

    await signIn(full.email);
    const learnerUp = await getSupabaseClient().storage.from('course-materials')
      .upload(`${filesId}/learner.txt`, new Blob(['no'], { type: 'text/plain' }));
    assert.ok(learnerUp.error, 'learners cannot upload course files');
  });
});
