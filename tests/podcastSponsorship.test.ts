import test from 'node:test';
import assert from 'node:assert/strict';
import {
  friendlySponsorshipError,
  kampalaToday,
  sponsorCoversEpisode,
  sponsorshipInvoiceHtml,
  sponsorshipRunState,
  sponsorshipsToCsv,
  type PodcastSponsorship,
} from '../src/services/podcastSponsorshipService';

const label = (c: string) => ({ tech: 'Tech', sports: 'Sports', sports_tech: 'Sports Tech' }[c] || c);
const sample: PodcastSponsorship = {
  id: 's1', sponsorName: '<b>Acme</b>', logoUrl: '', websiteUrl: '', contactName: '=HYPERLINK("x")',
  contactEmail: 'a@example.test', contactPhone: '', scope: 'category', category: 'tech', episodeIds: [],
  startsOn: '2026-12-01', endsOn: '2026-12-31', price: 1500000, currency: 'UGX', invoiceNumber: 'SPN-1',
  invoiceStatus: 'unpaid', paidAt: null, notes: 'Line one\n<script>x</script>', isActive: true, createdAt: null,
};

test('sponsor coverage by scope', () => {
  assert.ok(sponsorCoversEpisode({ scope: 'all', category: null, episodeIds: [] }, { id: 'e1' }));
  assert.ok(sponsorCoversEpisode({ scope: 'category', category: 'tech', episodeIds: [] }, { id: 'e1', podcastCategory: 'tech' }));
  assert.ok(!sponsorCoversEpisode({ scope: 'category', category: 'tech', episodeIds: [] }, { id: 'e1', podcastCategory: 'sports' }));
  assert.ok(!sponsorCoversEpisode({ scope: 'category', category: 'tech', episodeIds: [] }, { id: 'e1' }));
  assert.ok(sponsorCoversEpisode({ scope: 'episodes', category: null, episodeIds: ['e1'] }, { id: 'e1' }));
  assert.ok(!sponsorCoversEpisode({ scope: 'episodes', category: null, episodeIds: ['e2'] }, { id: 'e1' }));
});

test('run state uses the dates and the on/off switch', () => {
  assert.equal(sponsorshipRunState(sample, '2026-12-15'), 'running');
  assert.equal(sponsorshipRunState(sample, '2026-11-30'), 'upcoming');
  assert.equal(sponsorshipRunState(sample, '2027-01-01'), 'ended');
  assert.equal(sponsorshipRunState({ ...sample, isActive: false }, '2026-12-15'), 'off');
  assert.equal(kampalaToday(new Date('2026-12-20T22:30:00Z')), '2026-12-21', 'Kampala is 3 hours ahead');
});

test('invoice escapes text and spreadsheet blocks formulas', () => {
  const html = sponsorshipInvoiceHtml(sample, label, '2026-12-20');
  assert.ok(!html.includes('<b>Acme</b>') && html.includes('&lt;b&gt;Acme&lt;/b&gt;'));
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('USh 1,500,000') && html.includes('Tech episodes') && html.includes('Not paid yet'));
  const csv = sponsorshipsToCsv([sample], label);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('"Tech episodes"'));
});

test('plain messages for database refusals', () => {
  assert.match(friendlySponsorshipError('new row violates row-level security policy'), /Only a Podcast admin/);
  assert.match(friendlySponsorshipError('duplicate key value violates unique constraint "podcast_sponsorships_invoice_number_key"'), /already used/);
  assert.match(friendlySponsorshipError('violates check constraint "podcast_sponsorships_website_url_check"'), /https/);
});
