import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Clock } from 'lucide-react';
import { useReadingLook } from '../../hooks/useReadingLook';
import { minutesLabel, studyMinutes } from '../../utils/noteText';
import { noteSeconds, type NotePart } from '../../utils/studyParts';
import { NoteText, ReadingLookBar } from './NoteText';

/** Seconds spent on each note since the page was opened. Closing and opening a note again does not start over. */
const spent = new Map<string, number>();

/** "Read", "Not read yet" or "Coming soon", beside the name of a note. */
export const ReadMark: React.FC<{ state: 'read' | 'todo' | 'soon' }> = ({ state }) =>
  state === 'read' ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[12px] font-semibold text-emerald-800">
      <Check className="h-3 w-3" aria-hidden="true" />
      Read
    </span>
  ) : (
    <span className="shrink-0 rounded-full border border-[#E2E2DC] bg-white px-2 py-0.5 text-[12px] font-medium text-[#5E6168]">
      {state === 'soon' ? 'Coming soon' : 'To read'}
    </span>
  );

/**
 * A note counts as read when its end was on the screen and the learner spent at least the time that a very quick reader
 * needs. The text and the PDF of a note share the same clock.
 */
export function useNoteReading(part: NotePart | null, isRead: boolean, onRead?: (id: string) => void) {
  const end = useRef<HTMLDivElement>(null);
  const need = part ? noteSeconds(part.text) : 0;
  const [seconds, setSeconds] = useState(() => (part && spent.get(part.id)) || 0);
  const [sawEnd, setSawEnd] = useState(false);
  const id = part?.id || '';
  const counts = Boolean(onRead) && Boolean(id) && !isRead;

  useEffect(() => {
    if (!counts) return;
    const clock = window.setInterval(() => {
      if (document.hidden) return;
      const now = (spent.get(id) || 0) + 1;
      spent.set(id, now);
      setSeconds(now);
    }, 1000);
    const el = end.current;
    const watcher = el && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSawEnd(true))
      : null;
    if (el && watcher) watcher.observe(el);
    else setSawEnd(true);
    return () => {
      window.clearInterval(clock);
      watcher?.disconnect();
    };
  }, [counts, id]);

  const finished = counts && sawEnd && seconds >= need;
  useEffect(() => {
    if (finished) onRead?.(id);
  }, [finished, onRead, id]);
  return { end, left: Math.max(0, need - seconds) };
}

/** One note, with its PDF. Without `onRead` (staff) it only shows the text. */
export const NoteReader: React.FC<{
  part: NotePart;
  isRead: boolean;
  onRead?: (id: string) => void;
  next?: NotePart;
  onNext?: () => void;
  /** The button that opens the PDF. */
  pdf?: React.ReactNode;
}> = ({ part, isRead, onRead, next, onNext, pdf }) => {
  const { end, left } = useNoteReading(part, isRead, onRead);
  const [look, setLook] = useReadingLook();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E2DC] pb-3">
        <p className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-black">
          <Clock className="h-4 w-4" aria-hidden="true" />
          {minutesLabel(studyMinutes(part.text)).replace('a', 'A')} to read
        </p>
        <ReadingLookBar look={look} onChange={setLook} />
      </div>
      <NoteText text={part.text} look={look} />
      <div ref={end} className="h-px" aria-hidden="true" />
      {pdf}
      {onRead && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E2DC] pt-3">
          <p className="inline-flex items-center gap-1.5 text-[13px] text-[#5E6168]" role="status">
            {isRead ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                <Check className="h-4 w-4" aria-hidden="true" />
                You have read this
              </span>
            ) : (
              <>
                <Clock className="h-4 w-4" aria-hidden="true" />
                {left > 0 ? `Read to the end. ${left > 90 ? `About ${Math.ceil(left / 60)} minutes` : `${left} second${left === 1 ? '' : 's'}`} left.` : 'Scroll to the end of the text.'}
              </>
            )}
          </p>
          {isRead && next && onNext && (
            <button
              type="button"
              onClick={onNext}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] bg-[#245BFF] px-4 py-2 text-left text-[14px] font-semibold text-white hover:bg-[#1A46D6]"
            >
              <span className="min-w-0 wrap-break-word">Next: {[next.number, next.title].filter(Boolean).join(' ')}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/** A sub-topic: its name, and its note when it is open. */
export const SubTopicNote: React.FC<{
  id: string;
  number: string;
  title: string;
  about?: string;
  duration?: string;
  isOpen: boolean;
  onToggle: () => void;
  isRead: boolean;
  isStaff: boolean;
  hasText: boolean;
  children: React.ReactNode;
}> = ({ id, number, title, about, duration, isOpen, onToggle, isRead, isStaff, hasText, children }) => (
  <div id={`note-${id}`} className={`scroll-mt-3 rounded-[14px] border bg-white ${isOpen ? 'border-[#9DB4FF]' : 'border-[#E2E2DC]'}`}>
    <button type="button" onClick={onToggle} aria-expanded={isOpen} className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block wrap-break-word text-[14px] font-semibold leading-snug text-black">
          {number} {title}
        </span>
        {duration && <span className="text-[12px] text-[#5E6168]">{duration}</span>}
      </span>
      {(!isStaff || !hasText) && <ReadMark state={!hasText ? 'soon' : isRead ? 'read' : 'todo'} />}
      <ChevronDown className={`h-4 w-4 shrink-0 text-[#5E6168] transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
    {isOpen && (
      <div className="space-y-3 border-t border-[#E2E2DC] px-3.5 py-3.5">
        {about && <p className="text-[14px] font-medium text-[#3A3D44]">{about}</p>}
        {hasText ? children : <p className="text-[14px] text-[#5E6168]">The notes of this sub-topic are coming soon.</p>}
      </div>
    )}
  </div>
);
