// Trial copy only: a TV and phones side by side. ?w=360&h=560&n=4&s=0.9 sets the phones, &host=fit=keys and &guest=... go to them, &code=1234 and bots=9 adds players.
var p = new URLSearchParams(location.search), w = +(p.get('w') || 390), h = +(p.get('h') || 750), n = +(p.get('n') || 4), s = +(p.get('s') || 0.9);
function frame(name, src, fw, fh, scale) {
  var d = document.createElement('div'), f = document.createElement('iframe');
  d.style.width = fw * scale + 'px'; d.style.height = fh * scale + 'px'; d.style.overflow = 'hidden';
  f.name = name; f.title = name; f.src = src; f.style.width = fw + 'px'; f.style.height = fh + 'px'; f.style.border = 0; f.style.transform = 'scale(' + scale + ')'; f.style.transformOrigin = '0 0'; f.style.background = '#fff';
  d.appendChild(f); document.body.appendChild(d);
}
if (p.get('tv') !== '0') frame('tv', '/tv' + (p.get('log') ? '?log' : ''), 1280, 720, +(p.get('ts') || 0.5));
if (p.get('host') !== '0') frame('host', '/?' + (p.get('host') || '') + '#game', w, h, s);
for (var i = 1; i <= n; i++) frame('p' + i, '/?' + (p.get('guest') || '') + '#join', w, h, s);
if (p.get('bots')) frame('bots', '/#bots-' + p.get('code') + '-' + p.get('bots'), 200, 100, 0.5);
if (p.get('front')) frame('front', '/?' + (p.get('guest') || ''), w, h, s);
