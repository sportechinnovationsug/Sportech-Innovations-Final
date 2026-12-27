/** Parent consent for children (task 10.5b). */
import { callFunction } from '../backend/supabase/repository';

export const CONSENT_VERSION = '2026-12-27';

export interface ParentRequestRow {
  id: string;
  status: 'waiting' | 'approved';
  parent_name: string;
  parent_email: string;
  parent_phone: string;
  relationship: 'parent' | 'guardian';
  child_name: string;
  child_age: number;
  child_email: string;
  allow_chat: boolean;
  consented_at: string;
  decided_at: string | null;
}

export interface ConsentForm {
  parentName: string;
  parentPhone: string;
  relationship: '' | 'parent' | 'guardian';
  childName: string;
  childBirthDate: string;
  childEmail: string;
  allowChat: boolean;
  agreed: boolean;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) throw new Error(data.error || 'This is not available right now. Please try again later.');
  return data;
}

/** Sends the child's request. Only the parent's address leaves the page. */
export const askParent = (email: string, website: string): Promise<unknown> => post('/api/parent/ask', { email, website });

export const childMayJoin = async (email: string, birthDate: string): Promise<boolean> =>
  (await post<{ approved: boolean }>('/api/parent/child-check', { email, birthDate })).approved === true;

export const myParentRequests = (): Promise<Array<{ id: string; asked_at: string }>> => callFunction('my_parent_requests');

export const giveConsent = (id: string, f: ConsentForm): Promise<void> =>
  callFunction('give_parent_consent', {
    p_request_id: id,
    p_parent_name: f.parentName,
    p_parent_phone: f.parentPhone,
    p_relationship: f.relationship,
    p_child_name: f.childName,
    p_child_birth_date: f.childBirthDate,
    p_child_email: f.childEmail,
    p_allow_chat: f.allowChat,
    p_agreed: f.agreed,
    p_version: CONSENT_VERSION,
  });

export const declineRequest = (id: string): Promise<void> => callFunction('decline_parent_request', { p_request_id: id });
export const listParentRequests = (): Promise<ParentRequestRow[]> => callFunction('parent_requests_list');
export const decideParentRequest = (id: string, approve: boolean, phoned: boolean): Promise<void> =>
  callFunction('decide_parent_request', { p_request_id: id, p_approve: approve, p_phoned: phoned });

/** Our own plain messages from the database (for example "Please check your phone number") are shown as they are. */
export function consentMessage(err: unknown, fallback: string): string {
  const e = (err || {}) as { code?: string; message?: string };
  const ours = e.code === 'failed-precondition' || (e.code === 'permission-denied' && !/permission|policy|privilege/i.test(e.message || ''));
  return ours && e.message ? e.message : fallback;
}
