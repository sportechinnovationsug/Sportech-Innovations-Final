import React, { useMemo } from 'react';
import { CircleHelp, TriangleAlert } from 'lucide-react';
import { NOTE_PAPERS, type NoteLook } from '../../documents/notesLayout';
import { notePicture, pictureUrl } from '../../data/notePictures';
import { isNumberTable, isSheetTable, readNote, runsText, type NoteBlock, type Run } from '../../utils/noteText';

/** A command option such as --databases and the arrow -> of C++ stay in one piece on a narrow screen. */
const joined = (text: string) => text.split(/(\B--[a-z][\w-]*|->)/).map((part, n) => (n % 2 ? <span key={n} className="whitespace-nowrap">{part}</span> : <React.Fragment key={n}>{part}</React.Fragment>));

const Runs: React.FC<{ runs: Run[] }> = ({ runs }) => (
  <>
    {runs.map((r, i) => (r.strong ? <strong key={i} className="font-semibold">{joined(r.text)}</strong> : <React.Fragment key={i}>{r.text}</React.Fragment>))}
  </>
);

/** A line of code. When it is too long for the screen, it is broken before a closing tag or the name of a function if possible, and the rest stands further in than its start. */
const CodeLine: React.FC<{ line: string; isLast: boolean }> = ({ line, isLast }) => {
  const inset = `${((line.length - line.trimStart().length) * 0.28 + 1.3).toFixed(2)}em`;
  return (
    <span className="block min-h-[1lh]" style={{ paddingLeft: inset, textIndent: `-${inset}` }}>
      {line.split(/(?=<\/|&[a-z]+;|\.[a-z]+[A-Z]|\(["'])/).map((part, n) => <React.Fragment key={n}>{n > 0 && <wbr />}{joined(part)}</React.Fragment>)}
      {isLast ? '' : '\n'}
    </span>
  );
};

/** The text of a note, with its headings, steps, tables and boxes, in the size and colours that the reader chose. */
export const NoteText: React.FC<{ text: string; look: NoteLook }> = ({ text, look }) => {
  const blocks = useMemo(() => readNote(text), [text]);
  const c = NOTE_PAPERS[look.paper];
  const isLarge = look.size === 'large';

  const block = (b: NoteBlock, i: number): React.ReactElement => {
    switch (b.kind) {
      case 'heading':
        return <h6 key={i} className={`pt-2 font-extrabold leading-snug ${isLarge ? 'text-[25px]' : 'text-[19px]'}`} style={{ color: c.accent }}><Runs runs={b.runs} /></h6>;
      case 'box': {
        const Icon = b.box === 'warning' ? TriangleAlert : CircleHelp;
        return (
          <div key={i} className="flex gap-3 border-l-4 px-3.5 py-3" style={{ background: c.box, borderColor: b.box === 'warning' ? c.ink : c.accent }}>
            {b.box !== 'example' && <Icon className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />}
            <p className="min-w-0 whitespace-pre-line wrap-break-word"><Runs runs={b.runs} /></p>
          </div>
        );
      }
      case 'quote':
        return (
          <blockquote key={i} className="space-y-3 border-l-4 px-3.5 py-3" style={{ background: c.box, borderColor: c.line }}>
            {b.paragraphs.map((p, n) => <p key={n} className="whitespace-pre-line wrap-break-word"><Runs runs={p} /></p>)}
          </blockquote>
        );
      case 'code':
        return (
          // A little smaller on a phone, so that fewer lines of code are broken. The rest of a broken line stands further in.
          <pre key={i} className={`border-l-4 px-3.5 py-3 font-sans whitespace-pre-wrap wrap-break-word ${isLarge ? '' : 'text-[0.86em] sm:text-[1em]'}`} style={{ background: c.box, borderColor: c.accent }}>
            <code className="font-sans font-semibold">{b.lines.map((line, n) => <CodeLine key={n} line={line} isLast={n === b.lines.length - 1} />)}</code>
          </pre>
        );
      case 'picture': {
        const p = notePicture(b.name);
        if (!p) return <p key={i} className="wrap-break-word"><Runs runs={b.caption} /></p>;
        return (
          <figure key={i} className="overflow-hidden rounded-[12px] border" style={{ borderColor: c.line, background: '#FFFFFF' }}>
            {/* A drawing has black letters, so it always stands on white. */}
            <img src={pictureUrl(p)} alt={p.alt} width={p.width} height={p.height} loading="lazy" decoding="async" draggable={false} className={`mx-auto block h-auto w-full ${p.parts ? '' : 'max-w-[480px]'}`} />
            <figcaption className="space-y-2 border-t px-3.5 py-3" style={{ background: c.box, borderColor: c.line }}>
              <p className="font-semibold wrap-break-word"><Runs runs={b.caption} /></p>
              {p.parts && <ol className={`list-decimal space-y-1 pl-7 marker:font-bold ${isLarge ? '' : 'sm:columns-2 sm:gap-8'}`}>{p.parts.map((t) => <li key={t} className="break-inside-avoid pl-1 wrap-break-word">{t}</li>)}</ol>}
            </figcaption>
          </figure>
        );
      }
      case 'list': {
        const items = b.items.map((item, n) => <li key={n} className="pl-1 wrap-break-word"><Runs runs={item} /></li>);
        return b.ordered
          ? <ol key={i} start={b.start} className="list-decimal space-y-2 pl-7 marker:font-bold">{items}</ol>
          : <ul key={i} className="list-disc space-y-2 pl-6">{items}</ul>;
      }
      case 'table': {
        // On a narrow screen each row becomes a small list, so nobody has to push a table sideways.
        // A table of numbers and short words stays a table: its columns are the point of it.
        const isSheet = isSheetTable(b.head);
        const isAllShort = [b.head, ...b.rows].every((row) => row.every((cell) => runsText(cell).length <= 18));
        const isShort = !isLarge && b.head.length <= 5 && isAllShort;
        // A worksheet, or a table of records with many columns, can be wider than a phone. It moves sideways, as in Excel and Access.
        const isNumbers = !isLarge && isNumberTable(b.head, b.rows);
        const isMoved = isSheet || (b.head.length > 5 && isAllShort) || isNumbers;
        const pad = isSheet ? 'px-2 border' : isNumbers ? 'px-1 first:pl-2 sm:px-3' : isMoved ? 'px-2' : isShort ? 'px-1.5 sm:px-3' : 'px-3';
        const wide = isMoved ? 'table text-[0.86em]' : isShort ? `hidden ${b.head.length > 4 ? 'min-[600px]:table' : 'min-[430px]:table'} text-[0.86em] sm:text-[1em]` : isLarge ? 'hidden lg:table' : b.head.length > 2 ? 'hidden md:table' : 'hidden sm:table';
        const small = isMoved ? 'hidden' : isShort ? (b.head.length > 4 ? 'min-[600px]:hidden' : 'min-[430px]:hidden') : isLarge ? 'lg:hidden' : b.head.length > 2 ? 'md:hidden' : 'sm:hidden';
        return (
          <React.Fragment key={i}>
            <div className={isMoved ? 'overflow-x-auto' : undefined} {...(isMoved ? { tabIndex: 0, role: 'region', 'aria-label': isSheet ? 'Worksheet' : 'Wide table' } : {})}>
            <table className={`${wide} w-full border-collapse text-left`}>
              <thead>
                <tr style={{ background: c.head, color: c.headInk }}>
                  {b.head.map((h, n) => <th key={n} scope="col" className={`${pad} py-2 align-top font-semibold`}><Runs runs={h} /></th>)}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r} className="border-b" style={{ borderColor: c.line }}>
                    {row.map((cell, n) => (n ? <td key={n} className={`${pad} py-2 align-top wrap-break-word`}><Runs runs={cell} /></td> : <th key={n} scope="row" className={`${pad} py-2 align-top font-semibold wrap-break-word`}><Runs runs={cell} /></th>))}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <ul className={`${small} border-t`} style={{ borderColor: c.line }}>
              {b.rows.map((row, r) => (
                <li key={r} className="border-b py-2.5" style={{ borderColor: c.line }}>
                  <p className="font-semibold wrap-break-word"><Runs runs={row[0]} /></p>
                  {row.slice(1).map((cell, n) => cell.length > 0 && (
                    <p key={n} className="wrap-break-word"><strong className="font-semibold"><Runs runs={b.head[n + 1]} />:</strong> <Runs runs={cell} /></p>
                  ))}
                </li>
              ))}
            </ul>
          </React.Fragment>
        );
      }
      default:
        return <p key={i} className="whitespace-pre-line wrap-break-word"><Runs runs={b.runs} /></p>;
    }
  };

  return (
    <div
      className={`max-w-[72ch] space-y-4 ${isLarge ? 'text-[22px] leading-[1.6]' : 'text-[17px] leading-[1.65]'} ${look.paper === 'white' ? '' : 'rounded-[12px] p-4'}`}
      style={{ color: c.ink, background: look.paper === 'white' ? undefined : c.paper }}
    >
      {blocks.map(block)}
    </div>
  );
};

const PAPERS: [NoteLook['paper'], string][] = [['white', 'White'], ['cream', 'Cream'], ['black', 'Black']];

/** The two choices for easier reading: the size of the letters and the colour of the page. */
export const ReadingLookBar: React.FC<{ look: NoteLook; onChange: (change: Partial<NoteLook>) => void }> = ({ look, onChange }) => (
  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-black">
    <div className="flex items-center gap-2" role="group" aria-label="Letters">
      <span className="font-semibold">Letters</span>
      {([['normal', 'Normal'], ['large', 'Large']] as const).map(([id, name]) => (
        <button key={id} type="button" aria-pressed={look.size === id} onClick={() => onChange({ size: id })} className={`min-h-[44px] cursor-pointer rounded-[12px] border px-3 font-semibold ${look.size === id ? 'border-black bg-black text-white' : 'border-[#C9CAC2] bg-white text-black hover:border-black'} ${id === 'large' ? 'text-[18px]' : ''}`}>
          {name}
        </button>
      ))}
    </div>
    <div className="flex items-center gap-2" role="group" aria-label="Page colour">
      <span className="font-semibold">Page</span>
      {PAPERS.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={look.paper === id}
          onClick={() => onChange({ paper: id })}
          className={`min-h-[44px] cursor-pointer rounded-[12px] border px-3 font-semibold ${look.paper === id ? 'border-black underline decoration-2 underline-offset-4 outline-2 outline-offset-2 outline-[#245BFF]' : 'border-[#C9CAC2] hover:border-black'}`}
          style={{ background: NOTE_PAPERS[id].paper, color: NOTE_PAPERS[id].ink }}
        >
          {name}
        </button>
      ))}
    </div>
  </div>
);

/** A question of an examination in a staff screen: code in it is shown as code, as the learner sees it. */
export const QuestionText: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => (
  <div className={`min-w-0 space-y-2 wrap-break-word text-black ${className}`}><NoteText text={text} look={{ size: 'normal', paper: 'white' }} /></div>
);
