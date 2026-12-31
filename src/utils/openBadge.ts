/**
 * Digital badges for certificates (Open Badges 3.0, signed as a JWT). Runs in the Cloudflare Worker.
 *
 * The Worker reads the certificate with the sign-in of the learner, so the access rules of the database decide who gets
 * a badge. The private key is the Worker secret BADGE_SIGNING_KEY (a JWK, RS256). Its public half is at /api/badges/key.
 */
export interface BadgeCertificate {
  id: string;
  recipient_name: string;
  course_title: string;
  module_title: string | null;
  module_code: string | null;
  status: string;
  issued_at: string;
}

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array): string => {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

function readKey(secret: string | undefined): (JsonWebKey & { kid?: string }) | null {
  try {
    const key = JSON.parse(secret || '') as JsonWebKey;
    return key.kty === 'RSA' && key.d && key.n && key.e ? key : null;
  } catch {
    return null;
  }
}

/** The public half of the key. Nothing secret is copied. */
export function publicBadgeKey(secret: string | undefined): JsonWebKey | null {
  const key = readKey(secret);
  return key ? { kty: 'RSA', n: key.n, e: key.e, alg: 'RS256', use: 'sig' } : null;
}

export const badgeIssuer = (origin: string) => ({
  id: `${origin}/api/badges/issuer`,
  type: ['Profile'],
  name: 'Sportech Education',
  url: origin,
  description: 'Sportech Education, a service of Sportech Innovations in Kampala, Uganda.',
});

export async function makeBadge(cert: BadgeCertificate, email: string | undefined, origin: string, secret: string | undefined): Promise<string | null> {
  const key = readKey(secret);
  if (!key) return null;
  const check = `${origin}/?verify=${encodeURIComponent(cert.id)}`;
  const title = cert.module_title || cert.course_title;
  const salt = crypto.randomUUID();
  const issued = new Date(cert.issued_at).toISOString();
  // The email is only in the badge as a hash: a wallet that knows the email can see that the badge belongs to it.
  const identifier = email
    ? [{ type: 'IdentityObject', hashed: true, identityHash: `sha256$${hex(await crypto.subtle.digest('SHA-256', enc.encode(email.toLowerCase() + salt)))}`, identityType: 'emailAddress', salt }]
    : [];
  const credential = {
    '@context': ['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'],
    id: check,
    type: ['VerifiableCredential', 'OpenBadgeCredential'],
    name: title,
    issuer: badgeIssuer(origin),
    validFrom: issued,
    credentialSubject: {
      type: ['AchievementSubject'],
      identifier: [...identifier, { type: 'IdentityObject', hashed: false, identityHash: cert.recipient_name, identityType: 'name' }],
      achievement: {
        id: `${check}#achievement`,
        type: ['Achievement'],
        achievementType: 'Certificate',
        name: title,
        description: cert.module_title ? `One module of the course ${cert.course_title}.` : `The whole course ${cert.course_title}.`,
        criteria: { narrative: `Completed all the notes, practical work and assessments of this ${cert.module_title ? 'module' : 'course'}. Check whether it is still valid: ${check}` },
        ...(cert.module_code ? { humanCode: cert.module_code } : {}),
      },
    },
  };
  const head = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: `${origin}/api/badges/key` })));
  const body = b64url(enc.encode(JSON.stringify({ ...credential, iss: credential.issuer.id, jti: credential.id, sub: credential.id, nbf: Math.floor(Date.parse(issued) / 1000) })));
  const signer = await crypto.subtle.importKey('jwk', key, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signer, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(new Uint8Array(signature))}`;
}

/** The certificate, read with the sign-in of the person who asks. Nothing when it is not theirs. */
export async function readBadgeCertificate(input: { number: string; uid: string; authorization: string; supabaseUrl: string; apiKey: string; fetcher: typeof fetch }): Promise<BadgeCertificate | null> {
  const q = new URLSearchParams({ select: 'id,recipient_name,course_title,module_title,module_code,status,issued_at', id: `eq.${input.number}`, user_id: `eq.${input.uid}` });
  const res = await input.fetcher(`${input.supabaseUrl.replace(/\/+$/, '')}/rest/v1/certificates?${q}`, { headers: { apikey: input.apiKey, Authorization: input.authorization } });
  if (!res.ok) throw new Error('The certificate could not be read.');
  return ((await res.json()) as BadgeCertificate[])[0] || null;
}
