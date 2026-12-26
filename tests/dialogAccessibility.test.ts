/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Task 9.8a: customer-facing pop-up windows move keyboard focus inside, keep Tab inside,
// close on Escape and give focus back (src/hooks/useDialogA11y.ts).
const WINDOWS = [
  'src/components/AuthModal.tsx',
  'src/components/PasswordRecoveryModal.tsx',
  'src/components/ConfirmDialogModal.tsx',
  'src/components/EnquiryModal.tsx',
  'src/components/AccountSettingsModal.tsx',
  'src/components/modals/PlatformChooserModal.tsx',
  'src/components/modals/AppAccessGateModal.tsx',
  'src/components/modals/LegalPolicyModal.tsx',
  'src/components/common/ShareContentModal.tsx',
  'src/components/shop/ShopCartDrawer.tsx',
  'src/components/shop/ShopCheckoutModal.tsx',
  'src/components/shop/ShopOrderConfirmationModal.tsx',
  'src/components/shop/ShopProductDetailModal.tsx',
  'src/components/education/CourseUnitOrderModal.tsx',
  'src/components/education/TranscriptModal.tsx',
  'src/components/education/CertificateAwardModal.tsx',
  'src/components/talks/SportechTalkPlayerModal.tsx',
  'src/components/talks/TalkShowcaseLightboxModal.tsx',
];

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('Pop-up windows are usable with a keyboard (task 9.8a)', () => {
  for (const rel of WINDOWS) {
    it(`${path.basename(rel)} is a named modal dialog with keyboard focus handling`, () => {
      const src = read(rel);
      assert.match(src, /useDialogA11y\(dialogRef, \{\s*active: /);
      assert.match(src, /ref=\{dialogRef\}/);
      assert.match(src, /role="dialog"/);
      assert.match(src, /aria-modal="true"/);
      assert.match(src, /aria-label(ledby)?=/);
      // The window must close on Escape: through the helper or its own key handler.
      assert.ok(/onClose: /.test(src) || /key === 'Escape'/.test(src), 'closes on Escape');
    });
  }

  it('the helper traps Tab, closes the top-most window on Escape and restores focus', () => {
    const hook = read('src/hooks/useDialogA11y.ts');
    assert.match(hook, /event\.key === 'Escape'/);
    assert.match(hook, /event\.key !== 'Tab'/);
    assert.match(hook, /openStack/);
    assert.match(hook, /opener\.focus/);
  });
});
