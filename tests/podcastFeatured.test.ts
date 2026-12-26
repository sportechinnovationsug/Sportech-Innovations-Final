import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bySoonest, defaultEpisodeGrouping, orderFeaturedSlides, startsInLabel, usedValues } from '../src/utils/podcastFeatured';

const slide = (id: string, slideKind: string, status?: string, featured = false) => ({
  id,
  slideKind,
  talkRef: status ? { status, featured } : undefined,
});

describe('Podcast featured card (polish 10b)', () => {
  it('puts live first, then featured, then playable, then upcoming', () => {
    const order = orderFeaturedSlides([
      slide('soon', 'scheduled_talk', 'scheduled', true),
      slide('poster', 'upcoming_poster'),
      slide('b', 'audio_episode', 'recorded'),
      slide('clip', 'video_highlight'),
      slide('a', 'audio_episode', 'recorded', true),
      slide('live', 'live_talk', 'live'),
    ]).map((s) => s.id);
    assert.deepEqual(order, ['live', 'a', 'b', 'clip', 'soon', 'poster']);
  });

  it('never changes by itself: the page has no slide timer', () => {
    assert.doesNotMatch(fs.readFileSync('src/pages/SportechTalksPage.tsx', 'utf8'), /setInterval/);
  });
});

describe('Podcast audio and upcoming cards (polish 10c)', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');

  it('says how soon a session starts in plain words', () => {
    assert.equal(startsInLabel('2027-01-09T14:00:00Z', now), 'in 15 days');
    assert.equal(startsInLabel('2026-12-26T13:00:00Z', now), 'in 1 day');
    assert.equal(startsInLabel('2026-12-25T15:30:00Z', now), 'in 3 hours');
    assert.equal(startsInLabel('2026-12-25T11:00:00Z', now), 'starting soon');
    assert.equal(startsInLabel(undefined, now), '');
    assert.equal(startsInLabel('soon', now), '');
  });

  it('lists the soonest session first and undated ones last', () => {
    const list = [{ id: 'none' }, { id: 'late', scheduledStart: '2027-02-01' }, { id: 'early', scheduledStart: '2027-01-01' }];
    assert.deepEqual([...list].sort(bySoonest).map((x) => x.id), ['early', 'late', 'none']);
  });

  it('opens audio and upcoming cards from a real button on the title', () => {
    const page = fs.readFileSync('src/pages/SportechTalksPage.tsx', 'utf8');
    const part = page.slice(page.indexOf('2C. AUDIO PODCASTS'), page.indexOf('4. FILTERABLE ALL'));
    assert.doesNotMatch(part, /<article[^>]*onClick/);
    assert.match(part, /renderAudioCard/);
    assert.match(page, /const renderCardTitle[\s\S]{0,500}data-card-target/);
  });
});

describe('Podcast episode list (polish 10d)', () => {
  it('offers only filter choices that some episode has', () => {
    assert.deepEqual(usedValues(['Luganda', 'English', 'english ', undefined, '']), ['English', 'Luganda']);
    assert.deepEqual(usedValues([]), []);
  });

  it('keeps a value picked in the Explore menu, even when no episode has it yet', () => {
    assert.deepEqual(usedValues(['Rugby'], 'Football'), ['Football', 'Rugby']);
    assert.deepEqual(usedValues(['Rugby'], 'rugby'), ['Rugby']);
  });

  it('groups by category only when the list is long', () => {
    assert.equal(defaultEpisodeGrouping(6), 'none');
    assert.equal(defaultEpisodeGrouping(10), 'category');
  });
});

describe('Podcast videos, shorts and loading (polish 10e)', () => {
  const page = fs.readFileSync('src/pages/SportechTalksPage.tsx', 'utf8');

  it('has no card that opens only by mouse', () => {
    assert.doesNotMatch(page, /<article[^>]*onClick/);
  });

  it('says episodes are loading instead of showing none', () => {
    assert.match(page, /\{!loading && currentHeroSlide && \(/);
    assert.match(page, /\{!loading && <span[^>]*>\(\{count\}\)/);
  });
});
