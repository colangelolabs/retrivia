import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Logo } from './Logo';
import { useBarColor, useInstall, usePhoneSize } from './lib/phone';
import { buildQueue, streakOf } from './lib/srs';
import { store } from './lib/store';
import type { Card, Deck, Progress, User } from './lib/types';
import Add from './views/Add';
import Community from './views/Community';
import Decks from './views/Decks';
import GameDoor from './views/GameDoor';
import GameHost from './views/GameHost';
import GameJoin from './views/GameJoin';
import Play from './views/Play';
import Privacy from './views/Privacy';
import Review from './views/Review';
import You, { Credits, SignIn } from './views/You';

const VIEWS = ['review', 'play', 'add', 'decks', 'community', 'you'] as const;
type View = (typeof VIEWS)[number];
const LABELS: Record<View, string> = { review: 'Review', play: 'Play', add: 'Add', decks: 'Decks', community: 'Community', you: 'You' };

const PAGES = ['credits', 'privacy'] as const;
type Page = (typeof PAGES)[number];

/** The page named by the hash (a screen with no tab), or null when the hash names a tab. */
function currentPage(): Page | null {
  const h = window.location.hash.slice(1);
  return PAGES.find((p) => p === h) ?? null;
}

/** A hosted game has its own screens: "#game" runs one, "#join" or "#join-<code>" joins one. */
function currentGame(): { hosting: boolean; code: string } | null {
  const m = /^#(game|join)(?:-([A-Za-z0-9]+))?$/.exec(window.location.hash);
  return m && { hosting: m[1] === 'game', code: (m[2] ?? '').toUpperCase() };
}

function currentView(): View {
  const h = window.location.hash.slice(1) as View;
  return VIEWS.includes(h) ? h : 'review';
}

export interface AppData {
  user: User | null;
  decks: Deck[];
  cards: Card[];
  /** Ids of questions saved one at a time from the bank, rather than through a deck. */
  picked: Set<string>;
  progress: Record<string, Progress>;
  days: Record<string, number>;
  reload: () => Promise<void>;
  setProgress: (p: Progress) => void;
  bumpDay: (day: string) => void;
  report: (e: unknown) => void;
}

