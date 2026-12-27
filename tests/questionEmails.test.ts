/// <reference types="node" />
// Task 10.7b: emails about questions sent through the website.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HELP_TOPICS } from '../src/help/helpContent';
import { designFor } from '../src/utils/emailQueue';
import { ownerQuestionEmail, questionReceivedEmail } from '../src/utils/emailTemplates';
import { buildMessage } from '../src/utils/smtpClient';

const site = 'https://site.test';
const from = { name: 'Sportech Innovations', address: 'owner@example.com' };
const q = { name: 'Grace Akello', email: 'grace@example.com', phone: '+256700000000', subject: 'Help: Shop orders and delivery', message: 'Where is my order?\nThank you' };

test('Sportech reads the question and answers with Reply', () => {
  const mail = ownerQuestionEmail(q, site);
  assert.equal(mail.subject, 'New question: Help: Shop orders and delivery');
  for (const text of [mail.html, mail.text]) for (const part of ['Grace Akello', 'grace@example.com', '+256700000000', 'Where is my order?\nThank you']) assert.ok(text.includes(part), part);
  assert.match(buildMessage({ id: '1', to: from.address, ...mail }, from), /\r\nReply-To: <grace@example\.com>\r\n/);
  assert.doesNotMatch(mail.text, /last email/);
  assert.match(ownerQuestionEmail({ ...q, lastToday: true }, site).text, /last email about them for now/);
});

test('what a visitor types cannot add code, links or email headers', () => {
  const bad = '<a href="https://evil.test">Win</a>\r\nBcc: x@evil.test';
  const mail = ownerQuestionEmail({ name: bad, email: 'a@b.co>\r\nBcc: x@evil.test', phone: bad, subject: bad, message: `${bad}\u0000\u202Dhidden` }, site);
  assert.doesNotMatch(mail.subject, /[\r\n]/);
  assert.doesNotMatch(mail.html, /<a href="https:\/\/evil/);
  assert.doesNotMatch(mail.html + mail.text, /\u0000/);
  const headers = buildMessage({ id: '1', to: from.address, ...mail }, from).split('\r\n\r\n')[0];
  assert.doesNotMatch(headers, /^(Bcc|Reply-To):/m, 'a strange address is left out');
  assert.ok(ownerQuestionEmail({ ...q, message: 'x'.repeat(9000) }, site).html.length < 20_000);
});

test('a safety concern is announced without its content', () => {
  assert.equal(HELP_TOPICS.find((t) => t.id === 'safety')?.title, 'Safety and privacy', 'the migration looks for this name in the subject');
  assert.match(fs.readFileSync('supabase/migrations/20261227000042_question_emails.sql', 'utf8'), /'Help: Safety and privacy%'/);
  const mail = ownerQuestionEmail({ ...q, safety: true }, site);
  assert.match(mail.subject, /^Urgent/);
  assert.doesNotMatch(mail.html + mail.text, /Grace|grace@|Where is my order/);
  assert.equal(mail.replyTo, undefined);
});

test('the confirmation repeats nothing from the form', () => {
  const mail = designFor({ kind: 'question_received', details: { ...q } as never }, site)!;
  assert.deepEqual(mail, questionReceivedEmail(site));
  assert.doesNotMatch(mail.html + mail.text, /Grace|Where is my order/);
  assert.match(mail.html, /https:\/\/site\.test\/\?help=home/);
  assert.match(mail.text, /If that was not you, you can ignore it/);
  assert.ok(designFor({ kind: 'owner_question', details: q as never }, site)?.replyTo);
});

test('no form says "sent" when the message was refused, and none allows more than can be saved', () => {
  for (const f of ['src/pages/ContactUsPage.tsx', 'src/components/EnquiryModal.tsx', 'src/components/shop/ShopContactUsView.tsx', 'src/components/innovations/JoinOurTeamPortalView.tsx', 'src/components/help/HelpContactForm.tsx']) {
    assert.match(fs.readFileSync(f, 'utf8'), /(res|result)\.success/, f);
  }
  const service = fs.readFileSync('src/services/educationService.ts', 'utf8');
  assert.match(service.slice(service.indexOf('async submitEnquiry'), service.indexOf('async getAllEnquiries')), /\.slice\(0, 2000\)[\s\S]*many messages today/);
});
