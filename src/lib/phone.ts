// What makes a game sit on a phone like an app: the right size, and a way to install it.
import { useEffect, useState } from 'react';

/**
 * How much larger to draw a page so that its text has the size it was made for. A phone browser set to show
 * computer versions of sites lays a page out 980 pixels wide and shrinks it to fit, whatever the page asks for.
 */
export function phoneZoom(pageWidth: number, screenWidth: number, touch: boolean): number {
  const zoom = screenWidth > 0 ? pageWidth / screenWidth : 1;
  return touch && zoom > 1.2 ? Math.min(zoom, 4) : 1;
}
/** Below this height, in the page's own pixels, a phone's keyboard is open. */
const SHORT = 460;

function measure() {
  // For the trial copy only: ?screen=412 stands in for a phone browser that shows computer versions of sites.
  const pretend = /[?&]screen=(\d+)/.exec(window.location.search);
  if (pretend) { const z = phoneZoom(window.innerWidth, Number(pretend[1]), true); return { zoom: z, short: window.innerHeight / z <= SHORT }; }
  const zoom = phoneZoom(window.innerWidth, window.screen.width, window.matchMedia('(pointer: coarse)').matches);
  return { zoom, short: window.innerHeight / zoom <= SHORT };
}
/** The zoom for a page, kept up as the phone turns, and whether there is little height left. */
export function usePhoneSize() {
  const [size, setSize] = useState(measure);
  useEffect(() => {
    const update = () => setSize((s) => { const n = measure(); return n.zoom === s.zoom && n.short === s.short ? s : n; });
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return size;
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
