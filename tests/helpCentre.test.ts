/// <reference types="node" />
// Task 10.7a: one Help Centre for the whole web app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FIRST_TOPIC, HELP_ARTICLES, HELP_TOPICS, POPULAR, findArticle } from '../src/help/helpContent';
import { ALL_FAQS, FAQ_GROUPS, faqGroups, findFaqGroup } from '../src/help/helpFaqs';
import { nearly, searchHelp } from '../src/help/helpSearch';
import { SHOP_HELP_PAGES } from '../src/help/openHelp';
import { PASSWORD_MIN_LENGTH, IDLE_TIMEOUT_LEARNER_MS, IDLE_TIMEOUT_PRIVILEGED_MS } from '../src/utils/authSecurity';
import { UPLOAD_MAX_BYTES } from '../src/utils/fileSecurity';
import { percentageToGradeLetter } from '../src/utils/learnerProgressReporting';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const text = (id: string) => JSON.stringify(findArticle(id));

test('every link between answers leads somewhere', () => {
  const ids = HELP_ARTICLES.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'no id is used twice');
  for (const a of HELP_ARTICLES) {
    assert.ok(HELP_TOPICS.some((t) => t.id === a.topic));
    assert.ok(a.body.length > 0);
    assert.doesNotMatch(a.id, /^(home|topic-|contact|faq)/, 'these words are used for pages');
    for (const r of a.related || []) assert.ok(findArticle(r) && r !== a.id, `${a.id} -> ${r}`);
    assert.equal(JSON.stringify(a).split('**').length % 2, 1, `${a.id}: bold stars come in pairs`);
  }
  for (const t of HELP_TOPICS) assert.ok(HELP_ARTICLES.filter((a) => a.topic === t.id).length >= 2, t.id);
  for (const list of Object.values(POPULAR)) for (const id of list) assert.ok(findArticle(id), id);
  for (const id of Object.values(FIRST_TOPIC)) assert.ok(HELP_TOPICS.some((t) => t.id === id));
  for (const page of Object.values(SHOP_HELP_PAGES)) {
    assert.ok(page === 'contact' || findFaqGroup(page.replace(/^faq-/, '')) || findArticle(page) || HELP_TOPICS.some((t) => `topic-${t.id}` === page), page);
  }
});

test('people find the right answer with their own words', () => {
  const cases: [string, string][] = [
    ['how do i cancel my order', 'change-order'], ['where is my order', 'order-status'], ['forgot password', 'reset-password'],
    ['passwrd', 'reset-password'], ['certificate', 'certificate'], ['certifcate', 'certificate'], ['i cant log in', 'sign-in-problem'],
    ['refund course', 'refund-course'], ['return broken shoes', 'returns'], ['delivery fee', 'delivery'], ['delete my account', 'delete-account'],
    ['spam', 'no-email'], ['video not playing', 'video-problem'], ['my child', 'my-children'], ['under 18', 'under-18-join'],
    ['upload assignment', 'hand-in'], ['free trial', 'free-trial'], ['mobile money', 'pay-order'], ['jersey for my team', 'team-order'],
    ['be a guest', 'be-a-guest'], ['report bullying', 'report-concern'], ['course locked', 'course-locked'], ['fake certificate', 'verify-certificate'],
  ];
  for (const [query, id] of cases) {
    const top = searchHelp(query).articles.slice(0, 3).map((a) => a.id);
    assert.ok(top.includes(id), `"${query}" gives ${top.join(', ')}, not ${id}`);
  }
  assert.ok(!searchHelp('cancel order').articles.some((a) => a.id === 'delete-account'), 'weak matches stay out');
  assert.equal(searchHelp('zzqqxx').articles.length, 0);
  assert.equal(searchHelp('  ').articles.length, 0);
  assert.deepEqual(searchHelp('gift card', [{ id: '1', question: 'Do you sell gift cards?', answer: 'Not yet.' }]).faqs.length, 1);
  assert.ok(nearly('order', 'odrer') && nearly('order', 'oder') && !nearly('order', 'other'));
});

test('frequently asked questions cover every app, once each, and lead to full answers', () => {
  assert.deepEqual(FAQ_GROUPS.map((g) => g.id), ['general', 'education', 'podcast', 'shop', 'fitness', 'innovations']);
  for (const g of FAQ_GROUPS) {
    assert.ok(g.faqs.length >= 6, g.id);
    assert.ok(HELP_TOPICS.some((t) => t.id === g.topic));
  }
  assert.equal(new Set(ALL_FAQS.map((f) => f.question.toLowerCase())).size, ALL_FAQS.length);
  for (const f of ALL_FAQS) {
    assert.match(f.question, /\?$/, f.question);
    assert.ok(f.answer.length > 15 && f.answer.length < 330, f.question);
    if (f.more) assert.ok(findArticle(f.more), `${f.question} -> ${f.more}`);
  }
  assert.match(JSON.stringify(ALL_FAQS), new RegExp(`up to ${UPLOAD_MAX_BYTES.document / 1024} KB`));
  assert.doesNotMatch(JSON.stringify(ALL_FAQS), /accredited|guaranteed|24\/7/i);
  assert.ok(searchHelp('install app').faqs.some((f) => /install/.test(f.question)));
  assert.ok(searchHelp('luganda').faqs.length > 0);
});

