/**
 * Math in a card is LaTeX between \( and \), so that a dollar sign stays a dollar sign. Only what the
 * questions use is understood: powers, subscripts, fractions, roots and a few signs. public/tv.js has
 * the same rules for the TV.
 */
export type MathNode = string | { letter: string } | { sup: MathNode[] } | { sub: MathNode[] } | { over: [MathNode[], MathNode[]] } | { root: MathNode[] };

const SIGNS: Record<string, string> = { times: '×', div: '÷', cdot: '·', pm: '±', le: '≤', ge: '≥', ne: '≠', approx: '≈', pi: 'π', theta: 'θ', infty: '∞', circ: '°', sum: '∑', int: '∫', ldots: '…', sin: 'sin', cos: 'cos', tan: 'tan', log: 'log', ln: 'ln', '%': '%', '!': '', ',': ' ', ';': ' ' };

/** The parts of one stretch of math, and where in it they ended. */
function read(s: string, from: number, one: boolean): [MathNode[], number] {
  const out: MathNode[] = [];
  let i = from;
  const group = (): MathNode[] => {
    while (s[i] === ' ') i++;
    // The whole of what is in braces, or else the one thing that follows, as in x^2.
    const [nodes, end] = s[i] === '{' ? read(s, i + 1, false) : read(s, i, true);
    i = end;
    return nodes;
  };
  while (i < s.length) {
    const c = s[i++];
    if (c === '}') break;
    if (c === '{') { const [nodes, end] = read(s, i, false); out.push(...nodes); i = end; }
    else if (c === '^') out.push({ sup: group() });
    else if (c === '_') out.push({ sub: group() });
    else if (c === '\\') {
      const name = /^[A-Za-z]+|^./.exec(s.slice(i))?.[0] ?? '';
      i += name.length;
      if (name === 'frac') out.push({ over: [group(), group()] });
      else if (name === 'sqrt') out.push({ root: group() });
      else out.push(SIGNS[name] ?? name);
    } else if (/[A-Za-z]/.test(c)) out.push({ letter: c });
    else out.push(c === '-' ? '−' : c);
    if (one) break;
  }
  return [out, i];
}

/** The text in order: plain words as they are, and each stretch of math as its parts. */
export function mathParts(text: string): (string | { math: MathNode[] })[] {
  return text.split(/\\\((.*?)\\\)/g).map((part, i) => (i % 2 ? { math: read(part, 0, false)[0] } : part)).filter((p) => p !== '');
}

const RAISED: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const wrap = (s: string) => (/^[\w.π]+$/.test(s) ? s : `(${s})`);
function flat(nodes: MathNode[]): string {
  return nodes.map((n) => {
    if (typeof n === 'string') return n;
    if ('letter' in n) return n.letter;
    if ('over' in n) return `${wrap(flat(n.over[0]))}/${wrap(flat(n.over[1]))}`;
    if ('root' in n) return `√${wrap(flat(n.root))}`;
    if ('sub' in n) return flat(n.sub);
    const up = flat(n.sup);
    return up === '°' ? up : /^\d+$/.test(up) ? [...up].map((d) => RAISED[d]).join('') : `^${wrap(up)}`;
  }).join('');
}

/** The same text as somebody would type it, for matching answers and for screen readers. */
export const plainMath = (text: string): string => (text.includes('\\(') ? mathParts(text).map((p) => (typeof p === 'string' ? p : flat(p.math))).join('') : text);
