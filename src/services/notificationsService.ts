/**
 * In-app notifications (task 7.4). The database writes them by itself when a
 * person's course, Podcast work, Shop order or Fitness programme changes; a person can only read,
 * mark as read and delete their own (table `notifications`).
 */
import { getSupabase } from '../backend/supabase/client';

export type NotificationService = 'education' | 'podcast' | 'shop' | 'innovations' | 'fitness';

export interface AppNotification {
  id: string;
  service: NotificationService;
  kind: string;
  title: string;
  body: string;
  /** Where to go: 'learner-dashboard', 'shop-orders', 'podcast-studio', 'fitness-programmes', 'fitness-payments' or 'fitness-programme:<id>'. */
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

interface Row {
  id: string;
  service: NotificationService;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

const toNotification = (r: Row): AppNotification => ({
  id: r.id,
  service: r.service,
  kind: r.kind,
  title: r.title,
  body: r.body || '',
  link: r.link,
  readAt: r.read_at,
  createdAt: r.created_at,
});

export const notificationsService = {
  /** Your latest notifications, newest first. */
  async list(limit = 30): Promise<AppNotification[]> {
    const { data, error } = await getSupabase()
      .from('notifications')
      .select('id,service,kind,title,body,link,read_at,created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error('Could not load your notifications.');
    return ((data ?? []) as Row[]).map(toNotification);
  },

  async markRead(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const { error } = await getSupabase()
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', ids)
      .is('read_at', null);
    if (error) throw new Error('Could not mark notifications as read.');
  },
};

/** "5 min ago", "3 h ago", "2 days ago", or a date. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const mins = Math.max(0, Math.round((now.getTime() - t) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
