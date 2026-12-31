import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playerGuard } from '../src/hooks/useContentDownloads';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('a player has no download button or "Save as" menu, unless downloading is allowed', () => {
  const guard = playerGuard(false) as { controlsList?: string; onContextMenu?: unknown };
  assert.equal(guard.controlsList, 'nodownload');
  assert.equal(typeof guard.onContextMenu, 'function');
  assert.deepEqual(playerGuard(true), {});
});

test('every player and viewer of course content follows the permission', () => {
  for (const file of ['UnitRichContentViewer', 'InAppMediaViewerModal', 'StudyMaterialModal']) {
    const code = read(`src/components/education/${file}.tsx`);
    const players = code.match(/<(video|audio)\n/g) || [];
    assert.ok(players.length > 0, file);
    assert.equal((code.match(/\{\.\.\.playerGuard\(canDownload\)\}/g) || []).length, players.length, file);
    assert.match(code, /usePrintGuard\(/, file);
  }
  assert.match(read('src/components/education/NotesPdf.tsx'), /\{canDownload && <div[\s\S]*Download PDF[\s\S]*Print/);
});

test('the permission is a column of the admin that only the database reads', () => {
  const sql = read('supabase/migrations/20261231000072_content_downloads.sql');
  assert.match(sql, /can_download_content boolean not null default false/);
  assert.match(sql, /revoke all on function public\.can_download_course_content\(\) from public, anon/);
  assert.doesNotMatch(read('src/hooks/useContentDownloads.ts'), /profile/);
});
