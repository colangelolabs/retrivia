import { lastGame } from './GameHost';
import { lastSeat } from './GameJoin';

/** The part this device has in a game that is still on, after leaving it through the logo or closing the page. */
export const openGame = (mayStart: boolean) => (mayStart && lastGame() ? 'host' : lastSeat() ? 'player' : null);

/** The ways into a hosted game, on the front page and the Play tab. Joining and the TV need no account. */
export default function GameDoor({ mayStart }: { mayStart: boolean }) {
  const open = openGame(mayStart);
  return (
    <section className="panel">
      <h2>{open ? 'Your game is still open' : 'Play together'}</h2>
      <p>{open === 'host' ? 'Everyone keeps their place and their points. It waits for you.' : open ? 'You keep your place and your points.' : mayStart ? 'One person runs a buzzer game and everyone joins from their phone.' : 'Is someone running a game? All you need is their code.'}</p>
      <div className="row">
        {open && <a className="btn primary" href={open === 'host' ? '#game' : '#join'}>Back to your game</a>}
        {!open && <a className="btn primary" href="#join">Join a game</a>}
        {!open && mayStart && <a className="btn quiet" href="#game">Start a game</a>}
        <a className="btn quiet" href="/tv">Open the TV screen</a>
      </div>
    </section>
  );
}
