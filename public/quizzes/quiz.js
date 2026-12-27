// Turns the answers under a public quiz into a game: pick a choice, see the score, and go again with the
// ones you missed. The pages work without it. Nothing is sent, and nothing is stored unless someone asks to keep
// the questions they missed: then the app, on the same site, finds the list (src/lib/kept.ts).
(() => {
  const quiz = document.querySelector('.quiz');
  const cards = [...quiz.querySelectorAll('.qcard')];
  const tools = quiz.querySelector('.tools');
  const score = quiz.querySelector('.score');
  const finish = quiz.querySelector('.finish');
  const reveal = tools.querySelector('[data-do="reveal"]');
  const offer = finish.querySelector('.offer');
  const missedEver = new Set(); // since the page was opened, so a good second round does not empty the list
  let round = cards;
  const results = new Map(); // card -> whether it was answered right, for the cards of this round

  const buttons = (card) => [...card.querySelectorAll('[data-choice]')];
  const details = (card) => card.querySelector('details');
  const plural = (n) => (n === 1 ? 'one' : `${n}`);

  function showScore() {
    const right = [...results.values()].filter(Boolean).length;
    const left = round.length - results.size;
    score.textContent = results.size ? `${right} right of ${results.size}, ${left} to go` : `${round.length} ${round.length === 1 ? 'question' : 'questions'}`;
    finish.hidden = left > 0;
    if (left) return;
    const missed = round.length - right;
    finish.querySelector('h2').textContent = `${right} of ${round.length}`;
    finish.querySelector('p').textContent = missed
      ? 'The ones you missed are the ones worth another try, while the answers are fresh.'
      : 'All of them. The real test is whether you still know them next week.';
    finish.querySelector('button').textContent = missed ? `Go again with the ${plural(missed)} you missed` : 'Play it all again';
    finish.querySelector('.missed').replaceChildren(...round.filter((card) => !results.get(card)).map(missedItem));
    if (!offer) return;
    offer.hidden = !missedEver.size;
    offer.querySelector('h3').textContent = `Keep the ${plural(missedEver.size)} you missed`;
    offer.querySelector('button').textContent = missedEver.size === 1 ? 'Keep it' : `Keep these ${missedEver.size}`;
  }

  /** The question and its answer, or its flag. */
  function missedItem(card) {
    const item = document.createElement('li');
    const flag = card.querySelector(`[data-choice="${card.dataset.answer}"] img`);
    const answer = flag ? flag.cloneNode() : Object.assign(document.createElement('b'), { textContent: card.querySelector('.answer .a').textContent });
    item.append(Object.assign(document.createElement('span'), { textContent: card.querySelector('.question').textContent }), answer);
    return item;
  }

  function keep() {
    const KEY = 'retrivia.kept';
    try {
      const before = JSON.parse(localStorage.getItem(KEY) ?? 'null')?.keys ?? [];
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), keys: [...new Set([...before, ...[...missedEver].map((card) => card.dataset.keep)])] }));
    } catch {
      offer.querySelector('.credit').textContent = 'This browser does not let the page save anything, so the questions cannot be kept.';
      return;
    }
    location.assign('/#review');
  }

  function settle(card, picked) {
    if (results.has(card)) return;
    const answer = card.dataset.answer;
    const right = picked?.dataset.choice === answer;
    results.set(card, right);
    if (!right) missedEver.add(card);
    for (const b of buttons(card)) {
      b.disabled = true;
      if (b.dataset.choice === answer) b.classList.add('right');
      else if (b === picked) b.classList.add('wrong');
    }
    const verdict = card.querySelector('.verdict');
    verdict.textContent = right ? 'Right' : picked ? 'Not this time' : '';
    verdict.classList.toggle('ok', right);
    verdict.classList.toggle('no', !right);
    details(card).open = true;
    showScore();
  }

  function deal(next) {
    round = next;
    results.clear();
    for (const card of cards) {
      card.hidden = !round.includes(card);
      details(card).open = false;
      card.querySelector('.verdict').textContent = '';
      for (const b of buttons(card)) { b.disabled = false; b.classList.remove('right', 'wrong'); }
    }
    for (const list of quiz.querySelectorAll('.cards')) list.previousElementSibling.hidden = !list.querySelector('.qcard:not([hidden])');
    reveal.textContent = 'Show every answer';
    showScore();
  }

  quiz.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.choice) return settle(button.closest('.qcard'), button);
    if (button.dataset.do === 'print') return window.print();
    if (button.dataset.do === 'keep') return keep();
    if (button.dataset.do === 'reveal') {
      const show = reveal.textContent.startsWith('Show');
      deal(cards);
      if (!show) return;
      for (const card of cards) details(card).open = true;
      reveal.textContent = 'Hide the answers and play';
      return;
    }
    const missed = round.filter((card) => !results.get(card));
    deal(missed.length ? missed : cards);
    round[0].scrollIntoView({ block: 'start' });
    round[0].querySelector('button').focus({ preventScroll: true });
  });

  // Opening an answer without choosing counts as a miss, so it comes back in the next round.
  for (const card of cards) {
    card.querySelector('summary').addEventListener('click', (e) => {
      if (details(card).open || results.has(card)) return;
      e.preventDefault(); // settle opens it, and the click would close it again
      settle(card);
    });
  }

  window.addEventListener('beforeprint', () => {
    if (quiz.querySelector('.key')) return;
    const key = document.createElement('section');
    key.className = 'key';
    key.append(Object.assign(document.createElement('h2'), { textContent: 'Answer key' }));
    const list = key.appendChild(document.createElement('ol'));
    for (const card of cards) list.append(Object.assign(document.createElement('li'), { textContent: card.querySelector('.answer .a').textContent }));
    quiz.append(key);
  });

  tools.hidden = score.hidden = false;
  showScore();
})();
