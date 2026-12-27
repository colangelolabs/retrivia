import { useCallback, useEffect, useMemo, useState } from 'react';
import { Logo } from './Logo';
import { forgetQuestions, waitingQuestions } from './lib/kept';
import { useFit } from './lib/phone';
import { buildQueue, streakOf } from './lib/srs';
import { store } from './lib/store';
import type { Card, Deck, Progress, User } from './lib/types';
import Add from './views/Add';
import Community from './views/Community';
import Decks from './views/Decks';
import GameDoor from './views/GameDoor';
import GameFrame, { FrontBar } from './views/GameFrame';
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

/** Preview copy only: stands in for signing up, and collects nothing. */
const pretend = { signedUp: false };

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
  const [waiting, setWaiting] = useState(waitingQuestions);
  const [keptNote, setKeptNote] = useState('');

  const report = useCallback((e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong. Try again.'), []);

  /** Adds the questions missed in a public quiz to the reviews of whoever has just signed in. If that fails, they keep waiting. */
  const keepWaiting = useCallback(async () => {
    const keys = waitingQuestions();
    if (!keys.length || !pretend.signedUp) return '';
    try {
      const n = await store.keepQuestions(keys);
      forgetQuestions();
      setWaiting([]);
      setKeptNote(n === keys.length ? `Added to your reviews: ${n === 1 ? 'the question' : `the ${n} questions`} you missed.` : `Added to your reviews: ${n} of the ${keys.length} questions you missed. The rest are not in the question bank.`);
      return '';
    } catch (e) {
      return e instanceof Error ? e.message : 'The questions you missed could not be added. Reload the page to try again.';
    }
  }, []);

  const reload = useCallback(async () => {
    let problem = '';
    try {
      const u = await store.user();
      setUser(u);
      if (!u) {
        setDecks([]); setCards([]); setPicked(new Set()); setProgressMap({}); setDays({});
      } else {
        problem = await keepWaiting();
        const d = await store.listDecks();
        const [c, picks, p, dy] = await Promise.all([store.listCards(d.map((x) => x.id)), store.pickedCards(), store.listProgress(), store.reviewDays()]);
        const have = new Set(c.map((x) => x.id));
        setDecks(d); setCards([...c, ...picks.filter((x) => !have.has(x.id))]); setPicked(new Set(picks.map((x) => x.id))); setDays(dy);
        setProgressMap(Object.fromEntries(p.map((x) => [x.card_id, x])));
      }
      setError(problem);
    } catch (e) {
      report(e);
    } finally {
      setLoaded(true);
    }
  }, [keepWaiting, report]);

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

  const { zoom } = useFit();

  if (game) {
    return (
      <GameFrame>
        {error && <p className="notice warn" role="alert">{error}</p>}
        {!game.hosting ? <GameJoin key={game.code} code={game.code} /> : !loaded ? <p className="empty">Loading…</p> : signedOut ? <><FrontBar /><main className="screen fill"><SignIn report={report} /></main></> : <GameHost report={report} />}
      </GameFrame>
    );
  }

  return (
    <div className="wrap" style={{ zoom }}>
      <header className="top">
        <h1 className="brand"><Logo /></h1>
        {!signedOut && (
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
      ) : waiting.length ? (
        <>
          <form className="panel" onSubmit={(e) => { e.preventDefault(); pretend.signedUp = true; void reload(); }}>
            <h2>{waiting.length === 1 ? 'Keep the one you missed' : `Keep the ${waiting.length} you missed`}</h2>
            <p>Type your email address and we will send you a link that signs you in. If you are new, it makes your account too. Open it in this browser, because that is where your questions are waiting.</p>
            <label htmlFor="email">Email<input type="text" id="email" value="you@example.com" readOnly /></label>
            <div className="row">
              <button className="btn primary" type="submit">Pretend to sign up</button>
              <button className="btn quiet" type="button" onClick={() => { forgetQuestions(); setWaiting([]); }}>No thanks</button>
            </div>
            <p className="credit">This is a test copy. The address is made up, and nothing is sent or collected.</p>
          </form>
          <GameDoor mayStart={false} />
        </>
      ) : signedOut ? (
        <>
          {!waiting.length && <GameDoor mayStart={false} />}
          <SignIn report={report} waiting={waiting.length} onForget={() => { forgetQuestions(); setWaiting([]); }} />
          {!!waiting.length && <GameDoor mayStart={false} />}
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
          {view === 'review' && keptNote && <p className="msg" role="status">{keptNote}</p>}
          {view === 'review' && <Review data={data} queue={queue} waitingNew={waitingNew} now={now} />}
          {view === 'review' && <GameDoor mayStart />}
          {view === 'play' && <Play data={data} />}
          {view === 'add' && <Add data={data} />}
          {view === 'decks' && <Decks data={data} now={now} />}
          {view === 'community' && <Community data={data} />}
          {view === 'you' && <You data={data} now={now} />}
        </>
      )}
      <footer className="foot"><a href="#credits">Question and image credits</a> · <a href="#privacy">Privacy</a> · <a href="/quizzes">Quizzes</a></footer>
    </div>
  );
}
