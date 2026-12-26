// Trial copy only, not for merging: many players on real connections, to test the game with a crowd.
import { createClient } from '@supabase/supabase-js';
import { judge, newGame, pick, reveal, start } from './lib/game';
import { guestRoom, hostRoom, type GuestRoom, type GuestState, type HostState } from './lib/gameRoom';
import { socketTo, supabaseGames } from './lib/gameServer';
import { SAMPLE_QUESTIONS } from './lib/samplePack';
import { project } from './lib/store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const connection = () => supabaseGames(createClient(project!.url, project!.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: `t${Math.random()}` } }), socketTo(project!)).open;
interface Bot { id: string; room: GuestRoom; state: GuestState | null; pressed: number }

function bots(channel: string, n: number): Bot[] {
  return Array.from({ length: n }, (_, i) => {
    const bot: Bot = { id: `bot${i}-${Date.now()}`, room: null!, state: null, pressed: 0 };
    bot.room = guestRoom(connection(), channel, { id: bot.id, name: `Bot ${i + 1}` }, async () => channel, (s) => { bot.state = s; });
    return bot;
  });
}
const print = (line: string) => { const p = document.createElement('p'); p.textContent = line; document.getElementById('root')!.append(p); };

/** Players for a game run by hand: they press at random soon after the buzzers open, one time in three. */
export function joinBots(code: string, n: number) {
  const all = bots(`trial-${code}`, n);
  print(`${n} bots in ${code}`);
  let turn = 0;
  setInterval(() => {
    const v = all[0].state?.view;
    if (!v || v.phase !== 'ask' || v.turn === turn || v.up) return;
    turn = v.turn;
    const unit = v.question?.unit;
    if (unit) { for (const b of all) setTimeout(() => b.room.guess(unit === 'year' ? 1800 + Math.floor(Math.random() * 226) : Math.floor(10 ** (1 + Math.random() * 7))), Math.max(0, v.openAt - Date.now()) + 1500 + Math.random() * 5000); return; }
    for (const b of all) if (Math.random() < 0.34) setTimeout(() => b.room.tap(Date.now()), Math.max(0, v.openAt - Date.now()) + 2500 + Math.random() * 1500);
  }, 50);
}

/** A whole game by itself over the live connection. Prints whether the true first press was the one named. */
export async function bench(n: number) {
  const channel = `trial-bench-${Math.random()}`;
  let h: HostState | null = null;
  const now = () => h as HostState;
  const host = hostRoom(connection(), channel, newGame('Bench', SAMPLE_QUESTIONS.filter((q) => !q.closest), { losePoints: false, answerMs: 5000 }), null, (s) => { h = s; });
  const all = bots(channel, n);
  const t0 = Date.now();
  while (now().game.players.length < n && Date.now() - t0 < 20_000) await wait(50);
  print(`${now().game.players.length} of ${n} in after ${Date.now() - t0} ms`);
  await wait(2500);
  const off = all.map((b) => Math.abs(b.state!.offset));
  print(`clock error: worst ${Math.max(...off).toFixed(1)} ms`);
  host.act((g) => start(g));
  let right = 0; const heard: number[] = []; const margins: number[] = []; let asked = 0;
  while (now().game.board.length) {
    const q = now().game.board[0];
    host.act((g, t) => pick({ ...g, board: [{ ...q, picture: null, sound: null }, ...g.board.slice(1)] }, q.row, q.level, t));
    const { openAt } = now().game;
    const plan = all.map((b) => ({ b, at: openAt + 150 + Math.random() * 300 })).sort((a, b) => a.at - b.at);
    const pressed: { id: string; at: number }[] = [];
    for (const p of plan) setTimeout(() => { const at = Date.now(); if (p.b.state?.view?.phase === 'ask') { pressed.push({ id: p.b.id, at }); p.b.room.tap(at); } }, p.at - Date.now());
    while (!now().game.up && Date.now() < openAt + 4000) await wait(10);
    const named = Date.now();
    pressed.sort((a, b) => a.at - b.at);
    asked++;
    margins.push(pressed[1].at - pressed[0].at);
    if (now().game.up === pressed[0].id) right++; else print(`question ${asked}: named one ${pressed.find((p) => p.id === now().game.up)?.at! - pressed[0].at} ms behind the first`);
    while (!all.every((b) => b.state?.view?.up) && Date.now() < named + 3000) await wait(5);
    heard.push(Date.now() - named);
    host.act(reveal); host.act((g) => judge(g, 'right'));
    await wait(700);
  }
  await wait(1500);
  const same = all.every((b) => JSON.stringify(b.state!.view!.players) === JSON.stringify(now().view.players));
  print(`right player named: ${right} of ${asked}. First two presses were ${Math.min(...margins)} to ${Math.max(...margins)} ms apart.`);
  print(`everyone knew within: median ${heard.sort((a, b) => a - b)[heard.length >> 1]} ms, worst ${heard.at(-1)} ms. Scores agree on every phone: ${same}. Total ${now().view.players.reduce((x, p) => x + p.score, 0)}`);
  host.close(); all.forEach((b) => b.room.close());
  print('done');
}
