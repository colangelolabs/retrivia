/** The ways into a hosted game, on the front page and the Play tab. Joining and the TV need no account. */
export default function GameDoor({ mayStart }: { mayStart: boolean }) {
  return (
    <section className="panel">
      <h2>Play together</h2>
      <p>{mayStart ? 'One person runs a buzzer game and everyone joins from their phone.' : 'Is someone running a game? All you need is their code.'}</p>
      <div className="row">
        <a className="btn primary" href="#join">Join a game</a>
        {mayStart && <a className="btn quiet" href="#game">Start a game</a>}
        <a className="btn quiet" href="/tv">Open the TV screen</a>
      </div>
    </section>
  );
}
