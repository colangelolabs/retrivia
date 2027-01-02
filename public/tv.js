// The TV screen of a hosted game. It joins with the game's code, shows what every player may see, and
// plays the sounds. Written in 2015 JavaScript with no libraries and served as is, so that the
// browser built into an older TV can run it. src/lib/gameRoom.ts describes the messages.
(function () {
  'use strict';
  var root = document.getElementById('tv');
  var URL_ = meta('supabase-url');
  var KEY = meta('supabase-key');
  // Without a Supabase project the page is a copy for one browser: the game is in another tab.
  var LOCAL = URL_.indexOf('http') !== 0 || location.search.indexOf('?packs') === 0; // test copy only: the second half
  var SAVED = 'retrivia.tv';
  var STALE = 11000;
  var SLOW = 8000; // how long to wait for the game before saying what may be wrong
  var LOST = 45000; // how long the board stays up without a word from the game master's phone

  var seat = null; // { code, channel, seat, player }
  var view = null, newest = 0, heardAt = 0, viewAt = 0, upAt = 0, live = false, offset = 0, samples = [], atLeast = -Infinity;
  var line = null; // the connection
  var drawn = '', notice = '', checking = false;
  var stage = null; // what stays on the page through a game: { page, main, list, flood, cards, states, up }
  var early = null; // the next question's emojis, kept so that they are loaded when it opens
  var audio = null, playing = null, sounds = {}, pictures = {}, played = '';
  var effects = {}, mixer = null; // the game's own sounds, made by tv-sounds.js, and what they go through
  var was = null; // what the screen has already made a sound or a movement for
  var opened = null; // where on the board the tile was that has just been chosen

  function meta(name) { var m = document.querySelector('meta[name="' + name + '"]'); return m ? m.getAttribute('content') || '' : ''; }
  function now() { return new Date().getTime(); }
  function hostNow() { return now() + offset; }
  function save() { try { localStorage.setItem(SAVED, JSON.stringify(seat)); } catch (e) { /* only a reload is affected */ } }
  function forget() { seat = null; view = null; was = null; newest = 0; live = false; if (line) line.close(); line = null; try { localStorage.removeItem(SAVED); } catch (e) { /* same */ } }

  // Building the page. Text is always set as text, never as HTML.
  // Math in a card is LaTeX between \( and \). src/lib/math.ts has the same rules.
  var SIGNS = { times: '\u00d7', div: '\u00f7', cdot: '\u00b7', pm: '\u00b1', le: '\u2264', ge: '\u2265', ne: '\u2260', approx: '\u2248', pi: '\u03c0', theta: '\u03b8', infty: '\u221e', circ: '\u00b0', sum: '\u2211', 'int': '\u222b', ldots: '\u2026', sin: 'sin', cos: 'cos', tan: 'tan', log: 'log', ln: 'ln', '%': '%', '!': '', ',': ' ', ';': ' ' };
  /** Puts the math that starts at `from` into `to`, and returns where it ended. */
  function math(to, s, from, one) {
    var i = from;
    function group(tag, cls, into) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      while (s.charAt(i) === ' ') i++;
      i = s.charAt(i) === '{' ? math(e, s, i + 1, false) : math(e, s, i, true);
      into.appendChild(e);
      return e;
    }
    function word(text) { to.appendChild(document.createTextNode(text)); }
    while (i < s.length) {
      var c = s.charAt(i++);
      if (c === '}') break;
      if (c === '{') i = math(to, s, i, false);
      else if (c === '^') group('sup', '', to);
      else if (c === '_') group('sub', '', to);
      else if (c === '\\') {
        var found = /^[A-Za-z]+|^./.exec(s.slice(i)), name = found ? found[0] : '';
        i += name.length;
        if (name === 'frac') { var f = document.createElement('span'); f.className = 'frac'; group('span', '', f); group('span', '', f); to.appendChild(f); }
        else if (name === 'sqrt') { var r = document.createElement('span'); r.className = 'root'; r.appendChild(document.createTextNode('\u221a')); group('span', '', r); to.appendChild(r); }
        else word(SIGNS.hasOwnProperty(name) ? SIGNS[name] : name);
      } else if (/[A-Za-z]/.test(c)) { var v = document.createElement('i'); v.appendChild(document.createTextNode(c)); to.appendChild(v); }
      else word(c === '-' ? '\u2212' : c);
      if (one) break;
    }
    return i;
  }
  function write(e, text) {
    var parts = text.split(/\\\(([\s\S]*?)\\\)/g);
    for (var i = 0; i < parts.length; i++) {
      if (i % 2) { var m = document.createElement('span'); m.className = 'math'; math(m, parts[i], 0, false); e.appendChild(m); }
      else if (parts[i]) e.appendChild(document.createTextNode(parts[i]));
    }
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) write(e, String(text));
    return e;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function button(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function show() {
    stage = null; root.className = ''; root.innerHTML = '';
    var page = add(root, el('div', 'page')).lastChild;
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) page.appendChild(arguments[i]);
  }
  /** The name, with the buzzer inside the R. The phones draw the same shapes from src/Logo.tsx. */
  function brand() {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    function part(node, at) { for (var k in at) node.setAttribute(k, at[k]); return node; }
    function shape(tag, at) { svg.appendChild(part(document.createElementNS(NS, tag), at)); }
    part(svg, { viewBox: '0 0 442 104', role: 'img', 'aria-label': 'Retrivia', fill: 'currentColor' });
    shape('path', { 'fill-rule': 'evenodd', d: 'M63.2 68.8L80.9 89.6Q89.8 100 76.1 100L65.3 100Q58.5 100 54 94.9L35.4 74.3Q33.5 72.2 30.7 72.2L30.1 72.2Q27.3 72.2 27.3 75L27.3 89.8Q27.3 100 17.1 100L10.2 100Q0 100 0 89.8L0 11.4Q0 0 11.4 0L46.6 0A36.4 36.4 0 0 1 63.2 68.8ZM19.9 36.4a26.7 26.7 0 1 0 53.4 0a26.7 26.7 0 1 0 -53.4 0Z' });
    shape('path', { stroke: 'currentColor', 'stroke-width': '3.4', 'stroke-linejoin': 'round', d: 'M123.1 101.4Q113.8 101.4 107 97.4Q100.1 93.5 96.3 86.4Q92.5 79.2 92.5 69.6Q92.5 59.9 96.3 52.8Q100.1 45.7 106.9 41.7Q113.7 37.8 123 37.8Q132.1 37.8 138.8 41.7Q145.5 45.7 149.2 53.1Q152.9 60.5 152.9 70.7V74.1H110.1Q110.4 81.4 114 84.9Q117.6 88.4 123.5 88.4Q127.8 88.4 130.7 86.6Q133.6 84.8 134.8 81L152 82.1Q149.6 91.1 141.9 96.3Q134.2 101.4 123.1 101.4ZM110.1 63.7H135.4Q135.1 57 131.7 53.7Q128.4 50.4 123 50.4Q117.7 50.4 114.2 53.8Q110.8 57.3 110.1 63.7Z M188.2 100Q178.8 100 174.4 95.6Q169.9 91.3 169.9 81.7V24.8H187V79.7Q187 84.1 188.9 85.7Q190.7 87.3 194.5 87.3H203V100ZM160.2 51.8V39.1H203V51.8Z M210.6 100V39.1H226.7L227.3 56.8L226.1 56.5Q227.5 47.3 231.3 43.2Q235 39.1 241.6 39.1H247.2V53.2H241.6Q236.8 53.2 233.8 54.5Q230.7 55.7 229.2 58.4Q227.6 61.2 227.6 65.8V100Z M255.9 100V39.1H273V100ZM255.6 31.6V18H273.2V31.6Z M302 100 279.8 39.1H297.6L312 82.8L326.3 39.1H344.2L321.8 100Z M351.1 100V39.1H368.1V100ZM350.8 31.6V18H368.4V31.6Z M398.1 101.4Q388.7 101.4 382.7 97Q376.8 92.6 376.8 84.8Q376.8 76.7 381.8 72.3Q386.9 68 396.8 65.9L416.4 62.1Q416.4 56.2 413.7 53.1Q411.1 50.1 406.1 50.1Q401.2 50.1 398.5 52.4Q395.7 54.6 395 58.9L377.8 58.1Q379.5 48.1 386.8 42.9Q394.2 37.8 406.1 37.8Q419.7 37.8 426.6 44.2Q433.5 50.7 433.5 63.2V84Q433.5 86.6 434.3 87.4Q435.2 88.3 436.9 88.3H438.6V100Q437.8 100.2 436 100.5Q434.3 100.7 432.5 100.7Q428.9 100.7 425.8 99.4Q422.7 98.2 420.7 95.2Q418.8 92.2 418.8 86.6L420.3 87.7Q419.1 91.8 416.2 94.9Q413.4 98 408.8 99.7Q404.2 101.4 398.1 101.4ZM402.2 89.7Q406.4 89.7 409.6 88Q412.8 86.4 414.6 83.2Q416.4 80 416.4 75.7V72.7L402.6 75.7Q398.5 76.5 396.4 78.4Q394.3 80.2 394.3 83.2Q394.3 86.3 396.3 88Q398.4 89.7 402.2 89.7Z' });
    shape('circle', { cx: '46.6', cy: '39.8', r: '21.6', fill: '#8f3d2a' });
    shape('circle', { cx: '46.6', cy: '33.5', r: '21.6', fill: '#ff7a5c' });
    return add(el('h1'), svg);
  }
  /** `home` makes the name lead to the front page. Not during a game, where a stray OK on the remote would take the board away. */
  function head(right, home) {
    var name = brand(), link;
    if (home) {
      link = el('a');
      link.href = '/';
      link.setAttribute('aria-label', 'Retrivia home');
      link.appendChild(name.firstChild);
      name.appendChild(link);
    }
    return add(el('div', 'head'), name, el('p', 'muted', right));
  }

  // The server.
  function request(method, path, body, type, done) {
    var x = new XMLHttpRequest();
    x.open(method, path, true);
    if (type) x.responseType = type;
    // A request that never comes back would otherwise stop the TV from ever asking again.
    x.timeout = 15000;
    x.ontimeout = function () { done('No answer from the server.'); };
    if (body) { x.setRequestHeader('apikey', KEY); x.setRequestHeader('Content-Type', 'application/json'); }
    x.onload = function () { if (x.status >= 200 && x.status < 300) done(null, x.response); else done('The server said ' + x.status + '.'); };
    x.onerror = function () { done('No connection to the server.'); };
    x.send(body ? JSON.stringify(body) : null);
  }
  function call(name, args, done) {
    request('POST', URL_ + '/rest/v1/rpc/' + name, args, '', function (err, text) {
      if (err) return done(err);
      var value;
      try { value = JSON.parse(text); } catch (e) { return done('The server gave an answer this page cannot read.'); }
      done(null, value);
    });
  }
  var PROBLEMS = { code: 'No game is open with that code. Open the game on the game master’s phone first.', full: 'That game is full.', locked: 'The game master has locked this game.', wait: 'Too many wrong codes. Wait ten minutes.' };
  function enter(code, done) {
    if (LOCAL) return done(null, { code: code, channel: code, seat: 'tv', player: 'tv-' + now() });
    call('join_game', { p_code: code }, function (err, r) {
      if (err || r.problem) return done(err || PROBLEMS[r.problem] || 'Something went wrong. Try again.');
      done(null, { code: code, channel: r.channel, seat: r.seat, player: r.player });
    });
  }

  // The connection to the other devices: Supabase Realtime, spoken directly.
  function connect(channel) {
    var ws, beat, retry, ref = 0, topic = 'realtime:game:' + channel, closed = false, up = false;
    if (LOCAL) {
      ws = new BroadcastChannel('game:' + channel);
      ws.onmessage = function (e) { receive(e.data); };
      setTimeout(sync, 50);
      return { up: function () { return true; }, send: function (m) { ws.postMessage(m); }, close: function () { ws.close(); } };
    }
    function push(t, event, payload) { ref++; ws.send(JSON.stringify({ topic: t, event: event, payload: payload, ref: String(ref), join_ref: t === topic ? '1' : null })); }
    function open() {
      ref = 0; up = false;
      ws = new WebSocket(URL_.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(KEY) + '&vsn=1.0.0');
      ws.onopen = function () {
        push(topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], 'private': false } });
        beat = setInterval(function () { push('phoenix', 'heartbeat', {}); }, 25000);
      };
      ws.onmessage = function (e) {
        var m = JSON.parse(e.data);
        if (m.topic !== topic) return;
        if (m.event === 'phx_reply' && m.ref === '1' && m.payload.status === 'ok') { up = true; sync(); }
        else if (m.event === 'broadcast' && m.payload.event === 'm') receive(m.payload.payload);
        else if (m.event === 'phx_error' || m.event === 'phx_close') ws.close();
      };
      ws.onclose = function () { up = false; clearInterval(beat); if (!closed) retry = setTimeout(open, 2000); };
    }
    open();
    return {
      up: function () { return up; },
      send: function (m) { if (up) push(topic, 'broadcast', { type: 'broadcast', event: 'm', payload: m }); },
      close: function () { closed = true; clearTimeout(retry); clearInterval(beat); ws.close(); }
    };
  }
  function ping() { if (line && seat) line.send({ t: 'ping', id: seat.player, c: now(), tv: true }); }
  function sync() { samples = []; atLeast = -Infinity; for (var i = 0; i < 6; i++) setTimeout(ping, i * 250); }

  function receive(m) {
    if (!m || !seat) return;
    if (m.t === 'pong' && m.id === seat.player) {
      var rtt = now() - m.c;
      if (rtt < 0 || rtt > 1500) return; // too rough to use
      samples.push({ rtt: rtt, offset: m.h - m.c - rtt / 2 });
      if (samples.length > 8) samples.shift();
      offset = samples.reduce(function (a, b) { return b.rtt < a.rtt ? b : a; }).offset;
    } else if (m.t === 'view' && m.n > newest) {
      newest = m.n; heardAt = viewAt = now(); live = true; view = m.view;
      // A view cannot arrive before it was sent, which will do for a clock until a reading comes back.
      atLeast = Math.max(atLeast, m.n - now());
      if (!samples.length) { offset = atLeast; ping(); }
      draw();
    } else if (m.t === 'moved') check();
    else if (m.t === 'ended') gameOver();
  }
  /** The game master has ended the game: says so with the scores, and then waits for the next one. */
  function gameOver() {
    var old = seat, list = el('ol', 'final');
    if (view) ranked().forEach(function (p, i, order) { add(list, el('li', '', placeOf(order, i) + '. ' + p.name + ' ' + p.score)); });
    stopSound(); forget(); drawn = '';
    show(head('Retrivia on TV', true), add(el('div', 'main'), el('p', 'huge', 'Game over'), list, el('p', 'muted', 'Thanks for playing'), add(el('div'), button('Next game', 'go', function () { unlock(); next(old); }))));
    root.querySelector('button.go').focus();
    // Long enough to read a full table of scores.
    setTimeout(function () { if (!seat && root.contains(list)) next(old); }, 60000);
  }
  /** Without a server the seat is still good, so the next game with this code shows by itself. */
  function next(old) { if (LOCAL) begin(old); else joinScreen('', old.code); }
  /** Asks where the game is now, and connects there. */
  function check() {
    if (checking || !seat) return;
    if (LOCAL) { line.close(); line = connect(seat.channel); return; }
    checking = true;
    var asked = seat;
    call('game_channel', { p_seat: asked.seat }, function (err, channel) {
      checking = false;
      if (err || seat !== asked) return;
      if (channel === null) { var old = seat.code; forget(); stopSound(); joinScreen('That game is over, or this TV was removed from it.', old); return; }
      seat.channel = channel; save();
      // The game master's clock may have stepped back, or be another phone's, and its views still count.
      newest = 0;
      if (line) line.close();
      line = connect(channel);
    });
  }

  // Pictures and sounds. "media:<id>" is kept on the server. The name comes from another device, so anything
  // else can only mean a picture written out in full or, whatever it says, a file on this site.
  function media(ref, done) {
    if (ref.indexOf('data:image/') === 0) return done(null, 'data:image/' + ref.slice(11));
    if (ref.indexOf('media:') !== 0) return done(null, '/./' + ref.slice(1));
    call('read_game_media', { p_seat: seat.seat, p_id: ref.slice(6) }, function (err, data) { done(err || (data ? null : 'missing'), data); });
  }
  /** Pictures are kept, because the page is drawn again each time someone buzzes. */
  function loadPicture(ref, done) {
    if (pictures[ref]) return done(pictures[ref]);
    media(ref, function (err, address) { if (!err) { pictures = {}; pictures[ref] = address; done(address); } });
  }
  function toBuffer(address, done) {
    // The test tune is the only sound that is a file here. All others come from the server.
    if (address.indexOf('data:') !== 0) return request('GET', '/tv-test.wav', null, 'arraybuffer', done);
    var raw = atob(address.slice(address.indexOf(',') + 1)), bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    done(null, bytes.buffer);
  }
  /** Sound may only start after a press on this page, so every button that begins something calls this. */
  function unlock() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audio) audio = new Ctx();
    if (audio.state === 'suspended' && audio.resume) audio.resume();
    if (!mixer) prepare();
  }
  /** Makes the game's own sounds ahead of time, a few at a time, so that a slow TV does not stop for them. */
  function prepare() {
    try {
      // Holds the level down when several players buzz together.
      mixer = audio.createDynamicsCompressor ? audio.createDynamicsCompressor() : audio.createGain();
      mixer.connect(audio.destination);
    } catch (e) { mixer = null; return; }
    var list = [['pick'], ['right'], ['wrong'], ['time'], ['win']];
    for (var i = 0; i < COLORS; i++) list.push(['buzz', i]);
    (function next() { if (list.length) { effect.apply(null, list.shift()); setTimeout(next, 30); } })();
  }
  function effect(name, n) {
    var key = name + (n || '');
    if (!effects[key]) {
      try {
        var samples = window.tvSound(name, n, audio.sampleRate);
        effects[key] = audio.createBuffer(1, samples.length, audio.sampleRate);
        effects[key].getChannelData(0).set(samples);
      } catch (e) { return null; }
    }
    return effects[key];
  }
  /** One of the game's own sounds. The game never needs it: a TV that cannot play it carries on. */
  function sfx(name, n) {
    if (!soundReady() || !mixer) return;
    try {
      var source = audio.createBufferSource();
      source.buffer = effect(name, n);
      source.connect(mixer);
      source.start(0);
    } catch (e) { /* silence */ }
  }
  function soundReady() { return !!audio && audio.state !== 'suspended'; }
  function loadSound(ref, done) {
    if (sounds[ref]) return done(null, sounds[ref]);
    media(ref, function (err, address) {
      if (err) return done(err);
      toBuffer(address, function (err2, buffer) {
        if (err2) return done(err2);
        audio.decodeAudioData(buffer, function (decoded) { sounds = {}; sounds[ref] = decoded; done(null, decoded); }, function () { done('This browser cannot play that sound.'); });
      });
    });
  }
  /** Under a question with a sound, the screen says what became of it. */
  function say(text) { var e = document.querySelector('.tune'); if (e) e.textContent = text; }
  function stopSound() { if (playing) { try { playing.stop(); } catch (e) { /* already over */ } playing = null; } }
  function play(ref, after) {
    if (!audio) return;
    loadSound(ref, function (err, decoded) {
      if (err) { if (after) after(err); return; }
      stopSound();
      playing = audio.createBufferSource();
      playing.buffer = decoded;
      playing.connect(audio.destination);
      playing.onended = function () { if (this === playing) { playing = null; say(''); } };
      playing.start(0);
      if (after) after(null);
    });
  }

  /** `code` is one to start from: a game master's phone keeps its code from one game to the next. */
  function joinScreen(problem, code) {
    drawn = '';
    var input = el('input'), msg = el('p', 'warn', problem || '');
    input.setAttribute('inputmode', 'numeric'); input.setAttribute('aria-label', 'Game code'); input.setAttribute('autocomplete', 'off'); input.maxLength = 16; input.value = code || '';
    function go() {
      unlock();
      var code = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!code) return input.focus();
      msg.textContent = 'Joining…';
      enter(code, function (err, s) {
        if (err) { msg.textContent = err; return; }
        begin(s);
      });
    }
    input.onkeydown = function (e) { if (e.keyCode === 13) go(); };
    show(head('TV screen', true), add(el('div', 'main'), el('p', 'big', 'Type the game’s code'), el('p', 'muted', 'The game master’s phone shows it after they open a game.'), input, add(el('div'), button('Show the game', 'go', go), button('Check this TV', '', checkScreen)), msg));
    input.focus();
  }
  function begin(s) {
    seat = s; save(); heardAt = now(); newest = 0; view = null;
    line = connect(s.channel);
    waitScreen();
  }
  /** Shown until the game answers. The code is on it, to compare, and so is a way to type another. */
  function waitScreen() {
    drawn = ''; viewAt = upAt = now();
    show(head('TV screen'), add(el('div', 'main'), el('p', 'big', 'Waiting for the game with the code'), el('p', 'huge', seat.code), el('p', 'why', ''), add(el('div'), button('Type another code', 'other', function () { var old = seat.code; unlock(); forget(); joinScreen('', old); }))), soundButton());
  }
  /** Says what is wrong once the game has been quiet for a while. */
  function explain() {
    if (!seat) return;
    var quiet = now() - viewAt;
    // It connects afresh now and then, which is no reason to say that it cannot.
    if (line.up()) upAt = now();
    if (view && quiet > LOST) { view = null; stopSound(); waitScreen(); quiet = SLOW + 1; }
    var why = document.querySelector('.why');
    if (view || !why) return;
    var text = quiet < SLOW ? '' : now() - upAt > SLOW ? 'This TV cannot reach the game. Check its internet connection.' : 'No game with this code is answering. The code on the game master’s phone has to be the same, and its screen has to be on.';
    if (why.textContent === text) return;
    // The remote's OK button is on the way out, now that there is a reason to take it.
    if (!why.textContent) document.querySelector('.other').focus();
    why.textContent = text;
  }
  /** Where a question's tile is on the board that is still on the screen, or null. */
  function cellOf(q) {
    var rows = document.querySelectorAll('.main td');
    for (var i = 0; i < view.board.length; i++) if (view.board[i].row === q.row && rows[i * 3 + q.level - 1]) return rows[i * 3 + q.level - 1].getBoundingClientRect();
    return null;
  }
  /** The tile that was chosen: it comes forward from its place on the board and turns over to show what it is. */
  function tile(q, line) {
    var t = add(el('div', 'tile'), el('div', 'front', q.level * 100), add(el('div', 'back'), el('p', 'name' + (q.row.length > 18 ? ' long' : ''), q.row), el('p', 'tag', line)));
    return t;
  }
  /** Starts the tile where it was on the board. Only once: a page drawn again finds it open. */
  function openTile() {
    var t = document.querySelector('.tile'), from = opened;
    opened = null;
    if (!t || !from) return;
    var to = t.getBoundingClientRect();
    if (!to.width) return;
    t.style.webkitTransform = t.style.transform = 'translate(' + (from.left + from.width / 2 - to.left - to.width / 2) + 'px,' + (from.top + from.height / 2 - to.top - to.height / 2) + 'px) scale(' + from.height / to.height + ')';
    t.className = 'tile shut';
    t.offsetWidth; // the browser has to see where it starts
    t.className = 'tile turns';
    t.style.webkitTransform = t.style.transform = '';
  }
  var still = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Counts a score up or down to where it is now. */
  function count(e, to) {
    var from = e.shown;
    if (from === to) return;
    e.shown = to;
    clearInterval(e.counting);
    if (from === undefined || still) { e.textContent = to; return; }
    var at = now();
    e.counting = setInterval(function () {
      var part = Math.min(1, (now() - at) / 700);
      e.textContent = part < 1 ? Math.round((from + (to - from) * (1 - Math.pow(1 - part, 3))) / 10) * 10 : to;
      if (part === 1) clearInterval(e.counting);
    }, 50);
    // Again, for a score that moves twice in a row.
    e.className = '';
    e.offsetWidth;
    e.className = 'moved';
  }
  /** Sparks for the winner. */
  function burst() {
    if (still) return null;
    var box = el('div', 'burst');
    for (var n = 0; n < 48; n++) add(box, add(el('span', 's' + n % 3), el('i')));
    setTimeout(function () {
      for (var i = 0; i < box.children.length; i++) {
        var a = i * 2.4, far = 14 + (i * i * 5) % 31 * 1.1, e = box.children[i];
        e.style.webkitTransform = e.style.transform = 'translate(' + Math.cos(a) * far * 1.1 + 'vw,' + (Math.sin(a) * far * 0.6 + 2) + 'vw) rotate(' + i * 67 + 'deg)';
        e.style.opacity = 0;
      }
    }, 250);
    return box;
  }
  function soundButton() { return soundReady() ? null : button('Press OK to turn sound on', 'go sound', function () { unlock(); this.parentNode.removeChild(this); drawn = ''; draw(); }); }

  function nameOf(id) { for (var i = 0; i < view.players.length; i++) if (view.players[i].id === id) return view.players[i].name; return ''; }
  /** The place of the player at i in ranked(). Players with the same score share one. */
  function placeOf(list, i) { while (i && list[i - 1].score === list[i].score) i--; return i + 1; }
  function ranked() { return view.players.slice().sort(function (a, b) { return b.score - a.score; }); }
  // The same words as BUZZER_WORDS in src/lib/game.ts. Each state is also a class on the player's card.
  var STATES = { ready: 'Ready', buzzed: 'Buzzed', first: 'Buzzed first', beaten: 'Too late', right: 'Right', half: 'Half right', wrong: 'Missed', sat: 'Sitting out', judge: 'Judge', away: 'Offline', idle: '' };
  // The same as GUESS_WORDS there, for a closest guess.
  var GUESS_STATES = { ready: 'Guessing', buzzed: 'Guess is in', right: 'Closest', wrong: '' };
  var COLORS = 12; // k0 to k11 in tv.css, in the order of PLAYER_COLORS in src/views/GamePanel.tsx
  function colorOf(id) { for (var i = 0; i < view.players.length; i++) if (view.players[i].id === id) return 'k' + i % COLORS; return ''; }

  /** Lays out what stays put during a game, so that a card or the color can move from one state to the next. */
  function setStage() {
    root.className = ''; root.innerHTML = '';
    stage = { flood: el('div', 'flood'), page: el('div', 'page'), top: el('div', 'head'), main: el('div', 'main'), list: el('ul', 'scores'), cards: Object.create(null), states: '', up: null };
    add(root, stage.flood, add(stage.page, stage.top, stage.main, stage.list));
  }
  function swap(name, next) { stage.page.replaceChild(next, stage[name]); stage[name] = next; }

  /** Everyone's name, score and a button that does what theirs does. Cards are kept, and only move when the scores change. */
  function drawCards() {
    var picker = view.phase === 'pick' && view.asked < view.total && !ending() ? view.picker : null;
    var states = JSON.stringify([view.players, view.buzzers, picker, view.phase === 'over']);
    if (states === stage.states) return;
    stage.states = states;
    var kept = Object.create(null); // player ids come from outside, so no inherited names
    stage.list.style.display = view.phase === 'over' ? 'none' : '';
    stage.list.className = 'scores' + (view.players.length > 6 ? ' many' : '');
    ranked().forEach(function (p, i) {
      var card = stage.cards[p.id], state = (view.buzzers || {})[p.id] || 'idle', cls = colorOf(p.id) + ' ' + state + (p.id === picker ? ' picker' : '');
      if (!card) {
        card = add(el('li'), el('span', 'lamp'), add(el('span', 'text'), el('span', 'name'), el('b'), el('span', 'state')));
        ['wave', 'rim', 'well', 'side', 'cap'].forEach(function (part) { add(card.firstChild, el('i', part)); });
      }
      kept[p.id] = card;
      if (card.className !== cls) card.className = cls;
      var text = card.lastChild.children;
      text[0].textContent = p.name; count(text[1], p.score); text[2].textContent = word(state) || (p.id === picker ? 'Choosing' : '');
      if (stage.list.children[i] !== card) stage.list.insertBefore(card, stage.list.children[i] || null);
    });
    while (stage.list.children.length > view.players.length) stage.list.removeChild(stage.list.lastChild);
    stage.cards = kept;
  }
  function word(state) { return view.question && view.question.unit && view.phase !== 'over' && GUESS_STATES[state] !== undefined ? GUESS_STATES[state] : STATES[state]; }
  /** Null when the top score is shared. */
  function winner() { var r = ranked(); return r[0] && !(r[1] && r[1].score === r[0].score) ? r[0].id : null; }
  /** Everyone who got this question, or half of it. */
  function gotIt() { return view.players.filter(function (p) { return view.marks[p.id] === 'right' || view.marks[p.id] === 'half'; }); }
  function half(p) { return view.marks[p.id] === 'half'; }
  /** Whether to show how the question ended. The board, or a closest guess's results, wait for it. */
  function ending() { return (view.phase === 'pick' || view.phase === 'judge') && hostNow() < view.boardAt; }
  /** Fills the screen with the color of whoever is up or got it, out from their button. */
  function drawFlood() {
    var won = ending() ? gotIt() : [];
    var up = view.phase === 'over' ? winner() : won[0] ? won[0].id : view.up, f = stage.flood;
    if (up === stage.up) return;
    stage.up = up;
    root.className = up ? 'lit' : '';
    if (!up) { f.className = f.className.replace(' on', ' off'); return; }
    var lamp = stage.cards[up] && view.phase !== 'over' ? stage.cards[up].firstChild.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight, width: 0, height: 0 };
    f.className = 'flood ' + colorOf(up);
    f.style.left = lamp.left + lamp.width / 2 + 'px';
    f.style.top = lamp.top + lamp.height / 2 + 'px';
    f.offsetWidth; // the browser has to see where it starts
    f.className += ' on';
    if (view.phase === 'ask') { stage.page.className = 'page'; stage.page.offsetWidth; stage.page.className = 'page jolt'; }
  }
  /** A name whose letters come up one after another. Scripts that join their letters stay whole. */
  function bigName(name) {
    var p = el('p', 'who' + (name.length > 9 ? ' long' : name.length > 5 ? ' mid' : ''));
    (/^[ -\u024f]+$/.test(name) ? name.split('') : [name]).forEach(function (ch, i) {
      var s = el('span', '', ch === ' ' ? '\u00a0' : ch);
      s.style.webkitAnimationDelay = s.style.animationDelay = 0.16 + i * 0.04 + 's';
      add(p, s);
    });
    return p;
  }
  /** How the question ended, for a few seconds: big for a right answer, quiet for a miss. */
  function outcome(main) {
    var won = gotIt(), guess = view.question.unit;
    if (!won.length) return add(main, el('p', 'tag', view.question.row + ' · ' + view.question.level * 100), el('p', 'big', 'Nobody got it'), answerBlock());
    var name = won.length > 1 ? el('p', 'who names', won.map(function (p) { return p.name; }).join(' and ')) : bigName(won[0].name);
    // Already on the screen since they buzzed, so it stays as it is.
    if (won[0].id === stage.up) name.className += ' still';
    add(main, name, el('p', 'verdict', half(won[0]) ? (won.length > 1 ? 'got half each' : 'got half') : !guess ? 'got it' : won.length > 1 ? 'tied' : 'was closest'), add(el('p', 'score'), tick(), el('span', 'plus', '+' + view.question.level * (half(won[0]) ? 50 : 100)), won.length > 1 ? el('small', '', ' each') : null), answerBlock());
  }
  /** A check mark that draws itself. */
  function tick() {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 48 48');
    path.setAttribute('d', 'M12 25.5l8 8L36 16');
    svg.appendChild(path);
    return add(el('span', 'tick'), el('i'), el('i'), svg);
  }
  function board() {
    var t = el('table');
    view.board.forEach(function (r) {
      var tr = add(el('tr'), el('th', r.row.length > 24 ? 'long' : '', r.row));
      r.left.forEach(function (n, i) { add(tr, el('td', n ? '' : 'none', (i + 1) * 100)); });
      add(t, tr);
    });
    return t;
  }
  /**
   * A row of emojis as pictures, because an old TV may have no emojis of its own. Null for any other question.
   * src/components/Question.tsx has the same test, and public/emoji/ a picture for each emoji in the library.
   */
  function emojiRow(text) {
    var parts = /^(.*:) ((?:(?:[\ud83c-\ud83e][\udc00-\udfff]|[\u2190-\u2bff])\ufe0f?)+)$/.exec(text);
    if (!parts) return null;
    var row = el('p', 'emojis');
    parts[2].match(/(?:[\ud83c-\ud83e][\udc00-\udfff]|[\u2190-\u2bff])\ufe0f?/g).forEach(function (emoji) {
      var high = emoji.charCodeAt(0), code = high < 0xd800 ? high : (high - 0xd800) * 0x400 + emoji.charCodeAt(1) - 0xdc00 + 0x10000;
      var img = el('img');
      img.alt = emoji;
      img.onerror = function () { if (img.parentNode) img.parentNode.replaceChild(el('span', '', emoji), img); };
      img.src = '/emoji/' + code.toString(16) + '.webp';
      add(row, img);
    });
    return { clue: parts[1], row: row };
  }
  function questionBlock(small) {
    var q = view.question, box = el('div', small ? 'small' : '');
    add(box, el('p', 'tag', q.row + ' · ' + q.level * 100));
    if (q.picture) {
      var img = el('img', 'picture');
      img.alt = q.pictureAlt;
      img.onload = fit;
      loadPicture(q.picture, function (address) { img.src = address; });
      add(box, img);
    }
    // Letters joined by no-break spaces are a word scramble. src/components/Question.tsx has the same test.
    var emoji = emojiRow(q.text), scramble = /^(.*:) ([A-Z](?:\u00a0[A-Z])+)$/.exec(q.text);
    add(box, el('p', 'question' + (small || q.picture ? ' short' : q.text.length > 90 ? ' long' : ''), emoji ? emoji.clue : scramble ? scramble[1] : q.text));
    if (emoji) add(box, emoji.row);
    if (scramble) {
      var tiles = add(box, el('p', 'tiles')).lastChild;
      scramble[2].split('\u00a0').forEach(function (letter) { add(tiles, el('span', '', letter)); });
    }
    return box;
  }
  /** 300000 as "300,000", and what is too long for the line in words, such as "2.92 billion". Years have no comma. */
  function commas(n) {
    if (n >= 1e12) return commas(Math.round(n / 1e10) / 100) + ' trillion';
    if (n >= 1e9) return Math.round(n / 1e7) / 100 + ' billion';
    return view.question.unit === 'year' && n < 10000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, ',');
  }
  function online() { return view.players.filter(function (p) { return view.buzzers[p.id] !== 'away'; }).length; }
  /** Everyone's guess, the closest first. */
  function guesses() {
    var list = el('ul', 'guesses' + (view.results.length > 6 ? ' many' : ''));
    view.results.forEach(function (r) {
      var won = view.marks[r.id] === 'right';
      add(list, add(el('li', colorOf(r.id) + (won ? ' won' : '')), el('i', 'cap'), el('span', 'name', nameOf(r.id)), el('b', '', commas(r.value)), el('span', 'off', r.off ? 'off by ' + commas(r.off) : 'exactly right'), el('span', 'plus', won ? '+' + view.question.level * 100 : '')));
    });
    return view.results.length ? list : el('p', 'big', 'Nobody sent a guess.');
  }
  function answerBlock() {
    var a = view.answer, box = add(el('div'), a.answer ? el('p', 'answer', a.answer) : null);
    if (a.also.length) add(box, el('p', 'muted', 'Also right: ' + a.also.slice(0, 4).join(', ')));
    if (a.note) add(box, el('p', 'muted', a.note));
    if (a.credit) { var c = el('p', 'muted', a.credit); c.style.fontSize = '1.4vw'; add(box, c); }
    return box;
  }

  /** Makes the middle of the page smaller when it is too tall, so that nothing on it is cut off. */
  function fit() {
    var m = document.querySelector('.main');
    if (!m) return;
    m.style.cssText = '';
    var room = m.clientHeight;
    m.style.webkitFlex = m.style.flex = 'none';
    var need = m.offsetHeight;
    if (need <= room) { m.style.cssText = ''; return; }
    m.style.webkitTransformOrigin = m.style.transformOrigin = '50% 0';
    m.style.webkitTransform = m.style.transform = 'scale(' + room / need + ')';
    m.style.marginBottom = room - need + 'px';
  }

  /** The sounds of what has just happened. The game master's phone can turn them off, and a question's own sound, or a song on that phone, has the room to itself. */
  function cues() {
    var v = view, before = was, misses = 0, buzzed = Object.create(null), id;
    for (id in v.marks) if (v.marks[id] === 'wrong') misses++;
    var out = v.phase === 'ask' && v.up && v.dueAt && hostNow() >= v.dueAt ? v.dueAt : 0;
    was = { asked: v.asked, phase: v.phase, misses: misses, found: v.found || null, boardAt: v.boardAt, out: out, buzzed: buzzed };
    // A TV that has just come in has missed nothing.
    if (!before) before = was;
    var quiet = v.quiet || ((playing || (v.question && v.question.tune)) && !v.up);
    v.players.forEach(function (p, i) {
      var pressed = (v.phase === 'lobby' || (v.phase === 'ask' && !v.question.unit)) && (v.buzzers[p.id] === 'buzzed' || v.buzzers[p.id] === 'first'), done = before === was || before.buzzed[p.id] === v.turn;
      if (pressed && !done && !quiet) sfx('buzz', i % COLORS);
      // One that waits for a question's tune to stop is made then.
      if (done ? pressed || before.buzzed[p.id] : pressed && !quiet) buzzed[p.id] = v.turn;
    });
    if (v.phase === 'ask' && v.asked !== before.asked) opened = cellOf(v.question);
    if (v.quiet) return;
    if (v.phase === 'over') { if (before.phase !== 'over') sfx('win'); }
    else if (v.phase === 'ask' && v.asked !== before.asked) sfx('pick');
    else if (v.boardAt !== before.boardAt && ending()) sfx(gotIt().length ? 'right' : 'wrong');
    else if (v.phase === 'ask' && v.found && !before.found) sfx('right');
    else if (v.phase === 'ask' && misses > before.misses) sfx('wrong');
    else if (out && out !== before.out) sfx('time');
  }

  /** Draws the page again when something on it has changed. */
  function draw() {
    if (!view) return;
    cues();
    var v = view, waiting = v.phase === 'ask' && hostNow() < v.showAt, missed = Object.keys(v.marks).filter(function (id) { return v.marks[id] === 'wrong'; }).pop();
    // One half of a tune is taken, and the buzzers open again for the other after a moment to read.
    var shut = v.phase === 'ask' && !v.up && hostNow() < v.openAt, rest = v.found === 'song' ? 'artist' : 'song';
    if (!stage) setStage();
    var state = JSON.stringify([v.phase, v.players, v.picker, v.board, v.asked, v.up, v.marks, waiting, ending(), v.answer && 1, live, v.found, v.found && shut, v.question && v.question.own && shut, v.judge, v.question && v.question.unit && [Object.keys(v.guessed).length, online()]]);
    if (state !== drawn) {
      drawn = state;
      var main = el('div', 'main ' + v.phase);
      if (v.phase === 'lobby') {
        add(main, el('p', 'big', 'On your phone, go to ' + location.host), el('p', 'big', 'and tap Join a game'), el('p', 'huge', seat.code), el('p', 'muted', v.players.length ? 'In so far. Try your buzzer:' : 'Nobody is in yet.'));
      } else if (ending()) {
        outcome(main);
      } else if (v.phase === 'pick') {
        if (v.answer) add(main, answerBlock());
        var got = gotIt().filter(function (p) { return p.id === v.picker; })[0];
        if (v.asked === v.total) add(main, el('p', 'big', 'That was the last question.'));
        else add(main, el('p', 'big', (got ? got.name + (half(got) ? ' got half, and' : !v.question.unit ? ' got it, and' : gotIt().length > 1 ? ' tied, and' : ' was closest, and') : nameOf(v.picker)) + (got ? ' chooses next' : ' chooses')), board());
      } else if (v.phase === 'ask' && waiting) {
        add(main, tile(v.question, v.question.own ? 'Get ready to listen' : v.question.picture ? 'Get ready: a picture' : v.question.both ? 'Listen for the song and the artist' : v.question.sound || v.question.tune ? 'Get ready to listen' : v.question.unit ? 'Get ready to guess a number' : 'Get ready'));
        // Fetched while everyone waits, so it is there when the question opens.
        if (v.question.sound && audio) loadSound(v.question.sound, function () {});
        if (v.question.picture) loadPicture(v.question.picture, function (address) { new Image().src = address; });
        early = emojiRow(v.question.text);
      } else if (v.phase === 'ask') {
        add(main, questionBlock(!!v.up));
        if (v.question.unit) add(main, el('p', 'rule', 'Type a number on your phone. The closest guess wins ' + v.question.level * 100 + '.'), el('p', 'muted', Object.keys(v.guessed).length + ' of ' + online() + ' guesses are in'));
        else if (v.up) add(main, bigName(nameOf(v.up)), v.question.both ? el('p', 'rule', v.found ? 'Say the ' + rest : 'Say the song and the artist') : null, v.dueAt ? add(el('div', 'time'), el('i')) : null, v.dueAt ? el('p', 'clock', '') : null);
        else if (v.found) {
          var first = v.players.filter(function (p) { return v.marks[p.id] === 'half' && (v.late || []).indexOf(p.id) < 0; })[0];
          add(main, el('p', 'big', (first ? first.name + ' got' : 'Someone got') + ' the ' + v.found + '!'), el('p', 'rule', 'Who knows the ' + rest + '?'), el('p', 'muted', shut ? 'Get ready to buzz' : 'Buzz now. It’s worth half.'));
        } else if (v.question.own) add(main, missed ? el('p', 'rule', nameOf(missed) + ' missed') : null, el('p', shut ? 'rule' : 'muted', shut ? (v.judge ? nameOf(v.judge) : 'The game master') + ' is making one up' : missed ? 'Everyone else can buzz' : 'Buzz when you know it'));
        else add(main, v.question.sound ? el('p', 'tune', soundReady() ? '' : 'The sound is off on this TV') : null, missed ? el('p', 'rule', nameOf(missed) + ' missed') : null, v.question.both ? el('p', 'rule', 'Buzz, then say both out loud') : null, el('p', 'muted', v.question.both ? 'Know just one? It’s half the points.' : missed ? 'Everyone else can buzz' : 'Buzz when you know it'));
        if (v.judge && !(v.question.own && shut)) add(main, el('p', 'muted', nameOf(v.judge) + ' is the judge'));
      } else if (v.phase === 'judge' && v.question.unit) {
        add(main, questionBlock(true), answerBlock(), guesses());
      } else if (v.phase === 'judge') {
        add(main, questionBlock(true), answerBlock(), el('p', 'big', v.question.both && !v.found ? 'What did ' + nameOf(v.up) + ' get?' : 'Was ' + nameOf(v.up) + ' right?'));
      } else {
        var ol = el('ol', 'final'), order = ranked(), won = winner();
        order.forEach(function (p, i) { if (p.id !== won) add(ol, el('li', '', placeOf(order, i) + '. ' + p.name + ' ' + p.score)); });
        add(main, el('p', 'big', 'Final scores'), order[0] ? bigName(won ? order[0].name : 'It’s a tie') : null, won ? el('p', 'big') : null, ol);
        if (won) {
          var points = el('b');
          if (!stage.finished) { points.shown = 0; add(main, burst()); }
          add(main.children[2], points);
          count(points, order[0].score);
        }
      }
      if (stage.waited && !waiting && v.phase === 'ask') main.className += ' fresh';
      stage.waited = waiting; stage.finished = v.phase === 'over';
      swap('top', head(live ? v.phase === 'lobby' ? v.title : v.title + ' · question ' + v.asked + ' of ' + v.total + ' · code ' + seat.code : 'Waiting for the game master’s phone…'));
      swap('main', main);
      var sound = document.querySelector('.sound');
      if (sound) sound.parentNode.removeChild(sound);
      add(stage.page, soundButton());
      drawCards(); // the middle gets the room that the cards leave
      drawFlood();
      fit();
      openTile();
    }
    drawCards();
    var clock = document.querySelector('.clock');
    if (clock && v.dueAt) {
      var left = Math.max(0, v.dueAt - hostNow()), bar = document.querySelector('.time i');
      // Running out of time decides nothing, so the name and the color stay until the game master does.
      clock.textContent = left ? String(Math.ceil(left / 1000)) : 'Time’s up';
      clock.className = left ? 'clock' : 'clock ended';
      bar.style.webkitTransform = bar.style.transform = 'scaleX(' + Math.min(1, left / v.answerMs) + ')';
    }

    // Plays when the question opens and each time the host asks again, and stops when someone buzzes.
    if (v.phase === 'ask' && !v.up && v.question.sound && !waiting) {
      var key = v.showAt + ':' + v.plays;
      if (played !== key && soundReady()) { played = key; play(v.question.sound, function (err) { say(err ? 'The sound did not play. The game master can press Play it again.' : 'Now playing'); }); }
    } else stopSound();
  }

  /** Says plainly what this TV can and cannot do. */
  function checkScreen() {
    unlock();
    drawn = '';
    var list = el('ul', 'checks'), done = {};
    function row(id, text) { done[id] = add(list, el('li', 'muted', '… ' + text)).lastChild; }
    function result(id, good, text) { done[id].className = good ? 'ok' : 'warn'; done[id].textContent = (good ? '✓ ' : '✗ ') + text; }
    row('page', ''); row('server', 'Reaching the game server'); row('live', 'Live connection to the phones'); row('picture', 'Showing a picture'); row('sound', 'Playing a sound');
    var img = el('img', 'picture');
    img.alt = 'The Retrivia logo';
    img.style.maxHeight = '16vh';
    show(head('TV check', true), add(el('div', 'main'), list, img, add(el('div'), button('Play the sound again', '', function () { unlock(); play('/tv-test.wav'); }), button('Hear the game’s sounds', '', hearAll), button('Done', 'go', function () { stopSound(); joinScreen(); }))));
    root.querySelector('button.go').focus();
    result('page', true, 'The page works on this browser');
    img.onload = function () { result('picture', true, 'A picture shows below'); };
    img.onerror = function () { result('picture', false, 'Pictures do not load'); };
    img.src = '/icon-512.png';
    if (LOCAL) { result('server', false, 'This copy has no game server'); result('live', false, 'This copy only works inside one browser'); }
    else {
      call('game_channel', { p_seat: '00000000-0000-4000-8000-000000000000' }, function (err) { result('server', !err, err || 'The game server answers'); });
      var ws = null, over = false;
      var fail = function () { if (!over) { over = true; result('live', false, 'No live connection'); if (ws) ws.close(); } };
      try {
        ws = new WebSocket(URL_.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(KEY) + '&vsn=1.0.0');
        ws.onopen = function () { over = true; result('live', true, 'The live connection works'); ws.close(); };
        ws.onerror = fail;
        setTimeout(fail, 8000);
      } catch (e) { fail(); }
    }
    if (!audio) result('sound', false, 'This browser cannot play the game’s sounds');
    else play('/tv-test.wav', function (err) { result('sound', !err, err || 'You should hear a tune now'); });
  }

  /** Plays each of the game's sounds, with its name. */
  function hearAll() {
    unlock(); stopSound();
    var list = [['Choosing', 'pick'], ['Three players buzz', 'buzz', 0], ['', 'buzz', 4], ['', 'buzz', 7], ['Right', 'right'], ['Missed', 'wrong'], ['Time’s up', 'time'], ['The winner', 'win']];
    list.forEach(function (x, i) { setTimeout(function () { var r = document.querySelector('.head .muted'); if (!r || !document.querySelector('.checks')) return; if (x[0]) r.textContent = x[0]; sfx(x[1], x[2]); }, i * 1200); });
  }

  // A TV that has slept or lost its network asks again at once.
  function wake() { if (seat && !document.hidden) { heardAt = now(); check(); } }
  window.addEventListener('online', wake);
  document.addEventListener('visibilitychange', wake);
  // Any press on the remote will do for the sound, wherever it lands.
  document.addEventListener('keydown', unlock);
  document.addEventListener('click', unlock);
  setInterval(function () { draw(); }, 100);
  setInterval(ping, 10000);
  setInterval(function () {
    var ask = document.querySelector('.sound');
    if (ask && soundReady()) ask.parentNode.removeChild(ask);
    if (seat && now() - heardAt > STALE) { live = false; heardAt = now(); check(); }
    explain();
  }, 1000);

  var last = null;
  try { last = JSON.parse(localStorage.getItem(SAVED)); } catch (e) { /* start afresh */ }
  if (last && last.seat) begin(last); else joinScreen();
})();
