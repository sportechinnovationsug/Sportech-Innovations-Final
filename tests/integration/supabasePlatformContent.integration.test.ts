/**
 * Sportech Innovations platform content on the Supabase backend, exercised
 * through the SAME service functions the app calls (educationService), against
 * a running stack: page content, navigation menu, services, newsroom, company
 * pages, branding, partner/sport logos and the public enquiry form.
 *
 *   SUPABASE_IT=1 npx tsx --test tests/integration/supabasePlatformContent.integration.test.ts
 *
 * Uses SUPABASE_IT_URL / _PUBLISHABLE_KEY / _SECRET_KEY if set (else the local
 * stack). Every row it creates is removed afterwards.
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

/** Minimal browser storage so the service's caches work under Node. */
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

test('Innovations platform content on Supabase', { skip: !enabled && 'set SUPABASE_IT=1 to run' }, async (t) => {
  const k = keys();
  process.env.VITE_BACKEND_PROVIDER = 'supabase';
  process.env.VITE_SUPABASE_URL = k.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = k.publishable;
  installStorage();

  const A = await import('../../src/backend/compat/auth');
  const { auth } = await import('../../src/backend/compat/instances');
  const { educationService: S } = await import('../../src/services/educationService');
  const { createClient } = await import('@supabase/supabase-js');
  const admin = createClient(k.url, k.secret, { auth: { persistSession: false } });

  const suffix = Date.now().toString(36);
  const password = 'Platform-Passw0rd!' + suffix;
  const userIds: string[] = [];
  const cleanup: [string, string, string][] = []; // table, column, value

  async function makeAdmin(label: string, platforms: string[]): Promise<string> {
    const email = `it-${label}-${suffix}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { sportech_signup: { adult: 'yes' } } });
    if (error) throw error;
    const id = data.user.id;
    userIds.push(id);
    const p = await admin.from('profiles').insert({ id, app_uid: id, email, role: 'admin', display_name: label });
    if (p.error) throw p.error;
    const a = await admin.from('admins').insert({ id, email, status: 'active', assigned_platforms: platforms });
    if (a.error) throw a.error;
    return email;
  }

  // Snapshot the platform rows that exist before the test, to restore them afterwards.
  const tables = [
    ['site_content', 'page_id'],
    ['innovations_nav', 'id'],
    ['innovations_services', 'id'],
    ['news_categories', 'id'],
    ['news_articles', 'id'],
    ['site_branding', 'id'],
    ['company_categories', 'id'],
    ['company_entries', 'id'],
  ] as const;
  const before: Record<string, Set<string>> = {};
  for (const [table, col] of tables) {
    const { data } = await admin.from(table).select(col);
    before[table] = new Set((data || []).map((r: Record<string, string>) => r[col]));
  }

  t.after(async () => {
    await A.signOut(auth).catch(() => undefined);
    for (const [table, col, value] of cleanup) await admin.from(table).delete().eq(col, value);
    // Remove anything the test seeded that was not there before.
    for (const [table, col] of tables) {
      const { data } = await admin.from(table).select(col);
      const added = (data || []).map((r: Record<string, string>) => r[col]).filter((v) => !before[table].has(v));
      if (added.length) await admin.from(table).delete().in(col, added);
    }
    for (const id of userIds) {
      await admin.from('admins').delete().eq('id', id);
      await admin.from('notifications').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  const dbUrl = process.env.SUPABASE_IT_DB_URL || (process.env.SUPABASE_IT_URL ? '' : 'postgresql://postgres:postgres@127.0.0.1:54322/postgres');
  const psql = (sql: string) => execFileSync('psql', [dbUrl, '-Atc', sql], { encoding: 'utf8' });
  const superEmail = `it-super-${suffix}@example.test`;
  if (dbUrl) {
    const { data, error } = await admin.auth.admin.createUser({ email: superEmail, password, email_confirm: true, user_metadata: { sportech_signup: { adult: 'yes' } } });
    if (error) throw error;
    userIds.push(data.user.id);
    await admin.from('profiles').insert({ id: data.user.id, app_uid: data.user.id, email: superEmail, role: 'admin' });
    psql(`insert into private.super_admin_emails (email) values ('${superEmail}') on conflict do nothing`);
    t.after(() => void psql(`delete from private.super_admin_emails where email = '${superEmail}'`));
  }

  const innovationsAdmin = await makeAdmin('innov', ['sportech-innovations']);
  const shopAdmin = await makeAdmin('shopadm', ['sportech-shop']);

  await t.test('visitor: reads public content and can send an enquiry', async () => {
    const pages = await S.getAllSitePagesContent();
    assert.ok(pages.home && pages.innovations, 'page content (defaults or saved) is returned');
    assert.ok(Array.isArray(await S.getInnovationsNavItems()));
    assert.ok(Array.isArray(await S.getNewsArticles()));
    const res = await S.submitEnquiry({
      name: 'Visitor Test',
      email: `visitor-${suffix}@example.test`,
      serviceId: 'sportech-innovations',
      subject: 'Integration test',
      message: 'Hello from the platform content test.',
    } as never);
    assert.equal(res.success, true, res.message);
    const { data } = await admin.from('enquiries').select('id,status').eq('email', `visitor-${suffix}@example.test`);
    assert.equal(data?.length, 1, 'enquiry stored');
    assert.equal(data?.[0].status, 'new');
    cleanup.push(['enquiries', 'id', data![0].id]);
  });

  await t.test('visitor: cannot change platform content', async () => {
    await assert.rejects(S.saveInnovationsNavItem({ label: 'Hack', href: '#', order: 1 } as never));
  });

  await t.test('Innovations admin: edits pages, menu, services, newsroom, branding, logos', async () => {
    await A.signInWithEmailAndPassword(auth, innovationsAdmin, password);

    const pages = await S.getAllSitePagesContent();
    const home = { ...pages.home, heroTitle: `IT hero ${suffix}` } as typeof pages.home;
    await S.saveSitePageContent('home', home, auth.currentUser!.uid);
    const { data: saved } = await admin.from('site_content').select('data').eq('page_id', 'home').single();
    assert.equal((saved?.data as { heroTitle?: string }).heroTitle, `IT hero ${suffix}`, 'home page saved');

    const nav = await S.saveInnovationsNavItem({ label: `IT link ${suffix}`, href: '/it', order: 99 } as never);
    assert.ok(nav.id);
    const { data: navRow } = await admin.from('innovations_nav').select('id').eq('id', nav.id);
    assert.equal(navRow?.length, 1, 'menu item stored');
    await S.deleteInnovationsNavItem(nav.id);
    const { data: navGone } = await admin.from('innovations_nav').select('id').eq('id', nav.id);
    assert.equal(navGone?.length, 0, 'menu item deleted');

    const services = await S.getInnovationsServices();
    assert.ok(Array.isArray(services));

    const cat = await S.saveNewsCategory({ name: `IT news ${suffix}` } as never);
    const article = await S.saveNewsArticle({
      title: `IT article ${suffix}`,
      summary: 'Integration test article.',
      body: 'Body text.',
      categoryId: cat.id,
      status: 'published',
    } as never);
    assert.ok(article.id);
    const { data: art } = await admin.from('news_articles').select('id').eq('id', article.id);
    assert.equal(art?.length, 1, 'article stored');
    await S.deleteNewsArticle(article.id);
    await S.deleteNewsCategory(cat.id);

    const logo = await S.savePartnerLogo({ name: `IT partner ${suffix}`, logoUrl: 'https://example.com/logo.png' } as never);
    assert.ok(logo.id);
    cleanup.push(['partner_logos', 'id', logo.id]);
    await S.deletePartnerLogo(logo.id);
    const { data: logoGone } = await admin.from('partner_logos').select('id').eq('id', logo.id);
    assert.equal(logoGone?.length, 0, 'partner logo deleted');

    const sport = await S.saveSportLogo({ name: `IT sport ${suffix}`, logoUrl: 'https://example.com/s.png', sortOrder: 1, isActive: true } as never);
    cleanup.push(['sport_logos', 'id', sport.id]);
    await S.updateSportLogo(sport.id, { name: `IT sport 2 ${suffix}` } as never);
    const { data: sportRow } = await admin.from('sport_logos').select('name').eq('id', sport.id).single();
    assert.equal(sportRow?.name, `IT sport 2 ${suffix}`, 'sport logo updated');
    await S.deleteSportLogo(sport.id);

    const branding = await S.getSiteBranding();
    const { DEFAULT_BRANDING } = await import('../../src/utils/branding');
    const original = branding['sportech-innovations'] || DEFAULT_BRANDING['sportech-innovations'];
    const { data: brandBefore } = await admin.from('site_branding').select('*').eq('id', 'sportech-innovations');
    await S.saveSiteBrandingEntry('sportech-innovations', { ...original, mainTitle: `IT ${suffix}` } as never, auth.currentUser!.uid);
    const { data: b } = await admin.from('site_branding').select('main_title').eq('id', 'sportech-innovations');
    assert.equal(b?.[0]?.main_title, `IT ${suffix}`, 'branding saved');
    // put the branding back exactly as it was (removed by the after-hook if it did not exist)
    if (brandBefore?.length) await admin.from('site_branding').upsert(brandBefore[0]);

    // live updates: an open page sees an edit without reloading
    const seen: string[] = [];
    const stop = S.subscribeAllSitePagesContent((c) => seen.push(String((c.home as { heroTitle?: string }).heroTitle)));
    await new Promise((r) => setTimeout(r, 2500));
    const pages2 = await S.getAllSitePagesContent();
    await S.saveSitePageContent('home', { ...pages2.home, heroTitle: `IT live ${suffix}` } as typeof pages2.home, auth.currentUser!.uid);
    for (let i = 0; i < 40 && !seen.includes(`IT live ${suffix}`); i++) await new Promise((r) => setTimeout(r, 250));
    stop();
    assert.ok(seen.includes(`IT live ${suffix}`), 'live update received');

    const restored = await S.restoreDefaultInnovationsNavItems();
    assert.ok(restored.length > 0, 'default menu restored');

    const enquiries = await S.getAllEnquiries();
    assert.ok(enquiries.some((e) => e.email === `visitor-${suffix}@example.test`), 'admin sees the enquiry');

    await A.signOut(auth);
  });

  await t.test('company pages: super admin only', { skip: !dbUrl && 'needs SUPABASE_IT_DB_URL' }, async () => {
    await A.signInWithEmailAndPassword(auth, innovationsAdmin, password);
    await assert.rejects(S.saveCompanyCategory({ name: `IT denied ${suffix}` } as never), 'Innovations admin may not edit company pages');
    await A.signOut(auth);
    await A.signInWithEmailAndPassword(auth, superEmail, password);
    const cat = await S.saveCompanyCategory({ name: `IT company ${suffix}` } as never);
    const entry = await S.saveCompanyEntry({
      categoryId: cat.id, categoryName: cat.name, categorySlug: cat.slug,
      title: `IT entry ${suffix}`, summary: 'Summary', body: 'Body', publicationStatus: 'published',
    } as never);
    const { data } = await admin.from('company_entries').select('id').eq('id', entry.id);
    assert.equal(data?.length, 1, 'company entry stored');
    await S.deleteCompanyEntry(entry.id);
    await S.deleteCompanyCategory(cat.id);
    await A.signOut(auth);
  });

  await t.test('Shop admin: cannot change Innovations menu or services', async () => {
    await A.signInWithEmailAndPassword(auth, shopAdmin, password);
    await assert.rejects(
      S.saveSiteBrandingEntry('sportech-innovations', { name: 'x' } as never),
      'Shop admin may not change Innovations branding',
    );
    await assert.rejects(S.saveInnovationsNavItem({ label: `Shop try ${suffix}`, href: '#', order: 1 } as never));
    await assert.rejects(
      S.saveSitePageContent('innovations', (await S.getAllSitePagesContent()).innovations, auth.currentUser!.uid),
    );
    await A.signOut(auth);
  });

  await t.test('task 7.2: admins limited to their own service', async () => {
    const educationAdmin = await makeAdmin('eduadm', ['sportech-education']);
    await admin.from('admins').update({ assigned_services: ['all'] }).eq('email', educationAdmin);
    const noPlatformAdmin = await makeAdmin('noplat', []);

    // One enquiry per service, plus one error report.
    const mine = { shop: '', innov: '', code: '' };
    for (const [key, service] of [['shop', 'sportech-shop'], ['innov', 'sportech-innovations'], ['code', 'code-academy']] as const) {
      const { data, error } = await admin
        .from('enquiries')
        .insert({ name: 'IT', email: `it-enq-${key}-${suffix}@example.test`, service_id: service, message: 'Scoping test' })
        .select('id')
        .single();
      if (error) throw error;
      mine[key] = data.id;
      cleanup.push(['enquiries', 'id', data.id]);
    }
    const reportId = `itreport${suffix}`;
    const rep = await admin.from('error_reports').insert({
      id: reportId, title: 'IT report', severity: 'error', status: 'open',
      user_message: 'm', technical_details: 't', how_to_fix: 'h', user_email: `it-user-${suffix}@example.test`,
    });
    if (rep.error) throw rep.error;
    cleanup.push(['error_reports', 'id', reportId]);

    const { createClient: cc } = await import('@supabase/supabase-js');
    const as = async (email: string) => {
      const c = cc(k.url, k.publishable, { auth: { persistSession: false } });
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const { data: enq } = await c.from('enquiries').select('id').in('id', Object.values(mine));
      const { data: reps } = await c.from('error_reports').select('id').eq('id', reportId);
      return { c, enquiries: new Set((enq || []).map((r) => r.id)), reports: (reps || []).length };
    };

    const shop = await as(shopAdmin);
    assert.deepEqual([...shop.enquiries], [mine.shop], 'Shop admin sees only Shop enquiries');
    assert.equal(shop.reports, 0, 'Shop admin cannot read error reports');
    const upd = await shop.c.from('enquiries').update({ status: 'in_review' }).eq('id', mine.innov).select('id');
    assert.equal(upd.data?.length || 0, 0, 'Shop admin cannot change an Innovations enquiry');

    const innov = await as(innovationsAdmin);
    assert.deepEqual([...innov.enquiries], [mine.innov], 'Innovations admin sees only Innovations enquiries');

    const edu = await as(educationAdmin);
    assert.deepEqual([...edu.enquiries], [mine.code], 'Education admin sees only academy enquiries');
    assert.equal(edu.reports, 0, 'Education admin cannot read error reports');
    const pageTry = await edu.c.from('site_content').upsert({ page_id: 'innovations', data: {} }).select('page_id');
    assert.ok(pageTry.error || !pageTry.data?.length, 'Education admin cannot edit the parent site page');
    const brandTry = await edu.c.from('site_branding').update({ main_title: 'Hack' }).eq('id', 'sportech-innovations').select('id');
    assert.equal(brandTry.data?.length || 0, 0, 'Education admin cannot edit the parent brand');
    const { data: homeBefore } = await admin.from('site_content').select('data').eq('page_id', 'home').maybeSingle();
    const homeTry = await edu.c.from('site_content').upsert({ page_id: 'home', data: homeBefore?.data || {} }).select('page_id');
    assert.equal(homeTry.error, null, 'Education admin still edits the Education home page');

    const none = await as(noPlatformAdmin);
    assert.equal(none.enquiries.size, 0, 'admin with no service sees no enquiries');
    const noneTry = await none.c.from('site_content').upsert({ page_id: 'home', data: {} }).select('page_id');
    assert.ok(noneTry.error || !noneTry.data?.length, 'admin with no service has no Education rights');

    if (dbUrl) {
      const sup = await as(superEmail);
      assert.equal(sup.enquiries.size, 3, 'super admin sees every enquiry');
      assert.equal(sup.reports, 1, 'super admin reads error reports');
    }
  });

  await t.test('task 7.5: footer updates sign-ups are saved; only that service\'s admins read them', async () => {
    const { createClient: cc } = await import('@supabase/supabase-js');
    const shopEmail = `it-sub-shop-${suffix}@example.test`;
    const innovEmail = `it-sub-innov-${suffix}@example.test`;
    t.after(async () => {
      await admin.from('updates_signups').delete().in('email', [shopEmail, innovEmail]);
    });
    const visitor = cc(k.url, k.publishable, { auth: { persistSession: false } });

    // A visitor signs up twice (no error, one row) and cannot read the list.
    assert.equal((await visitor.rpc('subscribe_to_updates', { p_email: `  ${shopEmail.toUpperCase()} `, p_service: 'shop' })).error, null);
    assert.equal((await visitor.rpc('subscribe_to_updates', { p_email: shopEmail, p_service: 'shop' })).error, null, 'signing up again is quietly accepted');
    assert.equal((await visitor.rpc('subscribe_to_updates', { p_email: innovEmail, p_service: 'innovations' })).error, null);
    const { data: rows } = await admin.from('updates_signups').select('email, service, user_id').in('email', [shopEmail, innovEmail]);
    assert.equal(rows?.length, 2, 'one row per email and service, saved in lower case');
    assert.ok(rows!.every((r) => r.user_id === null), 'a visitor sign-up is not linked to an account');
    assert.ok((await visitor.rpc('subscribe_to_updates', { p_email: 'not-an-email', p_service: 'shop' })).error, 'invalid email refused');
    assert.ok((await visitor.rpc('subscribe_to_updates', { p_email: shopEmail, p_service: 'casino' })).error, 'unknown service refused');
    const { data: visitorSees } = await visitor.from('updates_signups').select('id');
    assert.equal(visitorSees?.length || 0, 0, 'a visitor cannot read the list');
    const direct = await visitor.from('updates_signups').insert({ email: `it-direct-${suffix}@example.test`, service: 'shop' });
    assert.ok(direct.error, 'nobody writes the table directly');

    const as = async (email: string) => {
      const c = cc(k.url, k.publishable, { auth: { persistSession: false } });
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const { data } = await c.from('updates_signups').select('email').in('email', [shopEmail, innovEmail]);
      return { c, seen: (data || []).map((r) => r.email).sort() };
    };
    const shop = await as(shopAdmin);
    assert.deepEqual(shop.seen, [shopEmail], 'Shop admin sees only Shop sign-ups');
    const innov = await as(innovationsAdmin);
    assert.deepEqual(innov.seen, [innovEmail], 'Innovations admin sees only Innovations sign-ups');
    const del = await shop.c.from('updates_signups').delete().eq('email', innovEmail).select('id');
    assert.equal(del.data?.length || 0, 0, 'Shop admin cannot remove an Innovations sign-up');
    const del2 = await shop.c.from('updates_signups').delete().eq('email', shopEmail).select('id');
    assert.equal(del2.data?.length, 1, 'Shop admin removes a Shop sign-up');
    if (dbUrl) {
      const sup = await as(superEmail);
      assert.deepEqual(sup.seen, [innovEmail], 'super admin sees every service');
    }
  });
});
