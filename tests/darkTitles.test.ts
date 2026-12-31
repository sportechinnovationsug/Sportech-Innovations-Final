// Titles are black unless they say otherwise (src/index.css), so a title on a dark background must name its color.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const FILES: Record<string, number> = {
  'admin/PlatformServiceAdminTab.tsx': 1, 'admin/CompanyAdminTab.tsx': 1, 'admin/TalkShowcaseAdminSection.tsx': 1,
  'admin/InnovationsAdminTab.tsx': 1, 'admin/AdminAccountsTab.tsx': 1, 'admin/SportechTalksAdminTab.tsx': 1,
  'education/CertificateVerificationPage.tsx': 1, 'education/InAppMediaViewerModal.tsx': 3, 'modals/BrandEditorModal.tsx': 1,
};

test('titles on dark backgrounds are white, and none is left without a color', () => {
  for (const [file, least] of Object.entries(FILES)) {
    const titles = fs.readFileSync(`src/components/${file}`, 'utf8').match(/<h[1-6][^>]*className="[^"]*"/g) || [];
    assert.ok(titles.filter((t) => /\btext-white\b/.test(t)).length >= least, file);
    for (const t of titles) assert.match(t, /\btext-(white|black|slate|gray|stone|zinc|neutral|blue|sky|amber|emerald|green|red|rose|indigo|\[#)/, `${file}: ${t}`);
  }
});
