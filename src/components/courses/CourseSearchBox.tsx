import { useSearchCount } from '../../utils/useCounter';
import React, { useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BookOpen, Layers, Search } from 'lucide-react';
import { Course, CourseCategory, ServiceId, Sport } from '../../types';
import { courseIndexFor, searchCategories, searchCourses } from '../../utils/courseSearch';
import { isComingSoon } from '../../utils/comingSoon';
import { markWords } from '../../utils/smartSearch';

const ACADEMY: Record<string, string> = {
  'code-academy': 'Code Academy',
  'athlete-education': 'Athlete Academy',
  'coach-education': 'Coaches Academy',
  'referees-academy': 'Referees Academy',
};
const COURSES_SHOWN = 6;

/** A text with the words of the search in bold. */
export const MarkedText: React.FC<{ text: string; query: string }> = ({ text, query }) => (
  <>
    {markWords(text, query).map((piece, i) =>
      piece.marked ? <mark key={i} className="bg-transparent font-extrabold text-[#1A46D6]">{piece.text}</mark> : <React.Fragment key={i}>{piece.text}</React.Fragment>
    )}
  </>
);

interface CourseSearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  /** Shows all results. */
  onSubmit: (query: string) => void;
  onSelectCourse: (course: Course) => void;
  onSelectCategory?: (name: string) => void;
  courses: Course[];
  sports?: Sport[];
  categories?: CourseCategory[];
  /** The courses of this academy come first. */
  academy?: ServiceId | null;
  placeholder?: string;
  inputClassName: string;
  /** Icons and buttons inside the field. */
  children?: React.ReactNode;
  /** `below`: under the field. `inline`: pushes the rest down (phone menus). `floating`: over the page, for a place that cuts off what is outside it. */
  list?: 'below' | 'inline' | 'floating';
  autoFocus?: boolean;
  id?: string;
}

type Option =
  | { kind: 'course'; course: Course; reason?: string }
  | { kind: 'category'; category: CourseCategory }
  | { kind: 'all'; count: number };

