import React from 'react';
import { PT, type PaperPage, type Shape } from './shapes';

const ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const;

const draw = (s: Shape, key: number): React.ReactElement => {
  switch (s.kind) {
    case 'rect':
      return <rect key={key} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={s.fill || 'none'} stroke={s.stroke} strokeWidth={s.line} />;
    case 'circle':
      return <circle key={key} cx={s.x} cy={s.y} r={s.r} fill={s.fill || 'none'} stroke={s.stroke} strokeWidth={s.line} />;
    case 'line':
      return <line key={key} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.stroke} strokeWidth={s.line} />;
    case 'path':
      return <path key={key} d={s.d} transform={`translate(${s.x} ${s.y}) scale(${s.scale})`} fill={s.fill || 'none'} stroke={s.stroke} strokeWidth={s.line && s.line / s.scale} />;
    case 'image':
      return <image key={key} href={s.href} x={s.x} y={s.y} width={s.w} height={s.h} />;
    default:
      return (
        <text key={key} x={s.x} y={s.y} fontSize={s.size * PT} fontWeight={s.weight} fill={s.color} textAnchor={ANCHOR[s.align || 'left']} transform={s.turn ? `rotate(${s.turn} ${s.x} ${s.y})` : undefined}>
          {s.text}
        </text>
      );
  }
};

/** The pages of a certificate or transcript on the screen. */
export const PaperView: React.FC<{ pages: PaperPage[]; label: string }> = ({ pages, label }) => (
  <div className="document-sheet space-y-4">
    {pages.map((page, i) => (
      <svg
        key={i}
        role="img"
        aria-label={pages.length > 1 ? `${label}, page ${i + 1} of ${pages.length}` : label}
        viewBox={`0 0 ${page.width} ${page.height}`}
        className={`document-page ${page.width > page.height ? 'is-lying' : 'is-standing'} block w-full h-auto rounded-lg shadow-[0_10px_30px_-12px_rgba(0,0,0,0.35)]`}
        style={{ fontFamily: "'Sportech Document', 'Plus Jakarta Sans', sans-serif", fontKerning: 'none' }}
      >
        {page.shapes.map(draw)}
      </svg>
    ))}
  </div>
);
