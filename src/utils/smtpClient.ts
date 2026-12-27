/**
 * Minimal email sender for the Cloudflare server (task 10.6b): sends through Gmail over an
 * encrypted connection (port 465). One connection is used for a small batch.
 * Error messages never contain the password or an email address.
 */
export interface SmtpSocket {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  close: () => Promise<void> | void;
}
export type SmtpConnect = () => Promise<SmtpSocket>;

export interface OutgoingEmail {
  id: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Where an answer goes, for example the person who asked a question. */
  replyTo?: string;
}
export type SendResult = { result: 'sent' } | { result: 'retry' | 'refused'; error: string };

const ADDRESS = /^[^\s<>"(),:;@\\[\]]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}$/;
const encoder = new TextEncoder();

function base64(value: string): string {
  let binary = '';
  for (const byte of encoder.encode(value)) binary += String.fromCharCode(byte);
  return btoa(binary);
}
const wrap = (b64: string): string => b64.replace(/.{76}/g, '$&\r\n');

/** A header value that may hold accents or symbols, split so that no line is too long. */
export function encodeHeader(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value) && value.length < 70 && !value.includes('=?')) return value;
  const parts: string[] = [];
  let part = '';
  for (const char of value.replace(/[\r\n]+/g, ' ')) {
    if (encoder.encode(part + char).length > 42) {
      parts.push(part);
      part = '';
    }
    part += char;
  }
  parts.push(part);
  return parts.map((p) => `=?UTF-8?B?${base64(p)}?=`).join('\r\n ');
}

export function buildMessage(email: OutgoingEmail, from: { name: string; address: string }, now = new Date()): string {
  const boundary = `sportech_${email.id.replace(/[^A-Za-z0-9]/g, '')}`;
  const part = (type: string, body: string) =>
    [`--${boundary}`, `Content-Type: ${type}; charset=utf-8`, 'Content-Transfer-Encoding: base64', '', wrap(base64(body)), ''].join('\r\n');
  return [
    `From: ${encodeHeader(from.name)} <${from.address}>`,
    `To: <${email.to}>`,
    ...(email.replyTo && ADDRESS.test(email.replyTo) ? [`Reply-To: <${email.replyTo}>`] : []),
    `Subject: ${encodeHeader(email.subject)}`,
    `Date: ${now.toUTCString().replace('GMT', '+0000')}`,
    // The same email tried twice keeps the same number, so mail apps can recognise it.
    `Message-ID: <${email.id.replace(/[^A-Za-z0-9_-]/g, '')}@sportechinnovationsug.workers.dev>`,
    'Auto-Submitted: auto-generated',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    part('text/plain', email.text) + part('text/html', email.html) + `--${boundary}--`,
    '',
  ].join('\r\n');
}

class SmtpError extends Error {
  constructor(readonly step: string, readonly code: number) {
    super(`${step}: ${code || 'no answer'}`);
  }
}

/** Sends the emails in order and reports on each one through `onResult` as soon as it is known. */
export async function sendBatch(
  emails: OutgoingEmail[],
  cfg: { user: string; password: string; fromName: string; connect: SmtpConnect; timeoutMs?: number },
  onResult: (id: string, result: SendResult) => Promise<void>
): Promise<void> {
  const decoder = new TextDecoder();
  let socket: SmtpSocket | null = null;
  let buffer = '';
  const left = [...emails];
  const limit = async <T>(work: Promise<T>, step: string): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        work,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new SmtpError(step, 0)), cfg.timeoutMs ?? 15_000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    socket = await limit(cfg.connect(), 'connect');
    const reader = socket.readable.getReader();
    const writer = socket.writable.getWriter();
    const answer = async (step: string): Promise<number> => {
      for (;;) {
        const done = buffer.match(/^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\r?\n/);
        if (done) {
          buffer = buffer.slice(done[0].length);
          return Number(done[1]);
        }
        const chunk = await limit(reader.read(), step);
        if (chunk.done) throw new SmtpError(step, 0);
        buffer += decoder.decode(chunk.value, { stream: true });
      }
    };
    const say = async (command: string, step: string): Promise<number> => {
      await limit(writer.write(encoder.encode(`${command}\r\n`)), step);
      return answer(step);
    };
    const must = (code: number, wanted: number, step: string) => {
      if (code !== wanted) throw new SmtpError(step, code);
    };
    must(await answer('greeting'), 220, 'greeting');
    must(await say('EHLO sportech-innovations', 'hello'), 250, 'hello');
    must(await say(`AUTH PLAIN ${base64(`\0${cfg.user}\0${cfg.password}`)}`, 'sign in'), 235, 'sign in');

    while (left.length > 0) {
      const email = left[0];
      let result: SendResult;
      if (!ADDRESS.test(email.to)) {
        result = { result: 'refused', error: 'address not valid' };
      } else {
        const from = await say(`MAIL FROM:<${cfg.user}>`, 'sender');
        const to = from === 250 ? await say(`RCPT TO:<${email.to}>`, 'recipient') : 0;
        const ready = to === 250 || to === 251 ? await say('DATA', 'message') : 0;
        const sent = ready === 354 ? await say(`${buildMessage(email, { name: cfg.fromName, address: cfg.user })}.`, 'message') : 0;
        if (sent === 250) {
          result = { result: 'sent' };
        } else {
          const code = sent || ready || to || from;
          // 5xx for this recipient or message is final; a refused sender or a 4xx is tried later.
          const final = code >= 500 && from === 250;
          result = { result: final ? 'refused' : 'retry', error: `mail server answered ${code}` };
          await say('RSET', 'reset');
        }
      }
      left.shift();
      await onResult(email.id, result);
    }
    await say('QUIT', 'quit').catch(() => 0);
  } catch (err) {
    const error = err instanceof SmtpError ? err.message : 'connection problem';
    for (const email of left) await onResult(email.id, { result: 'retry', error });
  } finally {
    try {
      await socket?.close();
    } catch {
      // Already closed.
    }
  }
}
