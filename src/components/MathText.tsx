import type { ReactNode } from 'react';
import { mathParts, type MathNode } from '../lib/math';

function draw(nodes: MathNode[]): ReactNode {
  return nodes.map((n, i) => {
    if (typeof n === 'string') return n;
    if ('letter' in n) return <i key={i}>{n.letter}</i>;
    if ('sup' in n) return <sup key={i}>{draw(n.sup)}</sup>;
    if ('sub' in n) return <sub key={i}>{draw(n.sub)}</sub>;
    if ('root' in n) return <span key={i} className="root">√<span>{draw(n.root)}</span></span>;
    return <span key={i} className="frac"><span>{draw(n.over[0])}</span><span>{draw(n.over[1])}</span></span>;
  });
}

/** Text from a card, with any math in it set as math. */
export function MathText({ text }: { text: string }) {
  if (!text.includes('\\(')) return <>{text}</>;
  return <>{mathParts(text).map((p, i) => (typeof p === 'string' ? p : <span key={i} className="math" role="math">{draw(p.math)}</span>))}</>;
}
