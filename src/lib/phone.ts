// What makes a game sit on a phone like an app: a screen that fits the window, taps that count once, and a way to install it.
import { useEffect, useRef, useState, type MouseEvent } from 'react';

/**
 * How much larger to draw a page so that its text has the size it was made for. A phone browser set to show
 * computer versions of sites lays a page out 980 pixels wide and shrinks it to fit, whatever the page asks for.
 */
export function phoneZoom(pageWidth: number, screenWidth: number, touch: boolean): number {
  const zoom = screenWidth > 0 ? pageWidth / screenWidth : 1;
  return touch && zoom > 1.2 ? Math.min(zoom, 4) : 1;
}
/** How a game's screen fits its window. Sizes are in the page's own pixels, after `zoom`. */
export interface Fit {
  zoom: number;
  /** What is in sight, without the browser's bars and the phone's keyboard, and how far down it starts. */
  height: number;
  top: number;
  /** A phone's keyboard is open. */
  keys: boolean;
  /** Little height, as on a small phone, and a phone held sideways. */
  snug: boolean;
  wide: boolean;
}
interface Window_ { innerWidth: number; innerHeight: number; screenWidth: number; touch: boolean; view: { width: number; height: number; offsetTop: number } | null }

/** `tallest` is the most height this window has had at this width, which tells a keyboard from a small phone. */
export function fitOf(w: Window_, tallest: number): Fit {
  const zoom = phoneZoom(w.innerWidth, w.screenWidth, w.touch);
  // Zoomed in by hand, the page stays as it is and is looked at in parts.
  const view = w.view && w.view.width > w.innerWidth * 0.95 ? w.view : { height: w.innerHeight, offsetTop: 0 };
  const height = Math.round(view.height / zoom);
  const keys = w.touch && view.height < tallest * 0.78;
  return { zoom, height, top: Math.round(view.offsetTop / zoom), keys, snug: !keys && height < 640, wide: !keys && height < 500 && w.innerWidth / zoom > height * 1.2 };
}

/** Keeps up with the browser's bars, the keyboard and a phone being turned. */
export function useFit(): Fit {
  const tallest = useRef(new Map<number, number>());
  const measure = () => {
    const v = window.visualViewport;
    const w = { innerWidth: window.innerWidth, innerHeight: window.innerHeight, screenWidth: window.screen.width, touch: window.matchMedia('(pointer: coarse)').matches, view: v && { width: v.width, height: v.height, offsetTop: v.offsetTop } };
    // For the trial copy only: ?screen=412 stands in for a phone browser that shows computer versions of sites, and ?fit=keys for an open keyboard.
    const pretend = /[?&]screen=(\d+)/.exec(window.location.search);
    if (pretend) { w.screenWidth = Number(pretend[1]); w.touch = true; }
    if (/[?&]fit=keys/.test(window.location.search)) { w.touch = true; return fitOf(w, 2000); }
    const most = Math.max(tallest.current.get(w.innerWidth) ?? 0, w.innerHeight, w.view?.height ?? 0);
    tallest.current.set(w.innerWidth, most);
    return fitOf(w, most);
  };
  const [fit, setFit] = useState(measure);
  useEffect(() => {
    const update = () => setFit((f) => { const n = measure(); return (Object.keys(n) as (keyof Fit)[]).every((k) => n[k] === f[k]) ? f : n; });
    update();
    const v = window.visualViewport;
    window.addEventListener('resize', update);
    v?.addEventListener('resize', update);
    v?.addEventListener('scroll', update);
    return () => { window.removeEventListener('resize', update); v?.removeEventListener('resize', update); v?.removeEventListener('scroll', update); };
  }, []);
  return fit;
}

/** Colors the browser's own bars while the page that calls it is open. */
export function useBarColor(color: string) {
  useEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = metas.map((m) => m.content);
    metas.forEach((m) => { m.content = color; });
    return () => metas.forEach((m, i) => { m.content = before[i]; });
  }, [color]);
}

/**
 * For a button used while typing. A tap first takes the focus off the text field, which changes the page's
 * layout and can move the button away before the tap counts. This leaves the focus where it is.
 */
export const stay = { onMouseDown: (e: MouseEvent) => e.preventDefault() };

/** Makes a double tap count once: for half a second after a tap, whatever has come up under the finger does nothing. */
export function oneTap(now: () => number = Date.now, gap = 500) {
  let last = now();
  return (act: () => void) => {
    if (now() - last < gap) return;
    last = now();
    act();
  };
}

/** Puts text on the clipboard, also where the browser keeps its clipboard from the page. True when it worked. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* the older way below may still work */ }
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  Object.assign(field.style, { position: 'fixed', top: '0', opacity: '0' });
  document.body.append(field);
  field.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { field.remove(); }
}

interface InstallPrompt extends Event { prompt(): Promise<unknown> }
let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const setOffer = (next: InstallPrompt | null) => { offer = next; listeners.forEach((f) => f()); };
/** The browser offers this once, soon after the page loads, so main.tsx listens from the start. */
export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); setOffer(e as InstallPrompt); });
  window.addEventListener('appinstalled', () => setOffer(null));
}
/** Puts the site on the phone's home screen, where it opens without the browser's bars. Null where the browser has no such offer. */
export function useInstall(): (() => void) | null {
  const [now, setNow] = useState(offer);
  useEffect(() => { const f = () => setNow(offer); listeners.add(f); f(); return () => { listeners.delete(f); }; }, []);
  // An offer is good for one use.
  return now && (() => { void now.prompt(); setOffer(null); });
}
