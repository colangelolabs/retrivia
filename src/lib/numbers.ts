/** 300000 as "300,000". Years have no comma. */
export const commas = (n: number, unit = '') => (unit === 'year' ? String(n) : n.toLocaleString('en-US'));

/** From a million up, the size in words, so that a missing zero shows: 8100000 is "8.1 million". */
export function inWords(n: number): string {
  const [size, word] = n >= 1e12 ? [1e12, 'trillion'] : n >= 1e9 ? [1e9, 'billion'] : [1e6, 'million'];
  return n < 1e6 ? '' : `${n % (size / 100) ? 'about ' : ''}${Number((n / size).toFixed(2)).toLocaleString('en-US')} ${word}`;
}
