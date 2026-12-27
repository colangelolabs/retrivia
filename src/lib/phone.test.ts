import { describe, expect, it } from 'vitest';
import { phoneZoom } from './phone';

describe('phoneZoom', () => {
  it('makes up for a phone browser that shows the computer version of a page', () => {
    expect(phoneZoom(980, 412, true)).toBeCloseTo(2.379, 3);
    expect(412 * phoneZoom(980, 412, true)).toBeCloseTo(980);
  });
  it('leaves a page alone that already fits its screen', () => {
    expect(phoneZoom(412, 412, true)).toBe(1);
    expect(phoneZoom(915, 915, true)).toBe(1);
    // Half of a tablet, beside another app.
    expect(phoneZoom(600, 1200, true)).toBe(1);
  });
  it('leaves computers alone, zoomed out or not', () => {
    expect(phoneZoom(2560, 1280, false)).toBe(1);
  });
  it('copes with a browser that gives no screen width', () => { expect(phoneZoom(980, 0, true)).toBe(1); });
});
