import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BookOpen, Dumbbell, Mic, ShoppingBag } from 'lucide-react';
import { useCanOpenFitness } from '../../hooks/useCanOpenFitness';
import { useAuth } from '../../context/AuthContext';
import { notificationsService, timeAgo, type AppNotification } from '../../services/notificationsService';
import { topBarIconButton } from './topBarStyles';

/**
 * Notification bell for the shared top bar (task 7.4). Shows a red count of unread
 * updates; the list opens below the bell. It checks for new updates every minute and
 * whenever the page comes back into view.
 */

const POLL_MS = 60_000;

const ICON: Record<string, React.ReactNode> = {
  education: <BookOpen className="w-4 h-4" />,
  podcast: <Mic className="w-4 h-4" />,
  shop: <ShoppingBag className="w-4 h-4" />,
  fitness: <Dumbbell className="w-4 h-4" />,
};

/** The app listens for this event and opens the page a notification points to. */
export const NOTIFICATION_NAVIGATE_EVENT = 'sportech:notification-navigate';

interface Props {
  /** Lets the host close its other menus when the bell opens. */
  onOpen?: () => void;
}

export const NotificationBell: React.FC<Props> = ({ onOpen }) => {
  const { user } = useAuth();
  const fitness = useCanOpenFitness();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const uid = user?.uid;

  const load = useCallback(async () => {
    if (!uid) return;
    try {
      setItems(await notificationsService.list());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      setItems([]);
      return;
    }
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [uid, load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!uid) return null;

  const unread = items.filter((n) => !n.readAt);
  const markAllRead = async () => {
    const ids = unread.map((n) => n.id);
    setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() })));
    try {
      await notificationsService.markRead(ids);
    } catch {
      void load();
    }
  };
  const openItem = async (n: AppNotification) => {
    setOpen(false);
    if (!n.readAt) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      notificationsService.markRead([n.id]).catch(() => undefined);
    }
    if (n.link) window.dispatchEvent(new CustomEvent(NOTIFICATION_NAVIGATE_EVENT, { detail: n.link }));
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            onOpen?.();
            void load();
          }
        }}
        aria-expanded={open}
        aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'}
        className={`relative ${topBarIconButton}`}
      >
        <Bell className="w-[18px] h-[18px]" />
        {unread.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-[#DC2626] text-white text-[11px] font-bold min-w-[20px] h-[20px] px-1 rounded-full flex items-center justify-center tabular-nums ring-2 ring-white">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed left-2 right-2 top-[64px] min-[414px]:top-[70px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem] max-h-[75dvh] overflow-y-auto bg-white border border-[#E2E2DC] rounded-[18px] shadow-[0_18px_44px_-14px_rgba(0,0,0,0.35)] z-50 text-black"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#EDEDE8] sticky top-0 bg-white rounded-t-[18px]">
            <p className="text-[15px] font-bold text-black">Notifications</p>
            {unread.length > 0 && (
              <button type="button" onClick={markAllRead} className="text-xs font-semibold text-[#245BFF] hover:underline cursor-pointer">
                Mark all as read
              </button>
            )}
          </div>
          {failed && items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500 text-center">Could not load your notifications. Try again later.</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500 text-center">
              No notifications yet. Updates about your courses, Podcast work{fitness ? ', orders and training programmes' : ' and orders'} appear here.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void openItem(n)}
                    className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-blue-50 cursor-pointer ${n.readAt ? '' : 'bg-blue-50/40'}`}
                  >
                    <span className="mt-0.5 w-7 h-7 rounded-full bg-blue-50 text-[#245BFF] flex items-center justify-center shrink-0">
                      {ICON[n.service] || <Bell className="w-4 h-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.readAt ? 'font-medium text-slate-700' : 'font-semibold text-[#111111]'}`}>
                        {n.title}
                      </span>
                      {n.body && <span className="block text-xs text-slate-600 mt-0.5 wrap-break-word">{n.body}</span>}
                      <span className="block text-[11px] text-slate-500 mt-1">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.readAt && <span className="mt-2 w-2 h-2 rounded-full bg-[#245BFF] shrink-0" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