/** Around every screen of a hosted game. */
function GameFrame({ children }: { children: ReactNode }) {
  const { zoom, short } = usePhoneSize();
  const install = useInstall();
  useBarColor('#0b0a0d');
  return (
    <div className={`wrap playing${short ? ' short' : ''}`} style={{ zoom, '--z': zoom } as CSSProperties}>
      <header className="top">
        <h1 className="brand"><Logo /></h1>
        {install && <button className="link" type="button" onClick={install}>Install app</button>}
        <a href="#play">Back to the app</a>
      </header>
      {children}
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<View>(currentView);
  const [page, setPage] = useState(currentPage);
  const [game, setGame] = useState(currentGame);
  const [user, setUser] = useState<User | null>(null);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [progress, setProgressMap] = useState<Record<string, Progress>>({});
  const [days, setDays] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const report = useCallback((e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong. Try again.'), []);

  const reload = useCallback(async () => {
    try {
      const u = await store.user();
      setUser(u);
      if (!u) {
        setDecks([]); setCards([]); setPicked(new Set()); setProgressMap({}); setDays({});
      } else {
        const d = await store.listDecks();
        const [c, picks, p, dy] = await Promise.all([store.listCards(d.map((x) => x.id)), store.pickedCards(), store.listProgress(), store.reviewDays()]);
        const have = new Set(c.map((x) => x.id));
        setDecks(d); setCards([...c, ...picks.filter((x) => !have.has(x.id))]); setPicked(new Set(picks.map((x) => x.id))); setDays(dy);
        setProgressMap(Object.fromEntries(p.map((x) => [x.card_id, x])));
      }
      setError('');
    } catch (e) {
      report(e);
    } finally {
      setLoaded(true);
    }
  }, [report]);

  useEffect(() => {
    void reload();
    return store.onAuthChange(() => void reload());
  }, [reload]);

  useEffect(() => {
    const onHash = () => { setView(currentView()); setPage(currentPage()); setGame(currentGame()); };
    window.addEventListener('hashchange', onHash);
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => { window.removeEventListener('hashchange', onHash); window.clearInterval(tick); };
  }, []);

  const data: AppData = useMemo(() => ({
    user, decks, cards, picked, progress, days, reload, report,
    setProgress: (p) => { setProgressMap((m) => ({ ...m, [p.card_id]: p })); setNow(Date.now()); },
    bumpDay: (day) => setDays((d) => ({ ...d, [day]: (d[day] ?? 0) + 1 })),
  }), [user, decks, cards, picked, progress, days, reload, report]);

  const { queue, waitingNew } = useMemo(() => buildQueue(cards, progress, now), [cards, progress, now]);
  const longTerm = cards.filter((c) => (progress[c.id]?.interval ?? 0) >= 30).length;
  const signedOut = store.mode === 'cloud' && loaded && !user;

  const { zoom } = usePhoneSize();

  if (game) {
    return (
      <GameFrame>
        {error && <p className="notice warn" role="alert">{error}</p>}
        {!game.hosting ? <GameJoin key={game.code} code={game.code} /> : !loaded ? <p className="empty">Loading…</p> : signedOut ? <SignIn report={report} /> : <GameHost report={report} />}
      </GameFrame>
    );
  }

  return (
    <div className="wrap" style={{ zoom }}>
      <header className="top">
        <h1 className="brand">Re<span>trivia</span></h1>
        {!signedOut && view !== 'review' && (
          <nav aria-label="Sections">
            {VIEWS.map((v) => (
              <a key={v} href={`#${v}`} aria-current={v === view && !page ? 'page' : undefined}>{LABELS[v]}</a>
            ))}
          </nav>
        )}
      </header>

      {error && <p className="notice warn" role="alert">{error}</p>}

      {page ? (
        <main className="stack">{page === 'credits' ? <Credits /> : <Privacy />}<a className="btn quiet" href="#review">Back</a></main>
      ) : !loaded ? (
        <p className="empty">Loading your cards…</p>
      ) : signedOut || view === 'review' ? (
        <>
          <GameDoor mayStart={false} />
          {/* For the trial copy only: it has no accounts, so this stands where the sign-in is. */}
          <section className="panel"><h2>Run a game</h2><p>On retrivia.app you sign in here first. This trial copy lets you start right away.</p><div className="row"><a className="btn" href="#game">Start a game</a></div></section>
          {signedOut && <SignIn report={report} />}
        </>
      ) : (
        <>
          <section className="stats" aria-label="Your deck">
            <div className={`stat due${queue.length ? '' : ' zero'}`}><b>{queue.length}</b><small>to review now</small></div>
            <div className="stat"><b>{cards.length}</b><small>cards</small></div>
            <div className="stat"><b>{longTerm}</b><small>a month or more apart</small></div>
            <div className="stat"><b>{streakOf(days, now)}</b><small>day streak</small></div>
          </section>
          {store.mode === 'local' && view === 'review' && (
            <p className="notice">Cards are saved in this browser only. Connect a Supabase project to get accounts and shared decks.</p>
          )}
          {view === 'review' && <Review data={data} queue={queue} waitingNew={waitingNew} now={now} />}
          {view === 'review' && <GameDoor mayStart />}
          {view === 'play' && <Play data={data} />}
          {view === 'add' && <Add data={data} />}
          {view === 'decks' && <Decks data={data} now={now} />}
          {view === 'community' && <Community data={data} />}
          {view === 'you' && <You data={data} now={now} />}
        </>
      )}
      <footer className="foot"><a href="#credits">Question and image credits</a> · <a href="#privacy">Privacy</a></footer>
    </div>
  );
}
