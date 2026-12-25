import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { largestCircleZoom } from '../src/components/common/BrandSurfaces';

const SIZE = 100;
const canvas = (dark: Array<[number, number]>) => {
  const px = new Uint8ClampedArray(SIZE * SIZE * 4).fill(255);
  dark.forEach(([x, y]) => px.fill(0, (y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3));
  return px;
};

describe('round logo frame (polish 10a)', () => {
  it('allows more zoom for a small logo than for one that reaches the edge', () => {
    const small = largestCircleZoom(canvas([[74, 50]]), SIZE);
    const wide = largestCircleZoom(canvas([[98, 50]]), SIZE);
    assert.ok(small > 1.9 && small < 2, String(small));
    assert.ok(wide < 1, String(wide));
  });

  it('sets no limit for a blank picture', () => {
    assert.equal(largestCircleZoom(canvas([]), SIZE), Infinity);
  });
});
