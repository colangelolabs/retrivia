// Plays made-up moments of a game to the TV page, to look at each of its screens.
{
  const N = ['Maya', 'Priya', 'Jon', 'Sam', 'Elena', 'Theo', 'Bartholomew Lee', 'Zoë', 'Wen', 'Grandma Jo', 'Alexander', 'Kit'], S = [900, 700, 600, 400, 300, 200, 200, 100, 100, 0, 0, 0];
  const line = new BroadcastChannel('game:7');
  let count = 6, step = '';
  const show = (name) => {
    step = name;
    const now = Date.now(), ids = N.slice(0, count), all = (s) => Object.fromEntries(ids.map((n) => [n, s]));
    const v = { title: 'Fast Hands', phase: 'pick', players: ids.map((n, i) => ({ id: n, name: n, score: S[i] })), picker: 'Maya', answerMs: 5000, losePoints: false, asked: name.startsWith('pic') ? 6 : 5, total: 22, turn: 5, showAt: now - 9e3, openAt: now - 9e3, up: null, dueAt: null, marks: {}, beaten: [], plays: 0, heard: [], buzzers: all('idle'), answer: null,
      board: [['Animals', 1, 1, 1], ['Food', 1, 1, 0], ['Space', 0, 1, 1], ['Look and listen', 1, 1, 1], ['General knowledge', 1, 0, 1], ['Think outside the box', 1, 1, 1]].map(([row, ...left]) => ({ row, left })),
      question: { row: 'Food', level: 2, text: 'What is the main ingredient of guacamole?', picture: null, pictureAlt: '', sound: null } };
    const answer = { answer: 'Avocado', also: ['Avocados', 'Avocado pear'], note: 'The word comes from the Nahuatl for avocado sauce.', credit: '' };
    const some = { ...all('ready'), Maya: 'first', Priya: 'wrong', Jon: 'beaten', Theo: 'away' };
    const flag = { row: 'Look and listen', level: 3, text: 'Which country has this flag, the only one that is not a rectangle?', picture: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2NDAiIGhlaWdodD0iNDAwIj48cmVjdCB3aWR0aD0iNjQwIiBoZWlnaHQ9IjQwMCIgZmlsbD0iI2U4ZTZkZiIvPjxjaXJjbGUgY3g9IjIwMCIgY3k9IjIwMCIgcj0iMTIwIiBmaWxsPSIjM2E1YThjIi8+PHBhdGggZD0iTTM2MCAzMjBMNDgwIDgwbDEyMCAyNDB6IiBmaWxsPSIjYzQ1NTNiIi8+PC9zdmc+', pictureAlt: '', sound: null };
    const long = { ...v.question, text: 'Which nineteenth-century engineer, known for railways, bridges and very large steamships, also designed a prefabricated hospital for the Crimean War?' };
    Object.assign(v, {
      lobby: { phase: 'lobby', asked: 0, buzzers: all('ready') }, pick: {}, afterRight: { answer, marks: { Maya: 'right' }, buzzers: { ...all('idle'), Maya: 'right' } },
      ready: { phase: 'ask', showAt: now + 60000, buzzers: all('ready') }, ask: { phase: 'ask', buzzers: all('ready') }, buzzing: { phase: 'ask', buzzers: { ...all('ready'), Maya: 'buzzed', Jon: 'buzzed' } },
      first: { phase: 'ask', up: 'Maya', dueAt: now + 5000, marks: { Priya: 'wrong' }, buzzers: some }, ended: { phase: 'ask', up: 'Maya', dueAt: now, marks: { Priya: 'wrong' }, buzzers: some },
      longName: { phase: 'ask', up: N[6], dueAt: now + 5000, question: long, buzzers: { ...all('beaten'), [N[6]]: 'first' } }, longText: { phase: 'ask', question: long, buzzers: all('ready') },
      picture: { phase: 'ask', question: flag, buzzers: all('ready') }, picFirst: { phase: 'ask', question: flag, up: 'Priya', dueAt: now + 5000, buzzers: { ...all('ready'), Priya: 'first' } },
      judge: { phase: 'judge', up: 'Maya', answer, buzzers: some }, reopened: { phase: 'ask', marks: { Maya: 'wrong' }, buzzers: { ...all('ready'), Maya: 'wrong', Theo: 'away' } }, over: { phase: 'over' }, tie: { phase: 'over', players: v.players.map((p) => ({ ...p, score: Math.min(p.score, 700) })) },
    }[name]);
    line.postMessage({ t: 'view', n: now, view: JSON.parse(JSON.stringify(v)) });
  };
  line.onmessage = (e) => { if (e.data.t === 'ping') line.postMessage({ t: 'pong', id: e.data.id, c: e.data.c, h: Date.now() }); };
  const keys = document.getElementById('keys');
  for (const k of ['lobby', 'pick', 'afterRight', 'ready', 'ask', 'buzzing', 'first', 'ended', 'longName', 'longText', 'picture', 'picFirst', 'judge', 'reopened', 'over', 'tie', 'twelve']) {
    const b = document.createElement('button'); b.textContent = k; keys.append(b);
    b.onclick = () => { if (k === 'twelve') { count = count === 6 ? 12 : 6; show(step || 'pick'); } else { if (k === 'longName') count = 12; show(k); } };
  }
  setInterval(() => { if (step === 'pick') show('pick'); }, 5000);
}
