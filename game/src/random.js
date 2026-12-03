// Neon Rain — small seeded random number generator.
// Deterministic per seed so staged screenshots reproduce exactly.

(function (global) {
  'use strict';

  // Mulberry32: a tiny, well-behaved PRNG with a 32-bit seed.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seed) {
    var next = mulberry32(seed || 1);
    return {
      next: next,
      range: function (lo, hi) { return lo + (hi - lo) * next(); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      int: function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); }
    };
  }

  global.NR_RNG = { makeRng: makeRng };
})(window);
