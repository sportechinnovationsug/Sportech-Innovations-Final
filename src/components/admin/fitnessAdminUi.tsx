// The look of the other admin areas (Course Categories, Shop), shared by every Fitness admin screen.
import React, { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, Eye, EyeOff, RefreshCw, Trash2, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { ConfirmDialogModal } from '../ConfirmDialogModal';

const button = 'inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';
export const adminPrimary = `${button} px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white shadow-xs`;
export const adminPlain = `${button} px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200`;
export const adminEdit = `${button} px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200`;
export const adminDelete = `${button} px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200`;
export const adminCancel = `${button} px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700`;
export const adminIcon = `${button} h-8 w-8 shrink-0 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200`;
export const adminIconRed = `${button} h-8 w-8 shrink-0 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200`;
export const adminUpload = `${button} px-4 py-2 border border-dashed border-slate-300 bg-white text-blue-700 hover:border-blue-500 hover:bg-blue-50 focus-within:ring-2 focus-within:ring-blue-200`;

export const adminCard = 'space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6';
export const adminPanel = 'space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4';
export const adminWarn = 'rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900';
export const adminError = 'rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800';

/** Fields as in the course and category windows. 16px on phones, so iPhones do not zoom in. */
export const fieldInput = ({ invalid, iconLeft, extra }: { invalid?: boolean; iconLeft?: boolean; extra?: string } = {}) =>
  `block w-full min-w-0 ${iconLeft ? 'pl-9' : 'pl-3'} pr-3 py-2 bg-white border rounded-xl text-[16px] sm:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 ${invalid ? 'border-red-400 focus:border-red-600 focus:ring-red-100' : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'} ${extra ?? ''}`;
export const fieldSelect = (o: { extra?: string } = {}) => `${fieldInput(o)} font-medium cursor-pointer`;
export const fieldLabel = 'block text-xs font-semibold text-slate-700 mb-1';
export const fieldLabelNote = 'font-normal text-slate-500';
export const fieldHint = 'mt-1 text-[11px] leading-snug text-slate-500';

const TONES = {
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
} as const;
export type AdminTone = keyof typeof TONES;
export const AdminBadge: React.FC<{ tone?: AdminTone; children: React.ReactNode }> = ({ tone = 'slate', children }) => (
  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${TONES[tone]}`}>{children}</span>
);

/** Title with counts and one line of text on the left, buttons on the right. */
export const AdminHead: React.FC<{ title: string; badges?: React.ReactNode; text: string; children?: React.ReactNode }> = ({ title, badges, text, children }) => (
  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
    <div>
      <div className="flex items-center gap-2 flex-wrap"><h2 className="text-lg font-bold text-slate-900">{title}</h2>{badges}</div>
      <p className="text-xs text-slate-500 mt-1">{text}</p>
    </div>
    {children && <div className="flex items-center gap-2 flex-wrap shrink-0">{children}</div>}
  </div>
);

export const AdminRefresh: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" onClick={onClick} className={`${button} px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700`}><RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />Refresh</button>
);

export type AdminNote = { ok: boolean; text: string } | null;
/** What just happened, or what went wrong. Comes into view by itself. */
export const AdminNotice: React.FC<{ note: AdminNote; onClose: () => void }> = ({ note, onClose }) => {
  const at = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (note) at.current?.scrollIntoView({ block: 'nearest' });
  }, [note]);
  if (!note) return null;
  return (
    <div ref={at} role={note.ok ? 'status' : 'alert'} className={`scroll-my-28 p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${note.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
      <span className="flex items-center gap-2 font-medium">{note.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" /> : <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />}<span>{note.text}</span></span>
      <button type="button" onClick={onClose} aria-label="Close this message" className="p-1 hover:bg-black/5 rounded cursor-pointer"><X className="w-3.5 h-3.5" aria-hidden="true" /></button>
    </div>
  );
};

export const AdminEmpty: React.FC<{ icon: React.ElementType; title: string; text: string; children?: React.ReactNode }> = ({ icon: Icon, title, text, children }) => (
  <div className="p-10 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
    <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center mx-auto"><Icon className="w-6 h-6" aria-hidden="true" /></div>
    <div><h3 className="text-sm font-bold text-slate-900">{title}</h3><p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{text}</p></div>
    {children && <div className="flex items-center justify-center gap-2 pt-1">{children}</div>}
  </div>
);

/** Shown while a list loads, or when it could not be loaded. */
export const AdminWaiting: React.FC<{ error: string; text: string; onRetry: () => void }> = ({ error, text, onRetry }) => (
  <div role={error ? 'alert' : 'status'} className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-600 space-y-3">
    <p>{error || text}</p>
    {error && <button type="button" onClick={onRetry} className={adminPrimary}>Try again</button>}
  </div>
);

/** One line of a list: picture, name with badges, text, and the buttons on the right. */
export const AdminRow: React.FC<{ picture?: string | null; icon: React.ElementType; name: string; badges?: React.ReactNode; actions: React.ReactNode; children?: React.ReactNode }> = ({ picture, icon: Icon, name, badges, actions, children }) => (
  <li className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 shadow-xs transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4">
    <div className="flex items-start gap-3.5 min-w-0 flex-1">
      <div className="h-11 w-16 rounded-xl border border-blue-200 bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 overflow-hidden">
        {picture ? <img src={picture} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Icon className="w-5 h-5" aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-2 flex-wrap"><h3 className="min-w-0 break-words text-sm sm:text-base font-bold text-slate-900">{name}</h3>{badges}</div>
        {children}
      </div>
    </div>
    <div className="flex items-center gap-2 flex-wrap shrink-0 lg:justify-end">{actions}</div>
  </li>
);

/** Edit, Show or Hide, and Delete: the same three everywhere. */
export const AdminRowActions: React.FC<{ name: string; shown: boolean; busy: boolean; showLocked?: string; onEdit: () => void; onToggle: () => void; onDelete: () => void }> = ({ name, shown, busy, showLocked, onEdit, onToggle, onDelete }) => (
  <>
    <button type="button" onClick={onEdit} aria-label={`Edit ${name}`} className={adminEdit}><Edit3 className="w-3.5 h-3.5" aria-hidden="true" />Edit</button>
    <button type="button" disabled={busy || Boolean(showLocked)} title={showLocked} onClick={onToggle} aria-label={`${shown ? 'Hide' : 'Show'} ${name}`} className={adminPlain}>{shown ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}{shown ? 'Hide' : 'Show'}</button>
    <button type="button" disabled={busy} onClick={onDelete} aria-label={`Delete ${name}`} className={adminDelete}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" />Delete</button>
  </>
);

/** The pop-up window of the other admin areas. `onClose` is asked first, so unsaved changes are not lost. */
export const AdminWindow: React.FC<{ eyebrow: string; title: string; wide?: boolean; locked?: boolean; onClose: () => void; children: React.ReactNode }> = ({ eyebrow, title, wide, locked, onClose, children }) => {
  const at = useRef<HTMLDivElement>(null);
  useDialogA11y(at, { active: true, onClose: locked ? () => {} : onClose });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
      <div ref={at} role="dialog" aria-modal="true" aria-label={title} className={`relative w-full ${wide ? 'max-w-4xl' : 'max-w-2xl'} max-h-[90vh] overflow-y-auto overscroll-contain bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 sm:p-6 text-slate-900 space-y-4`}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">{eyebrow}</span>
            <h3 data-autofocus tabIndex={-1} className="break-words font-bold text-base text-slate-900 !outline-none">{title}</h3>
          </div>
          <button type="button" disabled={locked} onClick={onClose} aria-label="Close" className="-m-2 p-2 shrink-0 text-slate-400 hover:text-slate-700 cursor-pointer disabled:opacity-40"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  );
};

/** Asks before a window with unsaved changes closes. */
export const AdminLeave: React.FC<{ open: boolean; onStay: () => void; onLeave: () => void }> = ({ open, onStay, onLeave }) => (
  <ConfirmDialogModal isOpen={open} variant="warning" serviceName="Sportech Fitness" title="Leave without saving?" message="Your changes are not saved yet." confirmLabel="Leave without saving" cancelLabel="Keep editing" onConfirm={onLeave} onClose={onStay} />
);
