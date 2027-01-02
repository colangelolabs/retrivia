import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react';
import { Logo } from '../Logo';
import { oneTap, useBarColor, useFit, useInstall, type Fit } from '../lib/phone';

/** The front page. */
export const HOME = '#review';

const FitContext = createContext<Fit>({ zoom: 1, height: 700, top: 0, keys: false, snug: false, wide: false });
/** The room a game's screen has. */
export const useRoom = () => useContext(FitContext);

/** Around every screen of a hosted game: exactly what is in sight of the window, so the page never scrolls. */
export default function GameFrame({ children }: { children: ReactNode }) {
  const fit = useFit();
  useBarColor('#0b0a0d');
  const { zoom, height, top } = fit;
  return (
    <FitContext.Provider value={fit}>
      <div className={`playing${fit.keys ? ' keys' : ''}${fit.snug ? ' snug' : ''}${fit.wide ? ' wide' : ''}`} style={{ zoom, '--z': zoom, '--h': height, height, top } as CSSProperties}>{children}</div>
    </FitContext.Provider>
  );
}

/**
 * The top of a game's screen: the name, which leads home, and what this screen offers. Out of the way while
 * typing. During a game `onHome` asks first. It is a button there, so that no second tab opens the same game.
 */
export function Bar({ children, onHome }: { children?: ReactNode; onHome?: () => void }) {
  return (
    <header className="top">
      <h1 className="brand">{onHome ? <button type="button" aria-label="Retrivia home" onClick={onHome}><Logo /></button> : <a href={HOME} aria-label="Retrivia home"><Logo /></a>}</h1>
      <div className="row">{children}</div>
    </header>
  );
}

/** Asked before the way home out of a game that is on. Going keeps the game and the place in it. */
export function HomeCheck({ children, onStay }: { children: ReactNode; onStay: () => void }) {
  const [once] = useState(() => oneTap());
  function stay() {
    onStay();
    // Back to the logo for a keyboard, unless the screen has a field that wants to be typed in.
    window.setTimeout(() => { if (document.activeElement === document.body) document.querySelector<HTMLElement>('.brand button')?.focus(); });
  }
  return (
    <main className="screen" onKeyDown={(e) => { if (e.key === 'Escape') stay(); }}>
      <div className="fill" id="home-check"><h2>Go to the home screen?</h2>{children}</div>
      <div className="dock">
        <button className="btn primary" type="button" autoFocus aria-describedby="home-check" onClick={() => once(stay)}>Keep playing</button>
        <button className="btn" type="button" onClick={() => once(() => { window.location.hash = HOME; })}>Go home</button>
      </div>
    </main>
  );
}

/** The way back to the rest of the app, and the browser's offer to install it, before a game. */
export function FrontBar() {
  const install = useInstall();
  return <Bar>{install && <button className="barbtn" type="button" onClick={install}>Install app</button>}<a className="barbtn" href="#play">Back to the app</a></Bar>;
}
