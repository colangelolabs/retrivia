import { beforeEach, describe, expect, it, vi } from 'vitest';

type Options = Record<string, any>;

const scripts: Options[] = [];
const widgets: Options[] = [];
const removed: string[] = [];
const turnstile = {
  render: (_box: unknown, options: Options) => (widgets.push(options), `widget-${widgets.length}`),
  remove: (id: string) => removed.push(id),
};
const box = (width: number) => ({ clientWidth: width }) as HTMLElement;
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

// Each test loads the module afresh, because it remembers the script it loaded.
async function fresh() {
  vi.resetModules();
  return (await import('./turnstile')).drawBotCheck;
}

describe('drawBotCheck', () => {
  beforeEach(() => {
    scripts.length = widgets.length = removed.length = 0;
    vi.stubGlobal('window', { turnstile });
    vi.stubGlobal('document', { createElement: () => ({ remove() {} }), head: { append: (script: Options) => scripts.push(script) } });
  });

  it('hands over the token, and takes it back when it expires', async () => {
    const draw = await fresh();
    const tokens: string[] = [];
    draw(box(320), 'site-key', (token) => tokens.push(token), () => {});
    scripts[0].onload();
    await settled();
    expect(widgets[0]).toMatchObject({ sitekey: 'site-key', size: 'flexible' });
    widgets[0].callback('token-1');
    widgets[0]['expired-callback']();
    expect(tokens).toEqual(['token-1', '']);
  });

  it('uses the compact widget where the flexible one does not fit', async () => {
    const draw = await fresh();
    draw(box(290), 'site-key', () => {}, () => {});
    scripts[0].onload();
    await settled();
    expect(widgets[0].size).toBe('compact');
  });

  it('gives no token when the check breaks, and clears the failure once it passes', async () => {
    const draw = await fresh();
    const tokens: string[] = [];
    const failures: boolean[] = [];
    draw(box(320), 'site-key', (token) => tokens.push(token), (failed) => failures.push(failed));
    scripts[0].onload();
    await settled();
    widgets[0]['error-callback']();
    widgets[0].callback('token-1');
    expect(tokens).toEqual(['', 'token-1']);
    expect(failures).toEqual([true, false]);
  });

  it('reports a blocked script, then loads it again on the next try', async () => {
    const draw = await fresh();
    const failures: boolean[] = [];
    draw(box(320), 'site-key', () => {}, (failed) => failures.push(failed));
    scripts[0].onerror();
    await settled();
    expect(failures).toEqual([true]);
    draw(box(320), 'site-key', () => {}, () => {});
    expect(scripts).toHaveLength(2);
  });

  it('draws nothing when it was removed before the script arrived', async () => {
    const draw = await fresh();
    draw(box(320), 'site-key', () => {}, () => {})();
    scripts[0].onload();
    await settled();
    expect(widgets).toHaveLength(0);
  });

  it('loads one script for several checks and removes only its own widget', async () => {
    const draw = await fresh();
    const removeFirst = draw(box(320), 'site-key', () => {}, () => {});
    draw(box(320), 'site-key', () => {}, () => {});
    scripts[0].onload();
    await settled();
    removeFirst();
    expect(scripts).toHaveLength(1);
    expect(removed).toEqual(['widget-1']);
  });
});