test('the answers match what the app really does', () => {
  assert.match(text('create-account'), new RegExp(`At least ${PASSWORD_MIN_LENGTH} characters`));
  assert.match(text('signed-out'), new RegExp(`${IDLE_TIMEOUT_LEARNER_MS / 60000} minutes.*${IDLE_TIMEOUT_PRIVILEGED_MS / 60000} minutes`));
  assert.match(text('hand-in'), new RegExp(`${UPLOAD_MAX_BYTES.document / 1024} KB`));
  for (const [grade, low] of [['A+', 90], ['A', 80], ['B+', 75], ['B', 70], ['C+', 65], ['C', 60], ['D', 50]] as const) {
    assert.equal(percentageToGradeLetter(low), grade);
    assert.notEqual(percentageToGradeLetter(low - 1), grade);
    assert.match(text('grades'), new RegExp(`"${grade.replace('+', '\\+')}","${low} to`));
  }
  assert.match(text('refund-course'), /within 7 days of paying, as long as no certificate has been issued/);

  // Buttons and labels that the answers name must exist on the screens.
  const screens: Record<string, string[]> = {
    'src/pages/CourseDetailPage.tsx': ['What you need', 'Enrol for free', 'Pay per module', 'Pay another way', 'Start free trial', 'Unenrol from course'],
    'src/pages/LearnerDashboardPage.tsx': ['Complete module', 'Complete sub-module', 'Submit Task', 'Take Quiz', 'Study Material', 'View completion certificate', 'Full transcript (GPA)', 'Get module certificate', 'Revision Requested', 'Ask Instructor', 'Live lectures', 'Join Live Lecture Now', 'Unlock the next module'],
    'src/components/education/AssessmentHandInModal.tsx': ['Upload File', 'Share Link', 'Try again'],
    'src/components/education/MyMarks.tsx': ['My marks'],
    'src/components/education/FinalPanel.tsx': ['Final assessment', 'Start the final assessment', 'Send the link'],
    'src/components/education/FinalExam.tsx': ['Hand in the paper'],
    'src/components/education/ModuleProjectPanel.tsx': ['See the whole project', 'Choose this project', 'Hand in my project', 'Choose another project', 'Module project'],
    'src/components/AccountSettingsModal.tsx': ['Security &amp; 2FA', 'Change Account Password', 'Save Settings', 'Request Deletion', 'Permanently Delete My Account', 'Send Verification Email', 'Two-Factor Authentication (2FA)'],
    'src/components/AuthModal.tsx': ['Forgot password?', 'Create account'],
    'src/components/common/AccountMenuParts.tsx': ['Profile and settings'],
    'src/components/common/MyChildrenPanel.tsx': ['My children'],
    'src/components/shop/ShopCheckoutModal.tsx': ['Delivery to your door', 'Collect at a pickup point'],
    'src/components/shop/ShopOrderScheduleView.tsx': ['Cancel order'],
    'src/components/fitness/FitnessProgrammeView.tsx': ['Start training'],
    'src/components/fitness/FitnessTraining.tsx': ['Set done', 'Start the next set', '+15 seconds', 'Skip this exercise', 'Stop, and continue later', 'Finish here and mark the day as done'],
    'src/components/fitness/FitnessHealthCard.tsx': ['Answer again'],
    'src/components/fitness/ChildFitnessPart.tsx': ['Fitness health questions', 'Stop Fitness'],
    'src/components/fitness/FitnessBuy.tsx': ['Pay now online', 'Write to us', 'Who is it for?'],
    'src/components/fitness/FitnessTestView.tsx': ['Save my result'],
    'src/components/fitness/FitnessTopBar.tsx': ['My fitness', 'Fitness tests', 'Training programmes'],
  };
  const answers = JSON.stringify(HELP_ARTICLES);
  for (const [file, labels] of Object.entries(screens)) {
    const source = read(file);
    for (const label of labels) {
      assert.ok(source.includes(label), `${label} is no longer in ${file}: change the answer too`);
      assert.ok(answers.includes(label.replace('&amp;', '&')), `${label} is explained`);
    }
  }
});

test('all Help buttons open the same Help Centre, and nothing pretends to be a live chat', () => {
  for (const [file, service] of [
    ['src/components/TopNavbar.tsx', 'education'], ['src/pages/SportechTalksPage.tsx', 'podcast'],
    ['src/pages/SportechInnovationsPage.tsx', 'innovations'], ['src/components/fitness/FitnessTopBar.tsx', 'fitness'], ['src/components/shop/ShopTopHeader.tsx', 'shop'],
  ]) assert.match(read(file), new RegExp(`<HelpMenuPanel service="${service}"`), file);
  const help = fs.readdirSync('src/components/help').map((f) => read(`src/components/help/${f}`)).join('');
  assert.doesNotMatch(help, /On-Duty|setTimeout|Just now/);
  assert.match(help, /educationService\.submitEnquiry/, 'the message is really sent');
  assert.match(help, /const MAX_MESSAGE = 2000/, 'the longest message that can be saved');
  assert.match(read('supabase/migrations/20261217000006_platform_cms.sql'), /message text not null check \(char_length\(message\) between 1 and 2000\)/);
});

test('until Fitness opens, visitors find nothing about it', () => {
  for (const q of ['fitness', 'workout', 'health questions', 'my fitness', 'training programme', 'luganda']) {
    const r = searchHelp(q);
    assert.ok(!r.articles.some((a) => a.topic === 'fitness') && !JSON.stringify(r.faqs).includes('fitness-'), q);
  }
  assert.ok(!faqGroups(false).some((g) => g.id === 'fitness'));
  // The other answers do not name it either (piece F17 changes them).
  assert.doesNotMatch(JSON.stringify([HELP_ARTICLES.filter((a) => a.topic !== 'fitness'), faqGroups(false)]), /fitness/i);
  for (const [q, id] of [['health questions', 'fitness-health'], ['pause training', 'fitness-training'], ['pay programme', 'fitness-pay'], ['child fitness', 'fitness-children'], ['luganda', 'fitness-languages'], ['equipment', 'fitness-equipment']]) {
    assert.ok(searchHelp(q, [], true).articles.slice(0, 3).some((a) => a.id === id), q);
  }
});
