import React from 'react';
import { linePoints, resultText, type TestResult } from '../../services/fitness/testResults';

const W = 240;
const H = 64;
const EDGE = 7;

/** A small line of the last results, oldest first. Up is better. Nothing for a single result. */
export const TestProgressLine: React.FC<{ results: TestResult[] }> = ({ results }) => {
  if (results.length < 2) return null;
  const points = linePoints(results).map((p) => ({ x: EDGE + p.x * (W - 2 * EDGE), y: H - EDGE - p.y * (H - 2 * EDGE) }));
  const said = results.slice(0, points.length).reverse().map((r) => resultText(r.measure, r.value)).join(', ');
  const last = points[points.length - 1];
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Your results from old to new: ${said}`} className="block w-full max-w-[420px]">
        <polyline points={points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#245BFF" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {points.slice(0, -1).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="#245BFF" />)}
        <circle cx={last.x} cy={last.y} r="5" fill="#245BFF" stroke="#fff" strokeWidth="2" />
      </svg>
      <figcaption className="text-[12px] text-[#5E6168]">Old to new. When the line goes up, you improve.</figcaption>
    </figure>
  );
};
