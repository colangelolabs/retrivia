import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function signInForm() {
  vi.resetModules();
  const { SignIn } = await import('./You');
  return renderToStaticMarkup(<SignIn report={() => {}} />);
}

describe('SignIn', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('waits for the bot check before it can be submitted', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
    expect(await signInForm()).toMatch(/<button[^>]* disabled=""[^>]*>Send sign-in link/);
  });

  it('can be submitted at once when no bot check is configured', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    expect(await signInForm()).not.toContain('disabled');
  });
});
