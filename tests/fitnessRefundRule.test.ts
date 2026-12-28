// Fitness piece F17a: the refund rule says the same everywhere, and visitors do not read about Fitness yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REFUND_RULE, refundFacts } from '../src/services/fitness/refundRule';
import { ALL_FAQS } from '../src/help/helpFaqs';
import { findArticle } from '../src/help/helpContent';

const read = (p: string) => fs.readFileSync(p, 'utf8').replace(/\s+/g, ' ');

test('one rule, in the Terms, before paying, in the Help Centre and for the administrator', () => {
  assert.match(REFUND_RULE, /full refund within 7 days of paying, if no more than 2 training days after the free one/);
  for (const f of ['fitness/FitnessLegalTexts', 'fitness/FitnessBuy', 'admin/FitnessPaymentsSection']) assert.match(read(`src/components/${f}.tsx`), /\{REFUND_RULE\}/, f);
  assert.ok(JSON.stringify(findArticle('fitness-pay')).includes(REFUND_RULE));
  assert.ok(ALL_FAQS.some((f) => f.answer === REFUND_RULE));
});

test('the administrator reads what the rule says', () => {
  const paid = '2026-12-28T09:00:00Z';
  const soon = refundFacts(paid, 2, new Date('2027-01-04T08:59:00Z'));
  assert.ok(soon.trained && soon.inTime);
  assert.match(soon.text, /^2 training days finished after the free one\. Full refund if asked for before 4 January/);
  assert.match(soon.text, /12:00/, 'the time in Kampala');
  assert.equal(refundFacts(paid, 0, new Date('2027-01-04T09:01:00Z')).inTime, false);
  assert.match(refundFacts(paid, 0, new Date(paid)).text, /^No training day finished/);
  assert.match(refundFacts(paid, 1, new Date(paid)).text, /^1 training day finished/);
  assert.match(refundFacts(paid, 3, new Date(paid)).text, /no refund/);
});

test('the legal texts name Fitness only for people who can open it', () => {
  const modal = read('src/components/modals/LegalPolicyModal.tsx');
  assert.match(modal, /\{showFitness && <FitnessPrivacyText \/>\}/);
  assert.match(modal, /\{showFitness && <FitnessTermsText \/>\}/);
  const open = modal.replace(/import [^;]+;/g, '').replace(/\{showFitness \?[^}]+\}/g, '').replace(/\{showFitness && <\w+ \/>\}/g, '').replace(/const showFitness = useCanOpenFitness\(\);/, '');
  assert.doesNotMatch(open, /fitness/i);
});

test('piece F17a-2: "You keep it" is what the screens and the Terms say', () => {
  assert.match(read('src/components/fitness/FitnessLegalTexts.tsx'), /take it off the list, you keep the last checked version/);
  assert.match(JSON.stringify(findArticle('fitness-pay')), /you keep the last checked version/);
  assert.match(read('src/components/fitness/FitnessProgrammeView.tsx'), /page\.kept && [\s\S]*You have this programme, so you keep it\./);
  assert.match(read('src/components/admin/FitnessProgrammeReview.tsx'), /isChecker && p\.keptAt && !p\.closedAt/);
});
