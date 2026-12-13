import { resolveImage } from '../lib/images';
import { difficultyName, subjectName } from '../lib/subjects';
import type { Card } from '../lib/types';

/** The question itself, with its picture when it has one. The alt text must not give the answer away. */
export function QuestionText({ card }: { card: Card }) {
  const src = resolveImage(card.image);
  return (
    <>
      {src && <img className="qimage" src={src} alt="Picture for this question" />}
      <p className="question">{card.question}</p>
    </>
  );
}

export function SubjectChips({ card }: { card: Card }) {
  return (
    <>
      <span className="chip">{subjectName(card.subject)}</span>
      <span className="chip plain">{difficultyName(card.difficulty)}</span>
    </>
  );
}
