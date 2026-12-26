// A 360 by 640 phone: its height shrinks while a text field has the focus, as an Android keyboard does it, and each press arrives as a touch.
var f = document.getElementById('f');
f.onload = function () {
  var d = f.contentDocument, w = f.contentWindow;
  var typing = function (e) { return e && /^(text|)$/.test(e.type || '') && e.tagName === 'INPUT'; };
  setInterval(function () { f.className = typing(d.activeElement) ? 'keys' : ''; }, 100);
  function fire(t, type, e) { return t.dispatchEvent(new w.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, clientX: e.clientX, clientY: e.clientY })); }
  d.addEventListener('pointerdown', function (e) { if (!e.isTrusted || e.pointerType !== 'mouse') return; e.stopImmediatePropagation(); fire(e.target, 'pointerdown', e); }, true);
  d.addEventListener('pointerup', function (e) { if (!e.isTrusted || e.pointerType !== 'mouse') return; e.stopImmediatePropagation(); fire(e.target, 'pointerup', e); }, true);
};
