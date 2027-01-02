// Name That Tune: songs that YouTube's own player plays on the host's device. Pure functions, apart
// from the list of the host's own songs, which stays in their browser.
import type { Clip, Question } from './game';
import { SONG_LIST } from './songList';

export interface Song extends Clip { title: string; artist: string; year: number; genre: string; level: number }
/** A song the host added. */
export type OwnSong = Pick<Song, 'video' | 'start' | 'title' | 'artist'>;

/** Its id among the sources a game mixes. */
export const TUNES = 'tunes';
export const TUNES_TITLE = 'Name That Tune';
const OWN = 'Your songs';
const CLIP_SECONDS = 10;
const VIDEO = /^[\w-]{11}$/;

const decadeOf = (year: number) => `${Math.floor(year / 10) * 10}s`;
/** The decades and genres a host can choose from. */
export const DECADES = [...new Set(SONG_LIST.map((s) => decadeOf(s.year)))].sort();
export const GENRES = [...new Set(SONG_LIST.map((s) => s.genre))].sort();
/** `own` is offered once the host has added a song. */
export const kindsOf = (own: OwnSong[]) => [...(own.length ? [OWN] : []), ...DECADES, ...GENRES];

/**
 * The songs from any chosen decade that are also of any chosen genre: "1980s" and "Rock" is rock of the
 * eighties. With no decade chosen any will do, and the same for genres. The host's own songs have neither,
 * so they come when chosen or when nothing is. They come first, over the same video in the list.
 */
export function songQuestions(kinds: string[], own: OwnSong[]): Question[] {
  const ask = (s: OwnSong, row: string, level: number, note: string): Question => ({
    id: `tune-${s.video}`, row, level, text: s.artist ? 'Name the song and the artist' : 'Name that tune', answer: s.title, also: [], note, picture: null, pictureAlt: '', sound: null, credit: '', clip: { video: s.video, start: s.start }, ...(s.artist && { artist: s.artist }),
  });
  const mine = !kinds.length || kinds.includes(OWN) ? own : [];
  const decades = kinds.filter((k) => DECADES.includes(k));
  const genres = kinds.filter((k) => GENRES.includes(k));
  const anyListed = !kinds.length || decades.length > 0 || genres.length > 0;
  const listed = SONG_LIST.filter((s) => anyListed && (!decades.length || decades.includes(decadeOf(s.year))) && (!genres.length || genres.includes(s.genre)) && !mine.some((o) => o.video === s.video));
  return [
    ...mine.map((s) => ask(s, OWN, 2, s.artist)),
    ...listed.map((s) => ask(s, `${decadeOf(s.year)} songs`, s.level, `${s.artist}, ${s.year}`)),
  ];
}

/** The video a YouTube or YouTube Music link is for, and the second it starts at, or null when it is no such link. */
export function readLink(link: string): Clip | null {
  let url: URL;
  try { url = new URL(/^https?:/.test(link.trim()) ? link.trim() : `https://${link.trim()}`); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const video = host === 'youtu.be' ? url.pathname.slice(1) : host === 'youtube.com' ? url.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1] ?? '' : '';
  return VIDEO.test(video) ? { video, start: parseInt(url.searchParams.get('t') ?? '', 10) || 0 } : null;
}

/** YouTube's player, starting by itself where the browser lets it, on a few seconds of the video, or null when that is not a video's id. */
export const playerAddress = ({ video, start }: Clip) =>
  VIDEO.test(video) ? `https://www.youtube.com/embed/${video}?start=${Math.trunc(start) || 0}&end=${(Math.trunc(start) || 0) + CLIP_SECONDS}&autoplay=1&playsinline=1&rel=0` : null;

const OWN_KEY = 'retrivia.game.songs';
export function loadOwnSongs(): OwnSong[] { try { return JSON.parse(localStorage.getItem(OWN_KEY) ?? '[]'); } catch { return []; } }
export function saveOwnSongs(songs: OwnSong[]) { try { localStorage.setItem(OWN_KEY, JSON.stringify(songs)); } catch { /* they last until a reload */ } }
