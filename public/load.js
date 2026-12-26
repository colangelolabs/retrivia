// Trial copy only, not for merging: sends a pack file's pieces to the server, which takes only the pieces it already knows by checksum.
(async function () {
  var out = document.getElementById('out'), say = function (t) { out.textContent = t; };
  var page = new DOMParser().parseFromString(await (await fetch('/tv')).text(), 'text/html');
  var meta = function (n) { return page.querySelector('meta[name="' + n + '"]').content; };
  var send = async function (text) {
    var r = await fetch(meta('supabase-url') + '/rest/v1/rpc/load_pack_piece', { method: 'POST', headers: { apikey: meta('supabase-key'), 'Content-Type': 'application/json' }, body: JSON.stringify({ p_data: text }) });
    return r.ok ? await r.json() : 'error ' + r.status;
  };
  document.getElementById('file').onchange = async function (e) {
    var pack = JSON.parse(await e.target.files[0].text()), done = 0, bad = [];
    var first = await send(pack.questions);
    if (first !== 'ok') return say('Questions: ' + first);
    for (var i = 0; i < pack.media.length; i++) {
      var got = await send(pack.media[i]);
      if (got === 'ok') done++; else bad.push(i + ' ' + got);
      say(done + ' of ' + pack.media.length + ' files' + (bad.length ? ', not taken: ' + bad.join('; ') : '') + (i + 1 === pack.media.length ? '. Finished' : ''));
    }
  };
  say('Ready');
})();
