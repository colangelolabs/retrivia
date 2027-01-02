/** How to get a game onto a TV, for someone who has never done it. Reachable signed in or not. */
export default function TvSetup() {
  const site = window.location.host;
  return (
    <>
      <section className="panel">
        <h2>Play on your TV</h2>
        <p>One person is the game master and runs the game from their phone. The TV shows the board and the scores, and everyone buzzes on their own phone.</p>
        <ul>
          <li>The game master’s phone, signed in to Retrivia.</li>
          <li>A TV with a web browser, or a laptop plugged into the TV.</li>
          <li>A phone for each player. Players need no account.</li>
        </ul>
      </section>

      <section className="panel">
        <h2>1. Open a game on your phone</h2>
        <ol>
          <li>Sign in and tap <b>Start a game</b>.</li>
          <li>Tap <b>Quick mix</b>, or <b>Questions</b> to choose your own.</li>
          <li>If you are playing too, type your name.</li>
          <li>Tap <b>Open the game</b>. Your phone shows a code.</li>
        </ol>
      </section>

      <section className="panel">
        <h2>2. Put it on the TV</h2>
        <ol>
          <li>On the TV, open its web browser. It is often called Internet or Web Browser.</li>
          <li>Go to <b>{site}/tv</b></li>
          <li>Type the code with the remote and choose <b>Show the game</b>.</li>
          <li>If the TV asks, press <b>OK</b> to turn sound on, and turn the volume up.</li>
        </ol>
        <p>No browser on your TV? Plug a laptop into the TV with an HDMI cable, open the same address on it and make the browser full screen.</p>
        <p><b>Check this TV</b>, on the TV’s first screen, tells you whether pictures, sound and the connection work.</p>
      </section>

      <section className="panel">
        <h2>3. Everyone joins</h2>
        <ol>
          <li>On your own phone, go to <b>{site}</b> and tap <b>Join a game</b>.</li>
          <li>Type the code and your name.</li>
          <li>Press <b>Buzz</b> once to check your buzzer. Your name on the TV shows it worked.</li>
          <li>When everyone is in, the game master taps <b>Start</b>.</li>
        </ol>
        <p>New to this? Watch the TV, press the big button on your phone when you know the answer, then say it out loud.</p>
      </section>

      <section className="panel">
        <h2>So that nothing stops the game</h2>
        <ul>
          <li>Turn off the TV’s screensaver, sleep timer or automatic power off, if it has them.</li>
          <li>The game master’s phone runs the game. Keep Retrivia open on it with the screen on, and have it charged or plugged in. If you switch to another app, everyone waits until you are back.</li>
          <li>Songs in Name That Tune play on the game master’s phone, not on the TV. Turn its volume up and silent mode off.</li>
          <li>A player who closed the page can open it again and keeps their place.</li>
          <li>If the TV stays on “Waiting”, check the code and the game master’s screen, then reload the TV’s page.</li>
        </ul>
      </section>

      <section className="panel">
        <h2>For the game master</h2>
        <ul>
          <li>After a player answers, tap <b>Right</b> or <b>Wrong</b>. <b>Undo ruling</b> takes a mistake back.</li>
          <li>In <b>Menu</b>, <b>Players</b> lets you change points or remove someone who has left.</li>
          <li><b>Peek</b> shows the answer on your phone only. If you are playing, you sit that question out.</li>
          <li>In Name That Tune, naming only the song or only the artist earns half, and the others can buzz for the rest.</li>
        </ul>
      </section>
    </>
  );
}
