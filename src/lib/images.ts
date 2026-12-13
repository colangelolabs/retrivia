// Pictures a question can show. A card stores a short key, not a URL, so the app decides where
// images come from. Today the only kind is "flag:<country code>".
//
// Flag images are the 4x3 SVG files from the flag-icons npm package (github.com/lipis/flag-icons,
// MIT license, version pinned in package.json). They are copied into the build and served from
// this site, not loaded from another server. The key is the ISO 3166-1 alpha-2 country code.
const FLAGS = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function resolveImage(key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith('flag:')) return FLAGS[`/node_modules/flag-icons/flags/4x3/${key.slice(5)}.svg`] ?? null;
  return null;
}
