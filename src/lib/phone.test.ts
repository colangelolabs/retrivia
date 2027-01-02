import { describe, expect, it } from 'vitest';
import { fitOf, oneTap, phoneZoom } from './phone';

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

describe('oneTap', () => {
  it('counts a double tap once, and the next tap again', () => {
    let time = 0, count = 0;
    const once = oneTap(() => time);
    const tapAt = (t: number) => { time = t; once(() => { count++; }); return count; };
    // The screen has only just come up.
    expect(tapAt(200)).toBe(0);
    expect(tapAt(1000)).toBe(1);
    expect(tapAt(1180)).toBe(1);
    expect(tapAt(1501)).toBe(2);
  });
});

describe('fitOf', () => {
  const phone = (innerHeight: number, view: number, more = {}) => ({ innerWidth: 412, innerHeight, screenWidth: 412, touch: true, view: { width: 412, height: view, offsetTop: 0 }, ...more });
  it('tells an open keyboard from a small phone', () => {
    // Android makes the window itself smaller, an iPhone only what is in sight.
    expect(fitOf(phone(420, 420), 760)).toMatchObject({ height: 420, keys: true, snug: false });
    expect(fitOf(phone(760, 420), 760)).toMatchObject({ height: 420, keys: true });
    expect(fitOf(phone(560, 560), 560)).toMatchObject({ height: 560, keys: false, snug: true });
    // Only the browser's address bar.
    expect(fitOf(phone(700, 700), 760)).toMatchObject({ height: 700, keys: false, snug: false });
  });
  it('knows a phone held sideways', () => {
    expect(fitOf({ ...phone(340, 340), innerWidth: 800, screenWidth: 800, view: { width: 800, height: 340, offsetTop: 0 } }, 340)).toMatchObject({ wide: true, keys: false });
  });
  it('counts in the page\'s own pixels when the browser shows computer versions of sites', () => {
    const fit = fitOf({ innerWidth: 980, innerHeight: 1800, screenWidth: 412, touch: true, view: { width: 980, height: 1800, offsetTop: 0 } }, 1800);
    expect(fit).toMatchObject({ height: 757, keys: false });
  });
  it('stays put while someone zooms in by hand', () => {
    expect(fitOf(phone(760, 380, { view: { width: 206, height: 380, offsetTop: 90 } }), 760)).toMatchObject({ height: 760, top: 0, keys: false });
  });
});
