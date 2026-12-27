/** Server side of the parent consent (task 10.5b): the two things a child may ask without an account. */
export interface ParentEnv {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
}
export type ParentAnswer = { status: number; body: Record<string, unknown> };

const EMAIL = /^[^@\s<>",;]+@[^@\s<>",;]+\.[A-Za-z]{2,}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function answerParentRequest(
  path: string,
  input: Record<string, unknown>,
  env: ParentEnv,
  fetcher: typeof fetch = fetch
): Promise<ParentAnswer> {
  const base = (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_SECRET_KEY || '').trim();
  const notNow: ParentAnswer = { status: 503, body: { ok: false, error: 'This is not available right now. Please try again later.' } };
  if (!base || !key) return notNow;
  const email = String(input.email || '').trim();
  if (!EMAIL.test(email) || email.length > 120) {
    return { status: 400, body: { ok: false, error: 'Please check the email address.' } };
  }
  const call = (name: string, body: unknown) =>
    fetcher(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  try {
    if (path === '/api/parent/ask') {
      // A filled hidden field means a robot: answer as usual, do nothing.
      if (input.website) return { status: 200, body: { ok: true } };
      const res = await call('parent_request_ask', { p_parent_email: email });
      if (res.ok) return { status: 200, body: { ok: true } };
      const code = ((await res.json().catch(() => null)) as { code?: string } | null)?.code;
      if (code === '22023') return { status: 400, body: { ok: false, error: 'Please check the email address.' } };
      if (code === '53400') return { status: 429, body: { ok: false, error: 'Too many requests today. Please try again tomorrow.' } };
      return notNow;
    }
    const birthDate = String(input.birthDate || '');
    if (!DATE.test(birthDate)) return { status: 400, body: { ok: false, error: 'Please check the date of birth.' } };
    const res = await call('parent_child_may_join', { p_child_email: email, p_birth_date: birthDate });
    return res.ok ? { status: 200, body: { ok: true, approved: (await res.json()) === true } } : notNow;
  } catch {
    return notNow;
  }
}
