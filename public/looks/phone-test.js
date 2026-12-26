// The phone screens of a game, in the elements that src/views draws, to look at their styles without a build.
const C = ['#ff7a5c', '#4fc3ff', '#c3ea5c', '#c99bff', '#ffc93d', '#3fe0ac'], N = ['Maya', 'Priya', 'Jon', 'Sam', 'Elena', 'Theo'], S = [900, 700, 600, 400, 300, 200];
const W = { ready: 'Ready', buzzed: 'Buzzed', first: 'Buzzed first', beaten: 'Too late', right: 'Right', wrong: 'Missed', away: 'Offline', idle: '' };
const top_ = '<header class="top"><h1 class="brand">Retrivia</h1><a href="#play">Back to the app</a></header>';
const scores = (st, host) => `<section class="panel"><ol class="board">${N.map((n, i) => `<li><span class="rank">${i + 1}</span><i class="dot" data-c="${C[i]}"></i><span class="name">${n}${i ? '' : ' (you)'}</span><span class="state ${st[i]}">${W[st[i]]}</span>${host && i ? '<button class="link danger">Remove</button>' : ''}<span class="n">${S[i]}</span></li>`).join('')}</ol>${host ? '<label class="check"><input type="checkbox">Lock the game, so nobody else can join</label><div class="row"><button class="btn quiet">End the game</button></div>' : ''}</section>`;
const chips = '<div class="chiprow"><span class="chip">Food</span><span class="chip plain">200</span><span class="count">5 / 22</span></div>';
const q = '<p class="question">What is the main ingredient of guacamole?</p>';
const buzzer = (look, word, line, more = '') => `<div class="buzzer"><p class="line">${line}<small>${more}</small></p><button class="push ${look}"><i class="halo"></i><i class="rim"></i><i class="led"></i><i class="well"></i><i class="side"></i><i class="cap"></i><i class="flash"></i><span class="say${typeof word === 'number' ? ' seconds' : ''}">${word}</span></button></div>`;
const panel = (inner, mine) => `<section class="qcard game${mine ? ' mine' : ''}" data-c="${C[0]}"><i class="spill"></i>${inner}</section>`;
const page = (inner) => `<div class="wrap playing">${top_}<main class="stack">${inner}</main></div>`;
const leave = '<button class="link">Leave this game</button>';
const guest = (inner, st, mine) => page(panel(inner, mine) + scores(st) + leave);
const bar = (inner) => `<section class="panel gmbar">${inner}</section>`;
const all = (s, o = {}) => N.map((_, i) => o[i] ?? s);
const answer = '<div class="answer"><p class="a">Avocado</p><p class="hook">Also right: Avocados, Avocado pear</p><p class="hook">The word comes from the Nahuatl for avocado sauce.</p></div>';
const board = `<div class="stack tight"><p class="verdict">Your turn to choose</p>${['Animals', 'Food', 'Space', 'Look and listen', 'General knowledge', 'Think outside the box'].map((r, i) => `<div class="pickrow"><span>${r}</span>${[1, 2, 3].map((n) => `<button class="btn"${(i + n) % 5 ? '' : ' disabled'}>${n * 100}</button>`).join('')}</div>`).join('')}</div>`;
const mix = (t, n, left) => `<div class="mixrow"><span><b>${t}</b><small>${left} to draw from</small></span><button class="btn quiet">−</button><output>${n}</output><button class="btn quiet">+</button></div>`;
const picks = (t, list, on) => `<fieldset class="picks"><legend>${t}</legend>${list.map((x) => `<button class="pick" aria-pressed="${on.includes(x)}">${x}</button>`).join('')}</fieldset>`;
const first = all('ready', { 0: 'first', 1: 'beaten', 3: 'beaten' });
const SCREENS = {
  join: () => page('<form class="panel"><h2>Join a game</h2><label>Code<input type="text" value="PARTY"></label><label>Your name<input type="text" value=""></label><div class="row"><button class="btn primary" type="button">Join</button></div><p>On a TV or laptop that everyone can see, open <a href="#">the TV screen</a> instead.</p></form>'),
  lobby: () => guest('<p class="question">You are in, Maya. The game starts soon.</p>', all('ready')),
  hostlobby: () => page(`<section class="panel"><h2>Join at retrivia.app</h2><p class="gamecode">PARTY26</p><p>For a TV or laptop, open <b>retrivia.app/tv</b> there and type the code.</p><div class="row"><button class="btn primary">Start with 6 players</button><button class="btn quiet">Share the link</button></div></section>${scores(all('ready'), 1)}`),
  setup: () => page(`<form class="panel"><h2>Start a game</h2><p>Everyone joins on their own phone. Show the board on a TV or laptop if you have one.</p><div class="pair"><label>Code to join <input type="text" value="4821"></label><label>Your name <input type="text" placeholder="Empty if not playing"></label></div><fieldset class="mix"><legend>Questions from</legend>${mix('Mixed bag', 10, '3,000')}${mix('Sample pack', 5, 20)}<select><option>Add a pack…</option></select></fieldset>${picks('Difficulty', ['Easy', 'Medium', 'Hard'], ['Easy', 'Medium'])}${picks('Time to answer after buzzing', ['5 seconds', '10 seconds', '15 seconds', 'No limit'], ['5 seconds'])}<label class="check"><input type="checkbox" checked>A wrong answer loses the points</label><details><summary>More choices</summary></details><div class="row"><button class="btn primary" type="button">Open the game</button><p class="msg plain">15 questions</p></div></form>`),
  wait: () => guest(chips + q + buzzer('wait', 'Wait', 'It lights up when you can buzz'), all('ready')),
  open: () => guest(chips + q + buzzer('open', 'Buzz', 'Press when you know it'), all('ready')),
  buzzed: () => guest(chips + q + buzzer('in', 'Buzzed', 'Checking who was first'), all('ready', { 0: 'buzzed', 1: 'buzzed' })),
  first: () => guest(chips + q + buzzer('in', 4, 'You’re first. Say your answer!'), first, 1),
  timesup: () => guest(chips + q + buzzer('in', 'Time’s up', 'Did you get it?', 'The game master decides.'), first, 1),
  other: () => guest(chips + q + buzzer('out', 'Too late', 'Priya buzzed first', 'You buzzed too, just after.'), all('ready', { 0: 'beaten', 1: 'first' })),
  missed: () => guest(chips + q + buzzer('out', 'Missed', 'You missed this one', 'The others can still buzz.'), all('ready', { 0: 'wrong' })),
  pick: () => guest(chips + q + answer + board, all('idle', { 0: 'right' })),
  host: () => page(panel(chips + q + buzzer('in', 'Time’s up', 'Did you get it?', 'The game master decides.'), 1) + bar('<div class="row"><button class="btn primary">Show the answer</button><button class="btn">Right</button><button class="btn">Wrong, others can buzz</button></div>') + scores(first, 1)),
  judge: () => page(panel(chips + q + answer) + bar('<h2>Was Priya right?</h2><div class="row"><button class="btn primary">Right</button><button class="btn">Wrong</button></div>') + scores(first, 1)),
  over: () => guest('<p class="question">You win!</p>', all('idle')),
};
const root = document.getElementById('root'), keys = document.createElement('p');
keys.id = 'keys';
const show = (k) => { root.innerHTML = SCREENS[k](); root.querySelectorAll('[data-c]').forEach((e) => e.style.setProperty('--c', e.dataset.c)); };
for (const k of Object.keys(SCREENS)) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => show(k); keys.append(b); }
document.body.append(keys);
show('join');
