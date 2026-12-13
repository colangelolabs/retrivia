import type { FocusEvent } from 'react';
import { resolveImage } from '../lib/images';
import { difficultyName, subjectName } from '../lib/subjects';
import type { Card } from '../lib/types';

/** The question itself, with its picture when it has one. The alt text must not give the answer away. */
export function QuestionText({ card }: { card: Card }) {
  const src = resolveImage(card.image);
  return (
    <div className="qbody">
      {src && <img className="qimage" src={src} alt="Picture for this question" />}
      <p className={`question${card.question.length > 150 ? ' xlong' : card.question.length > 80 ? ' long' : ''}`}>{card.question}</p>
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
