(async function () {
  var out = document.getElementById('out'), code = new URLSearchParams(location.search).get('code');
  var say = function (t) { out.textContent += t + '\n'; };
  var page = new DOMParser().parseFromString(await (await fetch('/tv')).text(), 'text/html');
  var url = page.querySelector('meta[name=supabase-url]').content, key = page.querySelector('meta[name=supabase-key]').content;
  var get = async function (t) { var r = await fetch(url + '/rest/v1/' + t + '?select=*&limit=1', { headers: { apikey: key } }); return r.status + ' ' + (await r.text()).slice(0, 90); };
  var rpc = async function (f, a) { var r = await fetch(url + '/rest/v1/rpc/' + f, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(a || {}) }); var b = await r.text(); try { b = JSON.parse(b); } catch (e) { /* text */ } return { s: r.status, b: b }; };
  var brief = function (r) { return r.s + ' ' + JSON.stringify(r.b).slice(0, 100); };
  document.getElementById('limit').onclick = async function () {
    for (var i = 1; i <= 25; i++) { var r = await rpc('join_game', { p_code: 'WRONG' + i }); if (r.b.problem !== 'code') { say('wrong try ' + i + ': ' + brief(r)); break; } }
    say('right code after that: ' + brief(await rpc('join_game', { p_code: code })));
    say('LIMIT DONE');
  };
  for (var t of ['games', 'game_seats', 'game_code_tries', 'game_packs', 'game_media', 'cards', 'decks', 'profiles', 'play_rounds']) say('table ' + t + ': ' + await get(t));
  for (var f of [['start_game', { p_code: 'ABCD' }], ['remove_from_game', { p_player: crypto.randomUUID() }], ['lock_game', { p_locked: true }], ['end_game'], ['game_code_allowed', { p_source: 'x' }], ['game_caller'], ['weekly_leaderboard'], ['bank_counts']]) say('call ' + f[0] + ': ' + brief(await rpc(f[0], f[1])));
  say('wrong code: ' + brief(await rpc('join_game', { p_code: 'NOPE99' })));
  var pic = 'c0000000-0000-4000-8000-000000000001', none = '00000000-0000-4000-8000-000000000000';
  say('picture with no seat: ' + brief(await rpc('read_game_media', { p_seat: none, p_id: pic })));
  say('channel with no seat: ' + brief(await rpc('game_channel', { p_seat: none })));
  if (!code) return say('READY');
  var j = await rpc('join_game', { p_code: code });
  if (j.b.problem) { say('right code: ' + brief(j)); return say('READY'); }
  say('right code: in, with ' + Object.keys(j.b).sort().join(', '));
  say('channel for that seat matches: ' + ((await rpc('game_channel', { p_seat: j.b.seat })).b === j.b.channel));
  say('picture with a seat: ' + brief(await rpc('read_game_media', { p_seat: j.b.seat, p_id: pic })).slice(0, 40));
  window.seat = j.b.seat;
  var b = document.createElement('button'); b.textContent = 'Ask for the channel and picture again'; b.onclick = async function () { say('again, channel: ' + ((await rpc('game_channel', { p_seat: j.b.seat })).b ? 'given' : 'null') + ', picture: ' + brief(await rpc('read_game_media', { p_seat: j.b.seat, p_id: pic })).slice(0, 30)); }; document.body.appendChild(b);
  say('READY');
})();
