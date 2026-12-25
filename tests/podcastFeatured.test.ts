import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { orderFeaturedSlides } from '../src/utils/podcastFeatured';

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
