// Pictures a question can show. A card stores a short key, not a URL, so the app decides where
// images come from. Today the only kind is "flag:<country code>", drawn from the flag-icons package.
const FLAGS = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function resolveImage(key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith('flag:')) return FLAGS[`/node_modules/flag-icons/flags/4x3/${key.slice(5)}.svg`] ?? null;
  return null;
}
