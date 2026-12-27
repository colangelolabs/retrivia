// The sounds a hosted game makes on the TV, computed here from a few notes each, so that there is no
// recording to load or license. 2015 JavaScript like tv.js, which plays them. src/lib/tvSounds.test.ts
// keeps their lengths and levels in range.
(function () {
  'use strict';
  // A note is [starts at, frequency, seconds until it has died away, level, kind].
  var A = 440;
  function up(steps) { return A * Math.pow(2, steps / 12); }
  // One for each player, in the order they joined. Any two of them sound well together.
  var STEPS = [-7, -5, -3, 0, 2, 5, 7, 9, 12, 14, 17, 19];
  var RECIPES = {
    // A push button going down, and the player's own note.
    buzz: function (n) { var f = up(STEPS[n % STEPS.length]); return [[0, 90, 0.12, 0.4, 'thud'], [0, f, 0.42, 0.34, 'glass'], [0.07, f * 1.5, 0.36, 0.16, 'glass']]; },
    pick: function () { return [[0, 190, 0.05, 0.4, 'thud'], [0, up(-3), 0.13, 0.32, 'soft'], [0.08, up(4), 0.2, 0.34, 'soft']]; },
    right: function () { return [[0, up(3), 0.5, 0.26, 'glass'], [0.09, up(7), 0.5, 0.26, 'glass'], [0.18, up(14), 0.85, 0.32, 'glass'], [0.18, up(-9), 0.7, 0.2, 'soft']]; },
    wrong: function () { return [[0, up(-7), 0.24, 0.4, 'soft'], [0.17, up(-12), 0.42, 0.44, 'soft']]; },
    time: function () { return [[0, up(-9), 0.16, 0.4, 'wood'], [0.17, up(-9), 0.16, 0.4, 'wood'], [0.34, up(-14), 0.45, 0.46, 'wood']]; },
    win: function () {
      var notes = [], run = [-14, -7, -2, 2, 5, 10];
      for (var i = 0; i < run.length; i++) notes.push([i * 0.1, up(run[i]), 0.9, 0.17, 'glass']);
      var end = [-26, -14, -7, 2, 7, 14];
      for (var k = 0; k < end.length; k++) notes.push([0.72, up(end[k]), k < 2 ? 1.5 : 2, 0.16, k < 2 ? 'soft' : 'glass']);
      return notes;
    }
  };
  /** The strength of each overtone, and how much faster than the note it dies away. */
  var KINDS = {
    glass: [[1, 1, 1], [2, 0.32, 1.6], [3, 0.1, 2.4], [4.2, 0.06, 4]],
    soft: [[1, 1, 1], [2, 0.22, 1.4], [3, 0.08, 2]],
    wood: [[1, 1, 1], [2.7, 0.3, 4], [5.1, 0.12, 8]],
    thud: [[1, 1, 1]]
  };
  function add(out, rate, note) {
    var from = Math.round(note[0] * rate), n = Math.floor(note[2] * rate), kind = KINDS[note[4]], rise = note[4] === 'soft' ? 0.012 : 0.003, drop = note[4] === 'thud';
    for (var p = 0; p < kind.length; p++) {
      var phase = 0, f = note[1] * kind[p][0];
      if (f > rate / 2.5) continue;
      for (var i = 0; i < n; i++) {
        var t = i / rate, left = 1 - i / n;
        out[from + i] += Math.sin(phase) * note[3] * kind[p][1] * Math.min(1, t / rise) * Math.exp(-4.2 * kind[p][2] * t / note[2]) * Math.min(1, left * 8);
        phase += 2 * Math.PI * f * (drop ? 1 + 1.6 * Math.exp(-t * 60) : 1) / rate;
      }
    }
  }
  /** One sound as samples between -1 and 1. `n` is which player buzzed. */
  window.tvSound = function (name, n, rate) {
    var notes = RECIPES[name](n || 0), end = 0, i;
    for (i = 0; i < notes.length; i++) end = Math.max(end, notes[i][0] + notes[i][2]);
    var out = new Float32Array(Math.ceil(end * rate) + 1);
    for (i = 0; i < notes.length; i++) add(out, rate, notes[i]);
    return out;
  };
})();
