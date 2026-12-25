import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { catalogueSportOptions, defaultCatalogueView, sportDisplayName } from '../src/utils/catalogueView';

const cat = (...names: string[]) => names.map((category) => ({ category }));

describe('course catalogue (polish 9b)', () => {
  it('builds the sport filter from the courses when no sports list is set up', () => {
    const courses = [{ sportId: 'running' }, { sportId: 'football' }, { sportId: 'football' }, { sportId: 'all-sports' }, {}];
    assert.deepEqual(catalogueSportOptions(courses, []), [
      { id: 'football', name: 'Football' },
      { id: 'running', name: 'Running' },
    ]);
  });

  it('keeps the managed sports and their names first, without repeats', () => {
    const sports = [{ id: 'rugby', name: 'Rugby' }, { id: 'football', name: 'Football (Soccer)' }];
    assert.deepEqual(catalogueSportOptions([{ sportId: 'football' }, { sportId: 'table-tennis' }], sports), [
      ...sports,
      { id: 'table-tennis', name: 'Table Tennis' },
    ]);
    assert.equal(sportDisplayName('football', sports), 'Football (Soccer)');
    assert.equal(sportDisplayName('all-sports', sports), '');
  });

  it('keeps a sport chosen elsewhere in the list', () => {
    assert.deepEqual(catalogueSportOptions([], [], 'netball'), [{ id: 'netball', name: 'Netball' }]);
  });

  it('opens as one grid only when most categories have a single course', () => {
    assert.equal(defaultCatalogueView(cat('A', 'B', 'C')), 'grid');
    assert.equal(defaultCatalogueView(cat('A', 'a', 'B', 'C')), 'grid');
    assert.equal(defaultCatalogueView(cat('A', 'A', 'B')), 'grouped');
    assert.equal(defaultCatalogueView(cat('A', 'A', 'B', 'B', 'C')), 'grouped');
    assert.equal(defaultCatalogueView([]), 'grouped');
  });
});
