// The TV screen of a hosted game. It joins with the game's code, shows what every player may see, and
// plays the sounds. Written in 2015 JavaScript with no libraries and served as is, so that the
// browser built into an older TV can run it. src/lib/gameRoom.ts describes the messages.
(function () {
  'use strict';
  var root = document.getElementById('tv');
  var URL_ = meta('supabase-url');
  var KEY = meta('supabase-key');
  // Without a Supabase project the page is a copy for one browser: the game is in another tab.
  var LOCAL = URL_.indexOf('http') !== 0;
  var SAVED = 'retrivia.tv';
  var STALE = 11000;

  var seat = null; // { code, channel, seat, player }
  var view = null, newest = 0, heardAt = 0, live = false, offset = 0, samples = [], atLeast = -Infinity;
  var line = null; // the connection
  var drawn = '', notice = '', checking = false;
  var audio = null, playing = null, sounds = {}, pictures = {}, played = '';

  function meta(name) { var m = document.querySelector('meta[name="' + name + '"]'); return m ? m.getAttribute('content') || '' : ''; }
  function now() { return new Date().getTime(); }
  function hostNow() { return now() + offset; }
  function save() { try { localStorage.setItem(SAVED, JSON.stringify(seat)); } catch (e) { /* only a reload is affected */ } }
  function forget() { seat = null; view = null; newest = 0; live = false; if (line) line.close(); line = null; try { localStorage.removeItem(SAVED); } catch (e) { /* same */ } }

  // Building the page. Text is always set as text, never as HTML.
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.appendChild(document.createTextNode(String(text)));
    return e;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function button(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function show() { root.innerHTML = ''; for (var i = 0; i < arguments.length; i++) if (arguments[i]) root.appendChild(arguments[i]); }
  function brand() { var h = el('h1', '', 'Re'); return add(h, el('span', '', 'trivia')); }
  function head(right) { return add(el('div', 'head'), brand(), el('p', 'muted', right)); }

  // The server.
  function request(method, path, body, type, done) {
    var x = new XMLHttpRequest();
    x.open(method, path, true);
    if (type) x.responseType = type;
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
  var PROBLEMS = { code: 'No game has that code.', full: 'That game is full.', locked: 'The game master has locked this game.', wait: 'Too many wrong codes. Wait ten minutes.' };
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
      return { send: function (m) { ws.postMessage(m); }, close: function () { ws.close(); } };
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
      newest = m.n; heardAt = now(); live = true; view = m.view;
      // A view cannot arrive before it was sent, which will do for a clock until a reading comes back.
      atLeast = Math.max(atLeast, m.n - now());
      if (!samples.length) { offset = atLeast; ping(); }
      draw();
    } else if (m.t === 'moved') check();
  }
  /** Asks where the game is now, and connects there. */
  function check() {
    if (checking || !seat) return;
    if (LOCAL) { line.close(); line = connect(seat.channel); return; }
    checking = true;
    call('game_channel', { p_seat: seat.seat }, function (err, channel) {
      checking = false;
      if (err || !seat) return;
      if (channel === null) { forget(); stopSound(); joinScreen('That game is over, or this TV was removed from it.'); return; }
      seat.channel = channel; save();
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
      playing.onended = function () { if (this === playing) say(''); };
      playing.start(0);
      if (after) after(null);
    });
  }

  function joinScreen(problem) {
    drawn = '';
    var input = el('input'), msg = el('p', 'warn', problem || '');
    input.setAttribute('inputmode', 'numeric'); input.setAttribute('aria-label', 'Game code'); input.setAttribute('autocomplete', 'off'); input.maxLength = 16;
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
    show(head('TV screen'), add(el('div', 'main'), el('p', 'big', 'Type the game’s code'), input, add(el('div'), button('Show the game', 'go', go), button('Check this TV', '', checkScreen)), msg));
    input.focus();
  }
  function begin(s) {
    seat = s; save(); heardAt = now(); newest = 0; view = null;
    line = connect(s.channel);
    drawn = '';
    show(head('Code ' + s.code), add(el('div', 'main'), el('p', 'big', 'Waiting for the game master’s phone…')), soundButton());
  }
  function soundButton() { return soundReady() ? null : button('Press OK to turn sound on', 'go sound', function () { unlock(); this.parentNode.removeChild(this); drawn = ''; draw(); }); }

  function nameOf(id) { for (var i = 0; i < view.players.length; i++) if (view.players[i].id === id) return view.players[i].name; return ''; }
  function ranked() { return view.players.slice().sort(function (a, b) { return b.score - a.score; }); }
  // The same words as BUZZER_WORDS in src/lib/game.ts. Each state is also a class on the player's card.
  var STATES = { ready: 'Ready', buzzed: 'Buzzed', first: 'Buzzed first', beaten: 'Too late', right: 'Right', wrong: 'Missed', away: 'Not connected', idle: '' };
  /** Everyone's name, score and buzzer. The order only changes with the scores, so a card stays put while they buzz. */
  function scores(picker) {
    var ul = el('ul', 'scores' + (view.players.length > 6 ? ' many' : ''));
    ranked().forEach(function (p) {
      var state = (view.buzzers || {})[p.id] || 'idle';
      add(ul, add(el('li', state + (p.id === picker ? ' picker' : '')), el('span', 'name', p.name), el('b', '', p.score), el('span', 'state', STATES[state] || (p.id === picker ? 'Choosing' : ''))));
    });
    return ul;
  }
  function board() {
    var t = el('table');
    view.board.forEach(function (r) {
      var tr = add(el('tr'), el('th', '', r.row));
      r.left.forEach(function (n, i) { add(tr, el('td', n ? '' : 'none', (i + 1) * 100)); });
      add(t, tr);
    });
    return t;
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
    return add(box, el('p', 'question' + (small || q.picture ? ' short' : q.text.length > 90 ? ' long' : ''), q.text));
  }
  function answerBlock() {
    var a = view.answer, box = add(el('div'), el('p', 'answer', a.answer));
    if (a.also.length) add(box, el('p', 'muted', 'Also right: ' + a.also.slice(0, 4).join(', ')));
    if (a.note) add(box, el('p', 'muted', a.note));
    if (a.credit) { var c = el('p', 'muted', a.credit); c.style.fontSize = '1.3vw'; add(box, c); }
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

  /** Draws the page again when something on it has changed. */
  function draw() {
    if (!view) return;
    var v = view, waiting = v.phase === 'ask' && hostNow() < v.showAt;
    var timeUp = v.phase === 'ask' && !!v.up && !!v.dueAt && hostNow() >= v.dueAt; // decides nothing
    var state = JSON.stringify([v.phase, v.players, v.picker, v.board, v.asked, v.up, v.marks, v.buzzers, waiting, timeUp, v.answer && 1, live]);
    if (state !== drawn) {
      drawn = state;
      var main = el('div', 'main'), foot = scores(v.phase === 'pick' ? v.picker : null);
      if (v.phase === 'lobby') {
        add(main, el('p', 'big', 'Join on your phone at ' + location.host), el('p', 'huge', seat.code), el('p', 'muted', v.players.length ? 'In so far:' : 'Nobody is in yet.'));
      } else if (v.phase === 'pick') {
        if (v.answer) add(main, answerBlock());
        var got = v.players.filter(function (p) { return v.marks[p.id] === 'right'; })[0];
        if (v.asked === v.total) add(main, el('p', 'big', 'That was the last question.'));
        else add(main, el('p', 'big', (got ? got.name + ' got it, and' : nameOf(v.picker)) + (got ? ' chooses next' : ' chooses')), board());
      } else if (v.phase === 'ask' && waiting) {
        add(main, el('p', 'tag', v.question.row + ' · ' + v.question.level * 100), el('p', 'big', v.question.picture ? 'Get ready: a picture' : v.question.sound ? 'Get ready to listen' : 'Get ready'));
        // Fetched while everyone waits, so it is there when the question opens.
        if (v.question.sound && audio) loadSound(v.question.sound, function () {});
        if (v.question.picture) loadPicture(v.question.picture, function (address) { new Image().src = address; });
      } else if (v.phase === 'ask') {
        add(main, questionBlock(!!v.up));
        if (v.up) add(main, add(el('p', 'up', nameOf(v.up)), v.dueAt && !timeUp ? el('span', 'clock', '') : null), timeUp ? el('p', 'timeup', 'Time’s up') : null);
        else add(main, v.question.sound ? el('p', 'tune', soundReady() ? '' : 'The sound is off on this TV') : null, el('p', 'muted', v.players.every(function (p) { return v.marks[p.id]; }) ? 'Nobody is left to buzz' : Object.keys(v.marks).length ? 'Buzzers are open again' : 'Buzz when you know it'));
      } else if (v.phase === 'judge') {
        add(main, questionBlock(true), answerBlock(), el('p', 'big', 'Was ' + nameOf(v.up) + ' right?'));
      } else {
        var ol = el('ol', 'final');
        ranked().forEach(function (p, i) { add(ol, el('li', '', (i ? i + 1 + '. ' : '') + p.name + ' ' + p.score)); });
        add(main, el('p', 'big', 'Final scores'), ol);
        foot = null;
      }
      show(head(live ? v.phase === 'lobby' ? v.title : v.title + ' · question ' + v.asked + ' of ' + v.total + ' · code ' + seat.code : 'Waiting for the game master’s phone…'), main, foot, soundButton());
      fit();
    }
    var clock = document.querySelector('.clock');
    if (clock && v.dueAt) clock.textContent = String(Math.max(0, Math.ceil((v.dueAt - hostNow()) / 1000)));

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
    var list = el('ul'), done = {};
    function row(id, text) { done[id] = add(list, el('li', 'muted', '… ' + text)).lastChild; }
    function result(id, good, text) { done[id].className = good ? 'ok' : 'warn'; done[id].textContent = (good ? '✓ ' : '✗ ') + text; }
    row('page', ''); row('server', 'Reaching the game server'); row('live', 'Live connection to the phones'); row('picture', 'Showing a picture'); row('sound', 'Playing a sound');
    var img = el('img', 'picture');
    img.alt = 'A yellow and navy Retrivia logo';
    img.style.maxHeight = '16vh';
    show(head('TV check'), add(el('div', 'main'), list, img, add(el('div'), button('Play the sound again', '', function () { unlock(); play('/tv-test.wav'); }), button('Done', 'go', function () { stopSound(); joinScreen(); }))));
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

  setInterval(function () { draw(); }, 100);
  setInterval(ping, 10000);
  setInterval(function () {
    if (seat && now() - heardAt > STALE) { live = false; heardAt = now(); check(); }
  }, 1000);

  var last = null;
  try { last = JSON.parse(localStorage.getItem(SAVED)); } catch (e) { /* start afresh */ }
  if (last && last.seat) begin(last); else joinScreen();
})();
