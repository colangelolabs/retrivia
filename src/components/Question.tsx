import type { FocusEvent } from 'react';
import { resolveImage } from '../lib/images';
import { difficultyName, subjectName } from '../lib/subjects';
import type { Card } from '../lib/types';

/** Letters joined by no-break spaces are a word scramble, as in "Unscramble this animal: E G I R T". public/tv.js has the same test. */
const SCRAMBLE = /^(.*:) ([A-Z](?:\u00a0[A-Z])+)$/;
/** "Name this movie: " and then only emojis, which show large. public/tv.js has the same test and draws them as pictures. */
const EMOJIS = /^(.*:) ((?:\p{Extended_Pictographic}\ufe0f?)+)$/u;
/** A question's words, with the letters of a word scramble as tiles and an emoji puzzle's emojis in a row of their own. */
export function QuestionWords({ text }: { text: string }) {
  const emoji = EMOJIS.exec(text);
  if (emoji) return <>{emoji[1]}<span className="emojis">{emoji[2]}</span></>;
  const [, clue, letters] = SCRAMBLE.exec(text) ?? [];
  if (!letters) return <>{text}</>;
  return <>{clue}<span className="tiles" role="img" aria-label={letters}>{letters.split('\u00a0').map((l, i) => <i key={i}>{l}</i>)}</span></>;
}

/** The question itself, with its picture when it has one. The alt text must not give the answer away. */
export function QuestionText({ card }: { card: Card }) {
  const src = resolveImage(card.image);
  return (
    <div className="qbody">
      {src && <img className="qimage" src={src} alt="Picture for this question" />}
      <p className={`question${card.question.length > 150 ? ' xlong' : card.question.length > 80 ? ' long' : ''}`}><QuestionWords text={card.question} /></p>
    </div>
  );
}

/**
 * On a touch screen, opening the keyboard makes the browser scroll the answer box into view by a
 * different amount for every question. Putting the card at the top of the screen each time the
 * box is focused gives it one fixed position instead.
 */
export function snapCardToTop(e: FocusEvent<HTMLInputElement>) {
  if (!window.matchMedia('(pointer: coarse)').matches) return;
  const card = e.currentTarget.closest('.qcard');
  if (!card) return;
  const snap = () => card.scrollIntoView({ block: 'start' });
  snap();
  window.setTimeout(snap, 350); // again once the keyboard has finished opening
}

export function SubjectChips({ card }: { card: Card }) {
  return (
    <>
      <span className="chip">{subjectName(card.subject)}</span>
      <span className="chip plain">{difficultyName(card.difficulty)}</span>
    </>
  );
}
