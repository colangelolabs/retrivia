// Cloudflare Turnstile, the bot check on the sign-in form. Supabase verifies the token it produces.

interface Turnstile {
  render(target: HTMLElement, options: Record<string, unknown>): string;
  remove(widgetId: string): void;
}
declare global {
  interface Window { turnstile?: Turnstile }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Public by design. Unset means the sign-in form has no bot check. */
export const TURNSTILE_SITE_KEY: string | undefined = window.location.search === '?fail' ? '2x00000000000000000000AB' : '1x00000000000000000000AA';

let loading: Promise<Turnstile> | null = null;

/** Loads Cloudflare's script once. A failed load can be tried again. */
function loadTurnstile(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    const failed = () => { loading = null; script.remove(); reject(new Error('The bot check did not load.')); };
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : failed());
    script.onerror = failed;
    document.head.append(script);
  });
  return loading;
}

/**
 * Draws the check in box. onToken gets a token once the visitor passes, and '' when that token expires
 * or the check breaks; onFailed says whether it is broken. Returns a function that removes the check.
 */
export function drawBotCheck(box: HTMLElement, siteKey: string, onToken: (token: string) => void, onFailed: (failed: boolean) => void): () => void {
  let live = true;
  let remove = () => {};
  loadTurnstile().then((turnstile) => {
    if (!live) return;
    const id = turnstile.render(box, {
      sitekey: siteKey,
      // The flexible widget needs 300 pixels.
      size: box.clientWidth < 300 ? 'compact' : 'flexible',
      callback: (token: string) => { onFailed(false); onToken(token); },
      'expired-callback': () => onToken(''),
      'error-callback': () => { onToken(''); onFailed(true); return true; },
    });
    remove = () => turnstile.remove(id);
  }).catch(() => { if (live) onFailed(true); });
  return () => { live = false; remove(); };
}
