/// <reference types="node" />
// Task 10.6b: sending the order and course emails, against a practice mail server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import { Duplex } from 'node:stream';
import { sendBatch, type SendResult, type SmtpConnect } from '../src/utils/smtpClient';
import { sendQueuedEmails } from '../src/utils/emailQueue';
import { SUPER_ADMIN_EMAIL } from '../src/utils/rbac';

type Behaviour = { auth?: number; rcpt?: (to: string) => number; silentAt?: string; hangUpAfter?: number };

/** A small mail server that speaks like Gmail and keeps what it receives. */
async function mailServer(b: Behaviour = {}) {
  const got: Array<{ to: string; data: string }> = [];
  const seen: string[] = [];
  const open = new Set<net.Socket>();
  const server = net.createServer((s) => {
    open.add(s);
    s.on('error', () => {});
    s.write('220 smtp.practice ESMTP\r\n');
    let buf = '';
    let to = '';
    let data: string | null = null;
    s.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      for (;;) {
        if (data !== null) {
          const end = buf.indexOf('\r\n.\r\n');
          if (end < 0) return;
          got.push({ to, data: buf.slice(0, end) });
          buf = buf.slice(end + 5);
          data = null;
          s.write('250 2.0.0 OK\r\n');
          if (b.hangUpAfter === got.length) s.destroy();
          continue;
        }
        const nl = buf.indexOf('\r\n');
        if (nl < 0) return;
        const cmd = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        seen.push(cmd);
        if (b.silentAt && cmd.startsWith(b.silentAt)) return;
        if (cmd.startsWith('EHLO')) {
          s.write('250-smtp.practice\r\n250-SIZE 35882577\r\n');
          setTimeout(() => s.write('250 AUTH PLAIN\r\n'), 5); // the answer arrives in two pieces
        } else if (cmd.startsWith('AUTH')) s.write(b.auth && b.auth !== 235 ? `${b.auth}-5.7.8 not accepted\r\n${b.auth} 5.7.8 end\r\n` : '235 2.7.0 Accepted\r\n');
        else if (cmd.startsWith('RCPT')) {
          to = cmd.slice(9, -1);
          s.write(`${b.rcpt?.(to) ?? 250} answer\r\n`);
        } else if (cmd === 'DATA') {
          data = '';
          s.write('354 Go ahead\r\n');
        } else s.write(cmd === 'QUIT' ? '221 bye\r\n' : '250 OK\r\n');
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as net.AddressInfo).port;
  const connect: SmtpConnect = async () => {
    const s = net.connect(port, '127.0.0.1');
    await new Promise((ok, no) => s.once('connect', ok).once('error', no));
    const web = Duplex.toWeb(s) as unknown as { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };
    return { ...web, close: () => void s.destroy() };
  };
  const stop = () => {
    for (const s of open) s.destroy();
    server.close();
  };
  return { got, seen, connect, stop };
}

const mail = (id: string, to = `${id}@example.com`) => ({ id, to, subject: 'Order: Müller × 2', html: '<p>Café</p>', text: '.first line\nCafé' });
async function run(b: Behaviour, emails = [mail('a'), mail('b')]) {
  const server = await mailServer(b);
  const results: Record<string, SendResult> = {};
  await sendBatch(emails, { user: 'me@gmail.com', password: 'pass word', fromName: 'Sportech Innovations', connect: server.connect, timeoutMs: 300 }, async (id, r) => {
    assert.ok(!(id in results), 'each email is reported once');
    results[id] = r;
  });
  server.stop();
  return { ...server, results };
}
const decodePart = (data: string, type: string) => {
  const part = data.split(/--sportech_\w+/).find((p) => p.includes(`Content-Type: ${type}`))!;
  return Buffer.from(part.split('\r\n\r\n')[1], 'base64').toString('utf8');
};

test('emails arrive complete, with accents, and one sign-in serves the batch', async () => {
  const { got, seen, results } = await run({});
  assert.deepEqual(results, { a: { result: 'sent' }, b: { result: 'sent' } });
  assert.equal(got.length, 2);
  assert.equal(seen.filter((c) => c.startsWith('AUTH')).length, 1);
  assert.equal(Buffer.from(seen.find((c) => c.startsWith('AUTH PLAIN '))!.slice(11), 'base64').toString(), '\0me@gmail.com\0pass word');
  const { data } = got[0];
  assert.match(data, /^From: Sportech Innovations <me@gmail\.com>\r\nTo: <a@example\.com>\r\n/);
  assert.equal(Buffer.from(data.match(/Subject: =\?UTF-8\?B\?(.+?)\?=/)![1], 'base64').toString(), 'Order: Müller × 2');
  assert.equal(decodePart(data, 'text/plain'), '.first line\nCafé');
  assert.equal(decodePart(data, 'text/html'), '<p>Café</p>');
  assert.ok(data.split('\r\n').every((l) => l.length <= 200));
});

test('one bad address does not stop the others', async () => {
  const { got, results } = await run({ rcpt: (to) => (to.startsWith('a@') ? 550 : 250) }, [mail('a'), mail('b'), mail('c', 'x@y.com>\r\nRCPT TO:<z@z.com')]);
  assert.equal(results.a.result, 'refused');
  assert.equal(results.b.result, 'sent');
  assert.equal(results.c.result, 'refused');
  assert.deepEqual(got.map((g) => g.to), ['b@example.com']);
});

test('busy, wrong password, silence and a lost connection are all tried again later', async () => {
  assert.equal((await run({ rcpt: () => 450 })).results.a.result, 'retry');
  const auth = (await run({ auth: 535 })).results;
  assert.deepEqual(auth.a, { result: 'retry', error: 'sign in: 535' });
  assert.equal(auth.b.result, 'retry');
  assert.deepEqual((await run({ silentAt: 'MAIL' })).results.a, { result: 'retry', error: 'sender: no answer' });
  const lost = (await run({ hangUpAfter: 1 })).results;
  assert.equal(lost.a.result, 'sent');
  assert.equal(lost.b.result, 'retry');
});

const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEY: 'key', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' };
test('the queue is sent and every result is recorded', async () => {
  const server = await mailServer();
  const order = { orderNumber: 'SPT-1', customerName: 'Grace', items: [], subtotal: 1, deliveryFee: 0, totalAmount: 1, paid: false };
  const done: Array<Record<string, unknown>> = [];
  const fetcher = (async (url: string, init: { body: string }) => {
    if (String(url).endsWith('/rpc/email_queue_take')) return Response.json([
      { id: '1', kind: 'order_placed', to_email: 'c@example.com', details: order },
      { id: '2', kind: 'owner_order', to_email: null, details: order },
      { id: '3', kind: 'course_opened', to_email: 'c@example.com', details: { courseTitle: 'Offside', learnerName: 'G', amountUgx: 5 } },
      { id: '4', kind: 'unknown_kind', to_email: 'c@example.com', details: {} },
    ]);
    done.push(JSON.parse(init.body));
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch;
  const count = await sendQueuedEmails(env, { connect: server.connect, fetcher });
  server.stop();
  assert.deepEqual(count, { sent: 3, retry: 0, refused: 1 });
  assert.deepEqual(server.got.map((g) => g.to), ['c@example.com', SUPER_ADMIN_EMAIL, 'c@example.com']);
  assert.deepEqual(done.map((d) => [d.p_id, d.p_result]).sort(), [['1', 'sent'], ['2', 'sent'], ['3', 'sent'], ['4', 'refused']]);
  assert.match(Buffer.from(server.seen.find((c) => c.startsWith('AUTH'))!.slice(11), 'base64').toString(), /\0abcdefghijklmnop$/);
});

test('without the password nothing is taken from the queue', async () => {
  const never = (() => assert.fail('must not be called')) as unknown as typeof fetch;
  assert.deepEqual(await sendQueuedEmails({ ...env, GMAIL_APP_PASSWORD: '' }, { connect: never as never, fetcher: never }), { sent: 0, retry: 0, refused: 0 });
});

test('the email password is only ever a server secret', () => {
  assert.doesNotMatch(fs.readFileSync('wrangler.jsonc', 'utf8'), /GMAIL_APP_PASSWORD/);
  assert.doesNotMatch(fs.readFileSync('.env.production', 'utf8'), /GMAIL/);
});