/** A search field for courses with suggestions while the person types. Arrow keys, Enter and Escape work. */
export const CourseSearchBox: React.FC<CourseSearchBoxProps> = ({
  value, onChange, onSubmit, onSelectCourse, onSelectCategory, courses, sports, categories, academy, placeholder = 'Search courses', inputClassName, children,
  list = 'below', autoFocus = false, id,
}) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [spot, setSpot] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  // Typing stays smooth on a slow phone: the list may follow one moment later.
  const query = useDeferredValue(value).trim();

  const { options, result } = useMemo(() => {
    if (!open || !query) return { options: [] as Option[], result: null };
    const result = searchCourses(courseIndexFor(courses, sports), query);
    const hits = academy ? [...result.hits].sort((a, b) => Number(b.course.serviceId === academy) - Number(a.course.serviceId === academy)) : result.hits;
    const options: Option[] = hits.slice(0, COURSES_SHOWN).map((h) => ({ kind: 'course', course: h.course, reason: h.reason }));
    if (onSelectCategory && categories) searchCategories(categories, query).slice(0, 2).forEach((category) => options.push({ kind: 'category', category }));
    if (hits.length) options.push({ kind: 'all', count: hits.length });
    return { options, result };
  }, [open, query, courses, sports, categories, academy, onSelectCategory]);

  useEffect(() => setActive(-1), [query]);
  useSearchCount('courses', open ? query : '', result?.hits.length || 0, courses.length > 0);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!box.current?.contains(at) && !panel.current?.contains(at)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const shown = open && Boolean(query) && result !== null;

  useLayoutEffect(() => {
    if (!shown || list !== 'floating') return;
    const place = () => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const bottom = window.visualViewport ? window.visualViewport.height + window.visualViewport.offsetTop : window.innerHeight;
      // Beside a button the field of a phone is narrow; the list then takes the width of the screen.
      const width = Math.max(r.width, Math.min(560, document.documentElement.clientWidth - 32));
      const left = Math.max(16, Math.min(r.left, document.documentElement.clientWidth - 16 - width));
      setSpot({ left, top: r.bottom + 8, width, height: Math.max(180, bottom - r.bottom - 20) });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
    };
  }, [shown, list]);

  useEffect(() => {
    if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, listId]);

  const choose = (option: Option) => {
    setOpen(false);
    if (option.kind === 'course') onSelectCourse(option.course);
    else if (option.kind === 'category') onSelectCategory?.(option.category.name);
    else onSubmit(value.trim());
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (shown && options[active]) choose(options[active]);
      else {
        setOpen(false);
        onSubmit(value.trim());
      }
    } else if (e.key === 'Escape' && shown) {
      // The first Escape closes the list only, not the menu around it.
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setOpen(false);
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && value.trim()) {
      e.preventDefault();
      if (!shown) return setOpen(true);
      if (!options.length) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((at) => (at + step + options.length + 1) % (options.length + 1) === options.length ? -1 : (at < 0 && step < 0 ? options.length - 1 : at + step));
    }
  };

  const said = !shown ? '' : result!.hits.length === 0 ? `No course found for ${query}.` : `${result!.hits.length} ${result!.hits.length === 1 ? 'course' : 'courses'} found.`;
  const marks = result?.corrected || query;

  const row = (i: number) =>
    `w-full min-h-[48px] px-3 py-2 rounded-[12px] flex items-center gap-3 text-left cursor-pointer ${active === i ? 'bg-[#EEF2FF]' : 'hover:bg-[#F7F7F2]'}`;

  const answers = shown && (
    <div
      ref={panel}
      className={`bg-white text-black border border-[#E2E2DC] rounded-[18px] p-2 text-left overflow-y-auto overscroll-contain ${
        list === 'inline' ? 'mt-2 max-h-[55dvh]' : list === 'below' ? 'absolute left-0 right-0 top-full mt-2 z-50 max-h-[min(70dvh,520px)] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)]' : 'fixed z-[60] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)]'
      }`}
      style={list === 'floating' && spot ? { left: spot.left, top: spot.top, width: spot.width, maxHeight: Math.min(520, spot.height) } : undefined}
    >
      {result!.hits.length > 0 && (result!.corrected || result!.closest) && (
        <p className="px-3 pt-1.5 pb-2 text-[13px] text-[#5E6168]">
          {result!.closest ? 'No course has all your words. These are the closest.' : <>Showing results for <strong className="text-black">{result!.corrected}</strong></>}
        </p>
      )}
      {options.length > 0 ? (
        <div role="listbox" id={listId} aria-label="Course suggestions">
          {options.map((option, i) => (
            <div key={option.kind === 'course' ? option.course.id : option.kind === 'category' ? `c-${option.category.id}` : 'all'}
              role="option" id={`${listId}-${i}`} aria-selected={active === i}
              // The field keeps the focus, so the keyboard of a phone does not jump.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(option)}
              className={`${row(i)} ${option.kind === 'all' ? 'mt-1 border-t border-[#E2E2DC] rounded-t-none text-[#245BFF] font-semibold text-[14px]' : ''}`}
            >
              {option.kind === 'course' ? (
                <>
                  <BookOpen className="w-4 h-4 shrink-0 text-[#5E6168]" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug wrap-break-word"><MarkedText text={option.course.title} query={marks} /></span>
                    <span className="block text-[13px] text-[#5E6168] leading-snug wrap-break-word">
                      {[isComingSoon(option.course) ? 'Coming soon' : '', option.reason, option.course.subcategory, ACADEMY[option.course.serviceId]].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </>
              ) : option.kind === 'category' ? (
                <>
                  <Layers className="w-4 h-4 shrink-0 text-[#5E6168]" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug wrap-break-word"><MarkedText text={option.category.name} query={marks} /></span>
                    <span className="block text-[13px] text-[#5E6168]">Category</span>
                  </span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">{option.count === 1 ? 'See the result' : `See all ${option.count} results`}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="px-3 py-3 text-[14px] text-[#5E6168] wrap-break-word">
          {courses.length === 0 ? 'The courses are still loading.' : <>No course found for <strong className="text-black">{query}</strong>. Try a shorter or more general word.</>}
        </p>
      )}
    </div>
  );

  return (
    <div ref={box} className="relative w-full min-w-0">
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          role="combobox"
          aria-label="Search courses"
          aria-autocomplete="list"
          aria-expanded={shown && options.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoFocus={autoFocus}
          maxLength={120}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => value.trim() && setOpen(true)}
          onBlur={(e) => {
            // Leaving with the Tab key closes the list.
            if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className={inputClassName}
        />
        {children}
      </div>
      <span role="status" className="sr-only">{said}</span>
      {answers && (list === 'floating' ? spot && createPortal(answers, document.body) : answers)}
    </div>
  );
};
