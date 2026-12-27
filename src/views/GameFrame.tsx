import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { Logo } from '../Logo';
import { useBarColor, useFit, useInstall, type Fit } from '../lib/phone';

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
      <div className={`playing${fit.keys ? ' keys' : ''}${fit.snug ? ' snug' : ''}${fit.wide ? ' wide' : ''}`} style={{ zoom, '--z': zoom, height, top } as CSSProperties}>{children}</div>
    </FitContext.Provider>
  );
}

/** The top of a game's screen: the name, and what this screen offers. Out of the way while typing. */
export function Bar({ children }: { children?: ReactNode }) {
  return <header className="top"><h1 className="brand"><Logo /></h1><div className="row">{children}</div></header>;
}

/** The way back to the rest of the app, and the browser's offer to install it, before a game. */
export function FrontBar() {
  const install = useInstall();
  return <Bar>{install && <button className="barbtn" type="button" onClick={install}>Install app</button>}<a className="barbtn" href="#play">Back to the app</a></Bar>;
}
