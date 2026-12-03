// Neon Rain — the track: "Meridian Ring, Night Loop".
// One closed figure-eight loop sampled from a Catmull-Rom spline through
// hand-placed control points: a flat figure-eight with a hairpin at the
// far left, S-curves across the middle, and a tight chicane low right.
// The two strands cross at the centre on a lit overpass bridge.

(function (global) {
  'use strict';

  // Control points, driven in order. The centre crossing (1300, 850)
  // appears twice: once on each pass through it.
  var CONTROL = [
    [200, 850],    // hairpin apex, far left
    [330, 500],    // upper left lobe
    [660, 330],    // top of left lobe
    [1050, 385],   // top middle-left (S-curve in)
    [1300, 850],   // centre crossing, pass one
    [1660, 1250],  // bottom middle-right (S-curve out)
    [1880, 1420],  // chicane: jog out
    [2120, 1240],  // chicane: snap back
    [2380, 1180],  // lower right lobe
    [2440, 850],   // far right
    [2320, 520],   // upper right lobe
    [1980, 360],   // top of right lobe
    [1580, 405],   // top middle-right
    [1300, 850],   // centre crossing, pass two
    [950, 1230],   // bottom middle-left
    [560, 1300],   // bottom of left lobe
    [300, 1120]    // lower left lobe
  ];

  // Slick puddle zones: progress fraction along the lap, lateral offset
  // from the centreline in pixels, radius in pixels.
  var PUDDLES = [
    { at: 0.07, off: -18, r: 46 },
    { at: 0.21, off: 22, r: 52 },
    { at: 0.38, off: 0, r: 58 },
    { at: 0.55, off: -25, r: 44 },
    { at: 0.68, off: 18, r: 50 },
    { at: 0.83, off: -12, r: 48 },
    { at: 0.95, off: 20, r: 42 }
  ];

  var SAMPLES = 1400;

  function catmullRom(p0, p1, p2, p3, t) {
    var t2 = t * t;
    var t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  function buildTrack() {
    var n = CONTROL.length;
    var pts = [];
    var per = Math.max(4, Math.round(SAMPLES / n));
    for (var i = 0; i < n; i++) {
      var p0 = CONTROL[(i - 1 + n) % n];
      var p1 = CONTROL[i];
      var p2 = CONTROL[(i + 1) % n];
      var p3 = CONTROL[(i + 2) % n];
      for (var j = 0; j < per; j++) {
        pts.push(catmullRom(p0, p1, p2, p3, j / per));
      }
    }
    var count = pts.length;
    // Cumulative length and tangent angle per sample.
    var cum = new Array(count + 1);
    cum[0] = 0;
    for (var k = 0; k < count; k++) {
      var a = pts[k];
      var b = pts[(k + 1) % count];
      cum[k + 1] = cum[k] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    var total = cum[count];
    var ang = new Array(count);
    var curv = new Array(count);
    for (var m = 0; m < count; m++) {
      var pPrev = pts[(m - 1 + count) % count];
      var pNext = pts[(m + 1) % count];
      ang[m] = Math.atan2(pNext[1] - pPrev[1], pNext[0] - pPrev[0]);
    }
    // Second pass: curvature needs neighbouring angles, so it must run
    // only after every angle is known.
    for (var c = 0; c < count; c++) {
      var d = ang[(c + 1) % count] - ang[(c - 1 + count) % count];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      curv[c] = d;
    }
    return {
      pts: pts,
      cum: cum,
      total: total,
      count: count,
      ang: ang,
      curv: curv,
      // Distance along the lap of the centre crossing (first pass).
      crossingAt: 0
    };
  }

  // Interpolated centreline point + heading at distance d (wraps).
  function pointAt(track, d) {
    var total = track.total;
    d = ((d % total) + total) % total;
    var cum = track.cum;
    var lo = 0;
    var hi = track.count;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (cum[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    var i = Math.min(lo, track.count - 1);
    var seg = cum[i + 1] - cum[i] || 1;
    var f = (d - cum[i]) / seg;
    var a = track.pts[i];
    var b = track.pts[(i + 1) % track.count];
    var x = a[0] + (b[0] - a[0]) * f;
    var y = a[1] + (b[1] - a[1]) * f;
    var a0 = track.ang[i];
    var a1 = track.ang[(i + 1) % track.count];
    var da = a1 - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    return { x: x, y: y, angle: a0 + da * f, index: i, frac: f };
  }

  // Nearest centreline sample to (x, y), searching a window around a
  // hint index and falling back to a full scan. Returns sample index,
  // distance along the lap, signed lateral offset and radial distance.
  function nearest(track, x, y, hint) {
    var best = -1;
    var bestD2 = Infinity;
    var count = track.count;
    var pts = track.pts;
    function scan(from, to) {
      for (var i = from; i < to; i++) {
        var idx = ((i % count) + count) % count;
        var dx = pts[idx][0] - x;
        var dy = pts[idx][1] - y;
        var d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = idx; }
      }
    }
    if (typeof hint === 'number' && isFinite(hint)) {
      scan(Math.floor(hint) - 60, Math.floor(hint) + 60);
      if (bestD2 > 220 * 220) { best = -1; bestD2 = Infinity; scan(0, count); }
    } else {
      scan(0, count);
    }
    var p = pts[best];
    var a = track.ang[best];
    var nx = -Math.sin(a);
    var ny = Math.cos(a);
    var lateral = (x - p[0]) * nx + (y - p[1]) * ny;
    return {
      index: best,
      dist: track.cum[best],
      lateral: lateral,
      radial: Math.sqrt(bestD2)
    };
  }

  // Puddle centres in world space, computed from the centreline.
  function puddleWorld(track) {
    return PUDDLES.map(function (p) {
      var c = pointAt(track, p.at * track.total);
      var nx = -Math.sin(c.angle);
      var ny = Math.cos(c.angle);
      return {
        x: c.x + nx * p.off,
        y: c.y + ny * p.off,
        r: p.r,
        at: p.at
      };
    });
  }

  global.NR_TRACK = {
    buildTrack: buildTrack,
    pointAt: pointAt,
    nearest: nearest,
    puddleWorld: puddleWorld,
    CONTROL: CONTROL
  };
})(window);
