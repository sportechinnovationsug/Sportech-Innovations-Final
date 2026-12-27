/**
 * Sportech Podcast on the Supabase backend, exercised through the SAME
 * service functions the app calls (sportechTalksService), against a running stack.
 *
 *   SUPABASE_IT=1 npx tsx --test tests/integration/supabasePodcast.integration.test.ts
 *
 * Journey: a Podcast admin publishes an episode and keeps another as a draft;
 * visitors find the published one. The admin takes the episode live, and the open
 * page follows without reloading. A learner asks a question in the episode chat,
 * which an open chat receives live; the admin pins and answers it. The admin
 * publishes a highlight and a poster for the showcase, ends the episode with a
 * recording and deletes it (its chat goes with it). An educator authors an episode
 * of their own. Learners, other educators, Shop admins and visitors are kept out.
 * Every row and account it creates is removed afterwards.
 *
 * Uses SUPABASE_IT_URL / _PUBLISHABLE_KEY / _SECRET_KEY if set (else the local stack).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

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

async function until(check: () => boolean, ms = 15000): Promise<boolean> {
  for (let i = 0; i < ms / 250 && !check(); i++) await wait(250);
  return check();
}

test('Sportech Podcast on Supabase', { skip: !enabled && 'set SUPABASE_IT=1 to run' }, async (t) => {
  const k = keys();
  process.env.VITE_BACKEND_PROVIDER = 'supabase';
  process.env.VITE_SUPABASE_URL = k.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = k.publishable;
  installStorage();

  const A = await import('../../src/backend/compat/auth');
  const { auth } = await import('../../src/backend/compat/instances');
  const { sportechTalksService: P } = await import('../../src/services/sportechTalksService');
  const { createClient } = await import('@supabase/supabase-js');
  const { getSupabase: getSupabaseClient } = await import('../../src/backend/supabase/client');
  const { podcastTeamService: Team } = await import('../../src/services/podcastTeamService');
  const { podcastTopicService: Topics } = await import('../../src/services/podcastTopicService');
  const { podcastReviewService: Review } = await import('../../src/services/podcastReviewService');
  const { podcastSponsorshipService: Sponsors, sponsorCoversEpisode } = await import('../../src/services/podcastSponsorshipService');
  const admin = createClient(k.url, k.secret, { auth: { persistSession: false } });

  const suffix = Date.now().toString(36);
  const password = 'Podcast-Passw0rd!' + suffix;
  const userIds: string[] = [];
  const talkId = `it-talk-${suffix}`;
  const draftId = `it-talk-draft-${suffix}`;
  const educatorTalkId = `it-talk-edu-${suffix}`;
  const highlightId = `it-show-hl-${suffix}`;
  const posterId = `it-show-poster-${suffix}`;
  const talkIds = [talkId, draftId, educatorTalkId];

  async function makeUser(label: string, role: string): Promise<{ id: string; email: string }> {
    const email = `it-pod-${label}-${suffix}@example.test`;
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

  async function makeEducator(label: string): Promise<{ id: string; email: string }> {
    const u = await makeUser(label, 'educator');
    const ed = await admin.from('educators').insert({
      id: u.id,
      uid: u.id,
      username: `it-pod-${label}-${suffix}`,
      email: u.email,
      display_name: `IT ${label}`,
      title: 'Coach',
      assigned_services: ['code-academy'],
      status: 'active',
    });
    if (ed.error) throw ed.error;
    return u;
  }

  async function makeAdmin(label: string, platform: string): Promise<{ id: string; email: string }> {
    const u = await makeUser(label, 'admin');
    const a = await admin.from('admins').insert({
      id: u.id,
      email: u.email,
      status: 'active',
      assigned_platforms: [platform],
    });
    if (a.error) throw a.error;
    return u;
  }

  t.after(async () => {
    await A.signOut(auth).catch(() => undefined);
    await admin.from('sportech_talk_showcase').delete().in('id', [highlightId, posterId]);
    await admin.from('podcast_sponsorships').delete().like('sponsor_name', `IT Sponsor%${suffix}`);
    await admin.from('sportech_talk_messages').delete().in('talk_id', talkIds);
    await admin.from('sportech_talks').delete().in('id', talkIds);
    for (const id of userIds) {
      await admin.from('admins').delete().eq('id', id);
      await admin.from('educators').delete().eq('id', id);
      await admin.from('notifications').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  const podAdmin = await makeAdmin('admin', 'sportech-podcast');
  const shopAdmin = await makeAdmin('shop', 'sportech-shop');
  const educator = await makeEducator('educator');
  const otherEducator = await makeEducator('other-educator');
  const learner = await makeUser('learner', 'learner');
  const otherLearner = await makeUser('other', 'learner');

  const signIn = async (email: string) => {
    await A.signOut(auth).catch(() => undefined);
    await A.signInWithEmailAndPassword(auth, email, password);
  };

  const episode = {
    id: talkId,
    title: `IT Episode ${suffix}`,
    topicTheme: 'Data in grassroots football',
    description: 'Integration test episode.',
    domain: 'sports_tech',
    language: 'Luganda',
    podcastCategory: 'sports_tech',
    sportTopic: 'Football',
    deliveryMode: 'youtube_live',
    seriesName: 'IT Series',
    seasonNumber: 1,
    episodeNumber: 3,
    tags: ['data', 'football'],
    targetApps: ['all'],
    speakerName: 'IT Speaker',
    speakerRole: 'Analyst',
    status: 'scheduled',
    scheduledStart: new Date(Date.now() + 86400000).toISOString(),
    durationMinutes: 45,
    publicationStatus: 'published',
    featured: true,
    createdBy: '',
    createdByName: 'IT Podcast admin',
  } as never as Parameters<typeof P.saveSportechTalk>[0] & { createdBy: string };

  await t.test('Podcast admin publishes an episode and keeps a draft', async () => {
    await signIn(podAdmin.email);
    const uid = auth.currentUser!.uid;
    const saved = await P.saveSportechTalk({ ...episode, createdBy: uid });
    assert.equal(saved.id, talkId);
    await P.saveSportechTalk({
      ...episode,
      id: draftId,
      title: `IT Draft ${suffix}`,
      publicationStatus: 'draft',
      featured: false,
      createdBy: uid,
    });
    const { data } = await admin.from('sportech_talks').select('*').eq('id', talkId).single();
    assert.equal(data?.language, 'Luganda');
    assert.equal(data?.media_kind, 'video');
    assert.equal(data?.podcast_format, 'live_stream');
    assert.deepEqual(data?.tags, ['data', 'football']);
    assert.deepEqual(data?.target_apps, ['all']);
    assert.equal(Number(data?.episode_number), 3);
  });

  await t.test('visitor finds the published episode, not the draft', async () => {
    await A.signOut(auth);
    const talks = await P.getSportechTalks();
    const mine = talks.find((x) => x.id === talkId);
    assert.ok(mine, 'published episode listed');
    assert.equal(mine.title, episode.title);
    assert.equal(mine.seriesName, 'IT Series');
    assert.equal(mine.featured, true);
    assert.ok(!talks.some((x) => x.id === draftId), 'draft hidden by default');
    // Task 5.1 (S1-07): asking for drafts no longer reveals them.
    const all = await P.getSportechTalks({ includeDrafts: true });
    assert.ok(!all.some((x) => x.id === draftId), 'visitor cannot read drafts even when asking for them');
    const { data: direct } = await getSupabaseClient().from('sportech_talks').select('id').eq('id', draftId);
    assert.equal(direct?.length ?? 0, 0, 'visitor cannot read a draft directly');
  });

  await t.test('drafts stay visible to the Podcast admin, not to learners or other educators (task 5.1)', async () => {
    await signIn(learner.email);
    assert.ok(!(await P.getSportechTalks({ includeDrafts: true })).some((x) => x.id === draftId), 'learner cannot read the draft');
    await signIn(otherEducator.email);
    assert.ok(!(await P.getSportechTalks({ includeDrafts: true })).some((x) => x.id === draftId), 'another educator cannot read the draft');
    await signIn(podAdmin.email);
    assert.ok((await P.getSportechTalks({ includeDrafts: true })).some((x) => x.id === draftId), 'Podcast admin still sees the draft');
  });

  await t.test('visitors, learners, Shop admins and other educators cannot change episodes', async () => {
    await A.signOut(auth);
    await assert.rejects(P.updateSportechTalkStatus(talkId, 'live'));
    await signIn(learner.email);
    await assert.rejects(P.updateSportechTalkStatus(talkId, 'live'));
    await assert.rejects(
      P.saveSportechTalk({ ...episode, id: `it-talk-learner-${suffix}`, createdBy: auth.currentUser!.uid }),
    );
    await signIn(shopAdmin.email);
    await assert.rejects(P.saveSportechTalk({ ...episode, title: 'Hacked by shop', createdBy: auth.currentUser!.uid }));
    await assert.rejects(P.deleteSportechTalk(talkId));
    await signIn(otherEducator.email);
    await assert.rejects(P.updateSportechTalkStatus(talkId, 'ended'));
    const { data } = await admin.from('sportech_talks').select('title,status').eq('id', talkId).single();
    assert.equal(data?.title, episode.title, 'title unchanged');
    assert.equal(data?.status, 'scheduled', 'status unchanged');
    const { count } = await admin
      .from('sportech_talks')
      .select('id', { count: 'exact', head: true })
      .eq('id', `it-talk-learner-${suffix}`);
    assert.equal(count, 0, 'learner episode not created');
  });

  await t.test('admin takes the episode live; the open page follows', async () => {
    await A.signOut(auth);
    const seen: (string | undefined)[] = [];
    const stop = P.subscribeTalkById(talkId, (talk) => seen.push(talk?.status));
    const stopList = P.subscribeSportechTalks(() => undefined);
    t.after(() => {
      stop();
      stopList();
    });
    assert.ok(await until(() => seen.includes('scheduled')), 'page loaded the episode');
    // The first load arrives before the live connection is open; let it open, as the other live checks do.
    await wait(3000);

    await signIn(podAdmin.email);
    await P.updateSportechTalkStatus(talkId, 'live', { streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    assert.ok(await until(() => seen.includes('live')), 'the open page saw the episode go live');
    const { data } = await admin.from('sportech_talks').select('status,started_at,stream_url').eq('id', talkId).single();
    assert.equal(data?.status, 'live');
    assert.ok(data?.started_at, 'start time recorded');
    assert.ok(String(data?.stream_url).includes('youtube'), 'stream link stored');
    const read = (await P.getSportechTalks()).find((x) => x.id === talkId);
    assert.ok(read?.startedAt && !Number.isNaN(Date.parse(read.startedAt)), 'start time reads back as a date');
  });

  let questionId = '';
  await t.test('learner asks a question; the open chat receives it live', async () => {
    await A.signOut(auth);
    const seen: string[] = [];
    const stop = P.subscribeTalkMessages(talkId, (msgs) => msgs.forEach((m) => seen.push(m.text)));
    t.after(() => stop());
    await wait(3000);

    await signIn(learner.email);
    const uid = auth.currentUser!.uid;
    const msg = await P.sendTalkMessage(talkId, {
      userId: uid,
      senderName: 'IT learner',
      senderRole: 'learner',
      type: 'question',
      text: `question ${suffix}`,
    } as never);
    questionId = msg.id;
    assert.ok(await until(() => seen.includes(`question ${suffix}`)), 'the open chat received the question live');

    // Learners cannot post a highlight, pose as someone else, or moderate.
    await assert.rejects(
      P.sendTalkMessage(talkId, { userId: uid, senderName: 'IT learner', senderRole: 'learner', type: 'highlight', text: 'x' } as never),
    );
    await assert.rejects(
      P.sendTalkMessage(talkId, { userId: otherLearner.id, senderName: 'Fake', senderRole: 'learner', type: 'comment', text: 'x' } as never),
    );
    await assert.rejects(P.updateTalkMessageFlags(talkId, questionId, { isPinned: true }));

    // Visitors cannot post.
    await A.signOut(auth);
    await assert.rejects(
      P.sendTalkMessage(talkId, { userId: 'anon', senderName: 'Visitor', senderRole: 'learner', type: 'comment', text: 'x' } as never),
    );
    const { data } = await admin.from('sportech_talk_messages').select('id,is_pinned').eq('talk_id', talkId);
    assert.equal(data?.length, 1, 'only the real question stored');
    assert.equal(data?.[0].is_pinned, false);
  });

  await t.test('admin pins and answers the question and posts a highlight', async () => {
    await signIn(podAdmin.email);
    await P.updateTalkMessageFlags(talkId, questionId, { isPinned: true, isAnswered: true });
    await P.sendTalkMessage(talkId, {
      userId: auth.currentUser!.uid,
      senderName: 'IT Podcast admin',
      senderRole: 'admin',
      type: 'highlight',
      text: `highlight ${suffix}`,
    } as never);
    const { data } = await admin
      .from('sportech_talk_messages')
      .select('type,is_pinned,is_answered')
      .eq('talk_id', talkId)
      .order('created_at');
    assert.equal(data?.length, 2);
    assert.equal(data?.[0].is_pinned, true);
    assert.equal(data?.[0].is_answered, true);
    assert.equal(data?.[1].type, 'highlight');
  });

  await t.test('another learner cannot delete the question; its author can', async () => {
    await signIn(otherLearner.email);
    await P.deleteTalkMessage(talkId, questionId).catch(() => undefined);
    let { count } = await admin.from('sportech_talk_messages').select('id', { count: 'exact', head: true }).eq('id', questionId);
    assert.equal(count, 1, 'still there after another learner tried');
    await signIn(learner.email);
    await P.deleteTalkMessage(talkId, questionId);
    ({ count } = await admin.from('sportech_talk_messages').select('id', { count: 'exact', head: true }).eq('id', questionId));
    assert.equal(count, 0, 'author deleted their own question');
  });

  await t.test('admin publishes a highlight and a poster; visitors see them live', async () => {
    await A.signOut(auth);
    const seen: string[][] = [];
    const stop = P.subscribeTalkShowcaseItems((items) => seen.push(items.map((i) => i.id)));
    t.after(() => stop());
    await wait(2000);

    await signIn(podAdmin.email);
    const uid = auth.currentUser!.uid;
    await P.saveTalkShowcaseItem({
      id: highlightId,
      kind: 'video_highlight',
      title: `IT Highlight ${suffix}`,
      caption: 'Best moments',
      domain: 'sports_tech',
      targetApps: ['all'],
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      linkedTalkId: talkId,
      actionButtons: [{ id: 'b1', label: 'Watch', actionType: 'open_linked_talk', variant: 'primary' }],
      featured: true,
      displayOrder: 1,
      publicationStatus: 'published',
      createdBy: uid,
    } as never);
    await P.saveTalkShowcaseItem({
      id: posterId,
      kind: 'upcoming_poster',
      title: `IT Poster ${suffix}`,
      domain: 'sports',
      targetApps: ['sportech-education'],
      imageUrl: 'https://example.com/poster.png',
      eventDateLabel: 'Next Friday',
      displayOrder: 2,
      publicationStatus: 'draft',
      createdBy: uid,
    } as never);
    assert.ok(await until(() => seen.some((ids) => ids.includes(highlightId))), 'open page received the highlight live');

    await A.signOut(auth);
    let items = await P.getTalkShowcaseItems();
    const hl = items.find((i) => i.id === highlightId);
    assert.ok(hl, 'highlight listed');
    assert.equal(hl.actionButtons?.[0].label, 'Watch');
    assert.equal(hl.contentFormat, 'highlight');
    assert.ok(!items.some((i) => i.id === posterId), 'draft poster hidden');

    await signIn(podAdmin.email);
    await P.updateTalkShowcaseItem(posterId, { publicationStatus: 'published', eventDateLabel: 'Friday 7pm' });
    await A.signOut(auth);
    items = await P.getTalkShowcaseItems({ kind: 'upcoming_poster' });
    assert.equal(items.find((i) => i.id === posterId)?.eventDateLabel, 'Friday 7pm', 'poster published');

    await signIn(learner.email);
    await assert.rejects(P.updateTalkShowcaseItem(highlightId, { title: 'Hacked' }));
    await assert.rejects(P.deleteTalkShowcaseItem(highlightId).then(async () => {
      const { count } = await admin.from('sportech_talk_showcase').select('id', { count: 'exact', head: true }).eq('id', highlightId);
      if (count === 1) throw new Error('not deleted');
    }));
    await signIn(shopAdmin.email);
    await assert.rejects(P.updateTalkShowcaseItem(highlightId, { title: 'Hacked by shop' }));
    const { data } = await admin.from('sportech_talk_showcase').select('title').eq('id', highlightId).single();
    assert.equal(data?.title, `IT Highlight ${suffix}`, 'highlight unchanged');
  });

  await t.test('only Podcast team members author episodes (task 5.2a)', async () => {
    // An educator who is not on the Podcast team cannot create an episode.
    await signIn(educator.email);
    const uid = auth.currentUser!.uid;
    await assert.rejects(
      P.saveSportechTalk({ ...episode, id: educatorTalkId, publicationStatus: 'draft', createdBy: uid }),
      'not on the team yet',
    );
    assert.equal(await Team.getMembership(uid), null);
    // Educators, learners and Shop admins cannot add themselves or see the staff list.
    await assert.rejects(Team.saveMember({ id: uid, role: 'host', categories: ['sports'], status: 'active' }));
    await assert.rejects(Team.listStaffAccounts());
    await signIn(shopAdmin.email);
    await assert.rejects(Team.saveMember({ id: uid, role: 'host', categories: ['sports'], status: 'active' }));

    // The Podcast admin sees the staff accounts and adds the educator as a host.
    await signIn(podAdmin.email);
    const staff = await Team.listStaffAccounts();
    assert.ok(staff.some((s) => s.id === educator.id && s.email === educator.email), 'staff list');
    await assert.rejects(
      Team.saveMember({ id: educator.id, role: 'host', categories: [], status: 'active' }),
      'at least one category',
    );
    await Team.saveMember({ id: educator.id, role: 'host', categories: ['sports', 'sports_tech'], status: 'active' });
    const team = await Team.listTeam();
    const row = team.find((m) => m.id === educator.id);
    assert.equal(row?.role, 'host');
    assert.deepEqual(row?.categories, ['sports', 'sports_tech']);
    assert.equal(row?.addedBy, podAdmin.id, 'database records who added them');
    const { error: badCategory } = await getSupabaseClient()
      .from('podcast_team')
      .update({ categories: ['cooking'] })
      .eq('id', educator.id);
    assert.ok(badCategory, 'unknown categories are refused');

    // The host sees their own membership only.
    await signIn(educator.email);
    assert.equal((await Team.getMembership(uid))?.status, 'active');
    assert.deepEqual((await Team.listTeam()).map((m) => m.id), [uid]);
    await P.saveSportechTalk({
      ...episode,
      id: educatorTalkId,
      title: `IT Educator episode ${suffix}`,
      deliveryMode: 'audio_upload',
      audioUrl: 'https://example.com/episode.mp3',
      status: 'recorded',
      featured: false,
      publicationStatus: 'draft',
      createdBy: uid,
    });
    await P.updateSportechTalkStatus(educatorTalkId, 'recorded', { durationMinutes: 30 });
    const { data } = await admin.from('sportech_talks').select('media_kind,podcast_format,duration_minutes').eq('id', educatorTalkId).single();
    assert.equal(data?.media_kind, 'audio');
    assert.equal(data?.podcast_format, 'audio_episode');
    assert.equal(Number(data?.duration_minutes), 30);
    // An educator cannot claim someone else's name on a new episode.
    await assert.rejects(
      P.saveSportechTalk({ ...episode, id: `it-talk-edu2-${suffix}`, createdBy: podAdmin.id }),
    );
    // Another educator cannot change it.
    await signIn(otherEducator.email);
    await assert.rejects(P.updateSportechTalkStatus(educatorTalkId, 'ended'));
    // The episode is a draft (team members cannot publish), so only its author and admins see it.
    assert.deepEqual(await P.getSportechTalks({ createdBy: uid, includeDrafts: true }), []);
    await signIn(educator.email);
    const list = await P.getSportechTalks({ createdBy: uid, includeDrafts: true });
    assert.deepEqual(list.map((x) => x.id), [educatorTalkId], 'filter by author');

    // A paused host can no longer change their episode; set active again, they can.
    await signIn(podAdmin.email);
    await Team.saveMember({ id: educator.id, role: 'host', categories: ['sports', 'sports_tech'], status: 'paused' });
    await signIn(educator.email);
    await assert.rejects(P.updateSportechTalkStatus(educatorTalkId, 'ended'), 'paused host');
    await signIn(podAdmin.email);
    await Team.saveMember({ id: educator.id, role: 'producer', categories: ['sports', 'sports_tech'], status: 'active' });
    await signIn(educator.email);
    await P.updateSportechTalkStatus(educatorTalkId, 'recorded', { durationMinutes: 31 });
    // Taking them off the team keeps their episode.
    await signIn(podAdmin.email);
    await Team.removeMember(educator.id);
    assert.equal((await Team.listTeam()).some((m) => m.id === educator.id), false);
    const { data: kept } = await admin.from('sportech_talks').select('id').eq('id', educatorTalkId);
    assert.equal(kept?.length, 1, 'episode kept');
  });

  await t.test('team members propose topics; only a Podcast admin decides (task 5.2b)', async () => {
    await signIn(podAdmin.email);
    await Team.saveMember({ id: educator.id, role: 'host', categories: ['sports'], status: 'active' });

    // A host proposes a topic in their own category, not in others.
    await signIn(educator.email);
    const topic = { title: `IT Grassroots data ${suffix}`, category: 'sports' as const, summary: 'How clubs in Kampala use match data.' };
    const mine = await Topics.propose(educator.id, { ...topic, plannedGuests: 'A club analyst', plannedDate: '2027-01-15' });
    assert.equal(mine.status, 'pending');
    await assert.rejects(Topics.propose(educator.id, { ...topic, category: 'tech' }), 'outside their categories');
    await assert.rejects(Topics.propose(educator.id, { ...topic, title: 'x' }), 'title too short');
    // They cannot approve their own proposal, but can change it while it waits.
    await assert.rejects(Topics.decide(mine.id, 'approved', 'Self approval'));
    await Topics.update(mine.id, { ...topic, summary: 'How clubs in Kampala use match data, with examples.' });
    assert.deepEqual((await Topics.listProposals()).map((x) => x.status), ['pending']);

    // Educators off the team, learners and Shop admins see nothing and cannot propose or decide.
    await signIn(otherEducator.email);
    assert.deepEqual(await Topics.listProposals(), []);
    await assert.rejects(Topics.propose(otherEducator.id, topic), 'not on the team');
    await signIn(learner.email);
    assert.deepEqual(await Topics.listProposals(), []);
    await signIn(shopAdmin.email);
    await assert.rejects(Topics.decide(mine.id, 'approved', 'Shop says yes'));

    // The Podcast admin sees it and approves with a note; the wording stays the host's.
    await signIn(podAdmin.email);
    const all = await Topics.listProposals();
    assert.ok(all.some((x) => x.id === mine.id), 'admin sees the proposal');
    const { error: rewrite } = await getSupabaseClient()
      .from('podcast_topic_proposals')
      .update({ title: 'Rewritten by admin' })
      .eq('id', mine.id);
    assert.ok(rewrite, 'admin cannot rewrite the proposal');
    await Topics.decide(mine.id, 'approved', 'Great topic, record in January.');
    const { data: row } = await admin.from('podcast_topic_proposals').select('*').eq('id', mine.id).single();
    assert.equal(row?.status, 'approved');
    assert.equal(row?.admin_note, 'Great topic, record in January.');
    assert.equal(row?.decided_by, podAdmin.id);
    assert.ok(row?.decided_at, 'decision time recorded');

    // After the decision the host sees it but can no longer change or withdraw it.
    await signIn(educator.email);
    const seen = await Topics.listProposals();
    assert.equal(seen[0]?.adminNote, 'Great topic, record in January.');
    await assert.rejects(Topics.update(mine.id, { ...topic, title: 'Changed after approval' }));
    await assert.rejects(Topics.remove(mine.id));
    // A waiting proposal can be withdrawn.
    const second = await Topics.propose(educator.id, { ...topic, title: `IT Second idea ${suffix}` });
    await Topics.remove(second.id);
    assert.deepEqual((await Topics.listProposals()).map((x) => x.id), [mine.id]);

    // A paused host can no longer propose.
    await signIn(podAdmin.email);
    await Team.saveMember({ id: educator.id, role: 'host', categories: ['sports'], status: 'paused' });
    await signIn(educator.email);
    await assert.rejects(Topics.propose(educator.id, { ...topic, title: `IT Paused idea ${suffix}` }));
    await signIn(podAdmin.email);
    await Team.removeMember(educator.id);
  });

  await t.test('team members send items for review; only a Podcast admin publishes (task 5.2c)', async () => {
    const reviewTalkId = `it-talk-rev-${suffix}`;
    const reviewShowId = `it-show-rev-${suffix}`;
    talkIds.push(reviewTalkId, `it-talk-rev2-${suffix}`);
    t.after(async () => {
      await admin.from('sportech_talk_showcase').delete().eq('id', reviewShowId);
    });
    await signIn(podAdmin.email);
    await Team.saveMember({ id: educator.id, role: 'host', categories: ['sports'], status: 'active' });
    await Team.saveMember({ id: otherEducator.id, role: 'producer', categories: ['tech'], status: 'active' });

    // An approved topic for the host, and one still waiting.
    await signIn(educator.email);
    const topic = { title: `IT Review topic ${suffix}`, category: 'sports' as const, summary: 'A topic for the review test.' };
    const approvedTopic = await Topics.propose(educator.id, topic);
    const waitingTopic = await Topics.propose(educator.id, { ...topic, title: `IT Waiting topic ${suffix}` });
    await signIn(podAdmin.email);
    await Topics.decide(approvedTopic.id, 'approved', 'Go ahead.');

    await signIn(educator.email);
    const uid = auth.currentUser!.uid;
    const draft = {
      ...episode,
      id: reviewTalkId,
      title: `IT Review episode ${suffix}`,
      podcastCategory: 'sports',
      domain: 'sports',
      status: 'scheduled',
      featured: true,
      publicationStatus: 'draft',
      reviewStatus: 'in_review',
      topicProposalId: approvedTopic.id,
      createdBy: uid,
    } as typeof episode;
    // Not published, not outside their categories, not linked to a topic that is not approved.
    await assert.rejects(P.saveSportechTalk({ ...draft, publicationStatus: 'published' } as typeof episode), 'cannot publish');
    await assert.rejects(P.saveSportechTalk({ ...draft, podcastCategory: 'tech' } as typeof episode), 'outside category');
    await assert.rejects(P.saveSportechTalk({ ...draft, topicProposalId: waitingTopic.id } as typeof episode), 'topic not approved');
    await P.saveSportechTalk(draft);
    let { data: row } = await admin.from('sportech_talks').select('*').eq('id', reviewTalkId).single();
    assert.equal(row?.publication_status, 'draft');
    assert.equal(row?.review_status, 'in_review');
    assert.equal(row?.featured, false, 'team members cannot feature');
    assert.equal(row?.topic_proposal_id, approvedTopic.id);
    // The host cannot publish or send back their own item.
    await assert.rejects(Review.publish('episode', reviewTalkId));
    await assert.rejects(Review.sendBack('episode', reviewTalkId, 'Self'));
    // A team member in another category cannot touch it.
    await signIn(otherEducator.email);
    await assert.rejects(Review.withdrawFromReview('episode', reviewTalkId));

    // The Podcast admin sees it waiting and sends it back with a note.
    await signIn(podAdmin.email);
    assert.ok((await Review.listWaiting()).some((x) => x.id === reviewTalkId), 'waiting for review');
    await assert.rejects(Review.sendBack('episode', reviewTalkId, '  '), 'note required');
    await Review.sendBack('episode', reviewTalkId, 'Please add the guest names.');
    ({ data: row } = await admin.from('sportech_talks').select('*').eq('id', reviewTalkId).single());
    assert.equal(row?.review_status, 'changes_requested');
    assert.equal(row?.review_note, 'Please add the guest names.');
    assert.equal(row?.reviewed_by, podAdmin.id);

    // The host fixes it and sends it again; the admin's note stays until the decision.
    await signIn(educator.email);
    const createdAt = String(row?.created_at);
    await P.saveSportechTalk({ ...draft, createdAt, featured: false, speakerName: 'IT Speaker and guests', reviewStatus: 'changes_requested' } as typeof episode);
    await Review.sendForReview('episode', reviewTalkId);
    ({ data: row } = await admin.from('sportech_talks').select('*').eq('id', reviewTalkId).single());
    assert.equal(row?.review_status, 'in_review');
    assert.equal(row?.review_note, 'Please add the guest names.');

    // The admin publishes it.
    await signIn(podAdmin.email);
    await Review.publish('episode', reviewTalkId);
    ({ data: row } = await admin.from('sportech_talks').select('*').eq('id', reviewTalkId).single());
    assert.equal(row?.publication_status, 'published');
    assert.equal(row?.review_status, 'approved');
    assert.equal(row?.review_note, null);

    // The host was told about both decisions (task 7.4).
    const { data: told } = await admin.from('notifications').select('user_id, kind, link')
      .eq('source_id', reviewTalkId).order('created_at');
    assert.deepEqual((told ?? []).map((n) => n.kind), ['podcast_sent_back', 'podcast_published'], 'host notified');
    assert.ok((told ?? []).every((n) => n.user_id === educator.id && n.link === 'podcast-studio'));

    // Once published, the host runs the broadcast but cannot change or unpublish it.
    await signIn(educator.email);
    await P.updateSportechTalkStatus(reviewTalkId, 'live');
    await assert.rejects(
      P.saveSportechTalk({ ...draft, createdAt, featured: false, title: 'Changed after publishing', reviewStatus: 'approved', publicationStatus: 'published' } as typeof episode),
      'content locked',
    );
    await assert.rejects(Review.unpublish('episode', reviewTalkId));
    const { error: featureErr } = await getSupabaseClient().from('sportech_talks').update({ featured: true }).eq('id', reviewTalkId);
    assert.ok(featureErr, 'cannot feature');
    ({ data: row } = await admin.from('sportech_talks').select('status,title,publication_status').eq('id', reviewTalkId).single());
    assert.equal(row?.status, 'live');
    assert.equal(row?.title, `IT Review episode ${suffix}`);

    // Chat moderation (S4-03): the host can pin a question but not rewrite it.
    await signIn(learner.email);
    const msgId = `it-msg-rev-${suffix}`;
    const { error: postErr } = await getSupabaseClient().from('sportech_talk_messages').insert({
      talk_id: reviewTalkId, id: msgId, user_id: learner.id, sender_name: 'IT learner', sender_role: 'learner', type: 'question', text: 'Who is the guest?',
    });
    assert.equal(postErr, null);
    await signIn(educator.email);
    const pin = await getSupabaseClient().from('sportech_talk_messages').update({ is_pinned: true, is_answered: true }).eq('id', msgId).select('id');
    assert.equal(pin.error, null);
    assert.equal(pin.data?.length, 1);
    const { error: rewriteErr } = await getSupabaseClient().from('sportech_talk_messages').update({ text: 'Rewritten' }).eq('id', msgId);
    assert.ok(rewriteErr, 'messages cannot be rewritten');
    const { data: msg } = await admin.from('sportech_talk_messages').select('text,is_pinned').eq('id', msgId).single();
    assert.equal(msg?.text, 'Who is the guest?');
    assert.equal(msg?.is_pinned, true);

    // Highlights and posters follow the same review step.
    await P.saveTalkShowcaseItem({
      id: reviewShowId,
      kind: 'upcoming_poster',
      title: `IT Review poster ${suffix}`,
      domain: 'sports',
      podcastCategory: 'sports',
      targetApps: ['all'],
      imageUrl: 'https://example.com/poster.png',
      displayOrder: 3,
      publicationStatus: 'draft',
      reviewStatus: 'in_review',
      createdBy: uid,
    } as never);
    await assert.rejects(P.updateTalkShowcaseItem(reviewShowId, { publicationStatus: 'published' }));
    await signIn(podAdmin.email);
    await Review.publish('showcase', reviewShowId);
    await signIn(educator.email);
    await assert.rejects(P.updateTalkShowcaseItem(reviewShowId, { title: 'Changed poster' }), 'published poster locked');
    // A team member cannot delete a published item (taking it down is the admin's call).
    const del = await getSupabaseClient().from('sportech_talk_showcase').delete().eq('id', reviewShowId).select('id');
    assert.equal(del.data?.length ?? 0, 0, 'published poster not deleted by member');
    const { data: stillThere } = await admin.from('sportech_talk_showcase').select('id').eq('id', reviewShowId);
    assert.equal(stillThere?.length, 1);

    // The admin can still unpublish.
    await signIn(podAdmin.email);
    await Review.unpublish('episode', reviewTalkId);
    ({ data: row } = await admin.from('sportech_talks').select('publication_status,review_status').eq('id', reviewTalkId).single());
    assert.equal(row?.publication_status, 'draft');
    assert.equal(row?.review_status, 'draft');
    await Team.removeMember(educator.id);
    await Team.removeMember(otherEducator.id);
  });

  await t.test('task 8.6: Podcast admins manage invoiced sponsors; visitors only see the public part', async () => {
    const today = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
    const later = new Date(Date.now() + 40 * 86400 * 1000).toISOString().slice(0, 10);
    const base = {
      logoUrl: '', websiteUrl: 'https://sponsor.example.test', contactName: 'Jane Sponsor',
      contactEmail: 'jane@example.test', contactPhone: '+256700000001', category: null, episodeIds: [] as string[],
      startsOn: today, endsOn: later, price: 2500000, currency: 'UGX' as const, invoiceStatus: 'unpaid' as const,
      notes: 'Two mentions per episode', isActive: true,
    };

    // Not a Podcast admin: cannot create or read sponsorships.
    for (const who of [learner, shopAdmin, educator]) {
      await signIn(who.email);
      await assert.rejects(() => Sponsors.create({ ...base, sponsorName: `IT Sponsor bad ${suffix}`, scope: 'all' }), /Only a Podcast admin/);
      assert.equal((await Sponsors.list()).length, 0, 'non-admins see no sponsorships');
    }

    await signIn(podAdmin.email);
    const forEpisode = await Sponsors.create({ ...base, sponsorName: `IT Sponsor episode ${suffix}`, scope: 'episodes', episodeIds: [talkId] });
    assert.match(forEpisode.invoiceNumber, /^SPN-\d{6}-[0-9A-F]{6}$/, 'an invoice number is created');
    assert.equal(forEpisode.invoiceStatus, 'unpaid');
    const forCategory = await Sponsors.create({ ...base, sponsorName: `IT Sponsor category ${suffix}`, scope: 'category', category: 'tech' });
    const future = await Sponsors.create({
      ...base, sponsorName: `IT Sponsor future ${suffix}`, scope: 'all',
      startsOn: later, endsOn: later,
    });
    const off = await Sponsors.create({ ...base, sponsorName: `IT Sponsor off ${suffix}`, scope: 'all', isActive: false });
    await assert.rejects(
      () => Sponsors.create({ ...base, sponsorName: `IT Sponsor dates ${suffix}`, scope: 'all', startsOn: later, endsOn: today }),
      /end date/
    );
    await assert.rejects(
      () => Sponsors.create({ ...base, sponsorName: `IT Sponsor dup ${suffix}`, scope: 'all', invoiceNumber: forEpisode.invoiceNumber }),
      /invoice number is already used/
    );

    // Paid: who and when are recorded by the database; undo clears them.
    await Sponsors.setInvoiceStatus(forEpisode.id, 'paid');
    let row: { paid_at: unknown; paid_by: unknown; created_by?: unknown } = (await admin.from('podcast_sponsorships').select('paid_at, paid_by, created_by').eq('id', forEpisode.id).single()).data!;
    assert.ok(row.paid_at, 'paid time recorded');
    assert.equal(row.paid_by, podAdmin.id);
    assert.equal(row.created_by, podAdmin.id);
    await Sponsors.setInvoiceStatus(forEpisode.id, 'unpaid');
    row = (await admin.from('podcast_sponsorships').select('paid_at, paid_by').eq('id', forEpisode.id).single()).data!;
    assert.equal(row.paid_at, null);
    assert.equal(row.paid_by, null);

    // Visitors: only running, switched-on sponsorships, and only the public columns.
    await A.signOut(auth).catch(() => undefined);
    const anon = createClient(k.url, k.publishable, { auth: { persistSession: false } });
    const direct = await anon.from('podcast_sponsorships').select('*');
    assert.equal((direct.data || []).length, 0, 'visitors cannot read the table');
    const rpc = await anon.rpc('active_podcast_sponsors');
    assert.equal(rpc.error, null);
    const mine = (rpc.data as Array<Record<string, unknown>>).filter((r) => String(r.sponsor_name).endsWith(suffix));
    const names = mine.map((r) => r.sponsor_name).sort();
    assert.deepEqual(names, [`IT Sponsor category ${suffix}`, `IT Sponsor episode ${suffix}`].sort(), 'future and switched-off sponsors are hidden');
    for (const r of mine) {
      assert.deepEqual(Object.keys(r).sort(), ['category', 'episode_ids', 'id', 'logo_url', 'scope', 'sponsor_name', 'website_url']);
    }
    const visible = await Sponsors.listActivePublic();
    const ep = visible.find((v) => v.id === forEpisode.id)!;
    const cat = visible.find((v) => v.id === forCategory.id)!;
    assert.ok(sponsorCoversEpisode(ep, { id: talkId, podcastCategory: 'sports_tech' }));
    assert.ok(!sponsorCoversEpisode(cat, { id: talkId, podcastCategory: 'sports_tech' }), 'a Tech sponsor is not on a Sports Tech episode');
    assert.ok(!visible.some((v) => v.id === future.id || v.id === off.id));

    // Podcast admin deletes one.
    await signIn(podAdmin.email);
    await Sponsors.remove(off.id);
    assert.ok(!(await Sponsors.list()).some((s) => s.id === off.id));
  });

  await t.test('admin ends the episode with a recording, then deletes it with its chat', async () => {
    await signIn(podAdmin.email);
    await P.updateSportechTalkStatus(talkId, 'ended', { recordingUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    let { data } = await admin.from('sportech_talks').select('status,ended_at,recording_url').eq('id', talkId).single();
    assert.equal(data?.status, 'ended');
    assert.ok(data?.ended_at, 'end time recorded');
    assert.ok(data?.recording_url, 'recording stored');

    await P.deleteSportechTalk(talkId);
    ({ data } = await admin.from('sportech_talks').select('id').eq('id', talkId).maybeSingle());
    assert.equal(data, null, 'episode deleted');
    const { count } = await admin.from('sportech_talk_messages').select('id', { count: 'exact', head: true }).eq('talk_id', talkId);
    assert.equal(count, 0, 'its chat went with it');
  });
});
