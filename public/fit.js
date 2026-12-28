// Test copy only: /fit?390x750x11 shows the host's phone at that size, with that many made-up players.
var n = location.search.slice(1).split('x').map(Number), names = ['Alexandria', 'Bartholomew Jon', 'Cy', 'Dee', 'Evangeline Rose', 'Fern', 'Gus', 'Hank', 'Iris', 'Jo', 'Kit'];
function frame(src, w, h) { var f = document.createElement('iframe'); f.src = src; f.style.cssText = 'border:0;width:' + w + 'px;height:' + h + 'px'; document.body.appendChild(f); }
localStorage.setItem('retrivia.game.code', '4821');
frame(n[3] ? '/?packs&keys#game' : '/?packs#game', n[0], n[1]);
for (var i = 1; i <= n[2]; i++) {
  localStorage.setItem('retrivia.game.seat?packs' + i, JSON.stringify({ seat: { code: '4821', channel: '4821', seat: 's' + i, player: 'p' + i }, name: names[i - 1], at: Date.now() }));
  frame('/?packs' + i + '#join', n[4] || 200, n[4] ? n[1] : 200);
}
// A sixth part, a width: the TV as well.
if (n[5]) { localStorage.setItem('retrivia.tv', JSON.stringify({ code: '4821', channel: '4821', seat: 'tv', player: 'tv-1' })); frame('/tv?packs', n[5], Math.round(n[5] * 9 / 16)); }
