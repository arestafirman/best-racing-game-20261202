// Neon Rain — world renderer.
// Draws the wet night city, the neon-edged track, the overpass bridge,
// the start gantry, cars with headlight cones, tyre marks, spray and
// rain. Everything is canvas 2D, no images, no network.

(function (global) {
  'use strict';

  var CFG = global.NR_CONFIG;

  // Precomputed city blocks, seeded so the backdrop is stable.
  var city = null;

  function buildCity(track) {
    var rng = global.NR_RNG.makeRng(20261202);
    var blocks = [];
    for (var i = 0; i < 90; i++) {
      var x = rng.range(40, CFG.worldW - 140);
      var y = rng.range(40, CFG.worldH - 140);
      var w = rng.range(50, 130);
      var h = rng.range(40, 110);
      // Keep blocks off the racing line.
      var near = global.NR_TRACK.nearest(track, x + w / 2, y + h / 2, 0);
      if (near.radial < CFG.trackHalf + 90) continue;
      var wins = [];
      var nw = Math.floor(w / 18);
      var nh = Math.floor(h / 18);
      for (var a = 0; a < nw; a++) {
        for (var b = 0; b < nh; b++) {
          if (rng.next() < 0.28) wins.push([x + 8 + a * 18, y + 8 + b * 18]);
        }
      }
      blocks.push({ x: x, y: y, w: w, h: h, lit: rng.next() < 0.5, wins: wins });
    }
    city = { blocks: blocks };
  }

  function trackPath(ctx, track) {
    ctx.beginPath();
    var pts = track.pts;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function segmentPath(ctx, track, centre, half) {
    ctx.beginPath();
    var count = track.count;
    for (var i = -half; i <= half; i++) {
      var idx = ((centre + i) % count + count) % count;
      var p = track.pts[idx];
      if (i === -half) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
  }

  function drawTrack(ctx, track, time) {
    // Neon under-glow, then wet asphalt, then the dashed centre line.
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.shadowColor = CFG.neonPink;
    ctx.shadowBlur = 26;
    ctx.strokeStyle = 'rgba(255,46,136,0.55)';
    ctx.lineWidth = CFG.trackWidth + 10;
    trackPath(ctx, track);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = CFG.asphalt;
    ctx.lineWidth = CFG.trackWidth;
    trackPath(ctx, track);
    ctx.stroke();

    ctx.strokeStyle = CFG.asphaltEdge;
    ctx.lineWidth = CFG.trackWidth - 14;
    trackPath(ctx, track);
    ctx.stroke();

    // Faint wet sheen stripes along the asphalt.
    ctx.strokeStyle = 'rgba(120,160,255,0.05)';
    ctx.lineWidth = CFG.trackWidth - 30;
    trackPath(ctx, track);
    ctx.stroke();

    // Centre dashes, cyan, slowly marching.
    ctx.strokeStyle = 'rgba(34,230,255,0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.lineDashOffset = -time * 30;
    trackPath(ctx, track);
    ctx.stroke();
    ctx.setLineDash([]);

    // Edge lines: pink outside, cyan inside feel.
    ctx.strokeStyle = 'rgba(255,46,136,0.85)';
    ctx.lineWidth = 2.5;
    trackPath(ctx, track);
    ctx.stroke();

    ctx.restore();
  }

  // The second pass over the centre crossing rides on a lit bridge.
  function drawBridge(ctx, track) {
    var centre = track.crossingIndex2;
    if (typeof centre !== 'number') return;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Shadow the deck throws on the strand below.
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = CFG.trackWidth + 26;
    segmentPath(ctx, track, centre, 62);
    ctx.stroke();
    // Deck.
    ctx.strokeStyle = '#1d2029';
    ctx.lineWidth = CFG.trackWidth + 6;
    segmentPath(ctx, track, centre, 58);
    ctx.stroke();
    ctx.strokeStyle = '#2a2e3d';
    ctx.lineWidth = CFG.trackWidth - 10;
    segmentPath(ctx, track, centre, 58);
    ctx.stroke();
    // Neon rails on both deck edges.
    ctx.strokeStyle = CFG.neonCyan;
    ctx.lineWidth = 3;
    ctx.shadowColor = CFG.neonCyan;
    ctx.shadowBlur = 12;
    segmentPath(ctx, track, centre, 58);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawPuddles(ctx, puddles, time) {
    ctx.save();
    for (var i = 0; i < puddles.length; i++) {
      var p = puddles[i];
      var wob = 1 + 0.04 * Math.sin(time * 2 + i * 1.7);
      var g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r * wob);
      g.addColorStop(0, 'rgba(90,140,255,0.34)');
      g.addColorStop(0.7, 'rgba(70,110,230,0.20)');
      g.addColorStop(1, 'rgba(70,110,230,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r * wob, p.r * 0.62 * wob, 0, 0, Math.PI * 2);
      ctx.fill();
      // A glinting rim.
      ctx.strokeStyle = 'rgba(160,200,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r * 0.8 * wob, p.r * 0.5 * wob, 0, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGantry(ctx, track, time) {
    var s = track.startDist;
    var c = global.NR_TRACK.pointAt(track, s);
    var nx = -Math.sin(c.angle);
    var ny = Math.cos(c.angle);
    var half = CFG.trackHalf + 6;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);

    // Checkered finish line across the asphalt.
    var rows = 2;
    var cols = 12;
    var cellW = (half * 2) / cols;
    for (var r = 0; r < rows; r++) {
      for (var col = 0; col < cols; col++) {
        ctx.fillStyle = (r + col) % 2 === 0 ? '#f2f2f2' : '#111';
        ctx.fillRect(-half + col * cellW, -7 + r * 7, cellW, 7);
      }
    }

    // Gantry posts and beam above the road.
    ctx.fillStyle = '#22242e';
    ctx.fillRect(-half - 8, -26, 7, 20);
    ctx.fillRect(half + 1, -26, 7, 20);
    ctx.fillStyle = '#2e3140';
    ctx.fillRect(-half - 8, -34, (half + 8) * 2, 9);
    // Checkered band on the beam.
    for (var b = 0; b < 16; b++) {
      ctx.fillStyle = b % 2 === 0 ? '#f2f2f2' : '#111';
      ctx.fillRect(-half - 8 + b * ((half + 8) * 2 / 16), -34, (half + 8) * 2 / 16, 9);
    }
    // Track name on the beam.
    ctx.fillStyle = '#0b0c10';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M E R I D I A N   R I N G', 0, -29.5);

    // Waving flags on the posts.
    var wave = Math.sin(time * 6) * 3;
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    ctx.moveTo(-half - 4, -34);
    ctx.lineTo(-half + 14, -30 + wave);
    ctx.lineTo(-half - 4, -26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(-half - 4, -34, 5, 4);
    ctx.fillRect(-half + 4, -30 + wave, 5, 4);

    ctx.restore();
  }

  function drawCity(ctx, cam) {
    if (!city) return;
    ctx.save();
    for (var i = 0; i < city.blocks.length; i++) {
      var b = city.blocks[i];
      if (b.x + b.w < cam.x - 40 || b.x > cam.x + CFG.viewW + 40 ||
          b.y + b.h < cam.y - 40 || b.y > cam.y + CFG.viewH + 40) continue;
      ctx.fillStyle = CFG.building;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(60,80,130,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w, b.h);
      if (b.lit) {
        ctx.fillStyle = 'rgba(255,214,110,0.75)';
        for (var w = 0; w < b.wins.length; w++) {
          ctx.fillRect(b.wins[w][0], b.wins[w][1], 5, 4);
        }
      }
    }
    ctx.restore();
  }

  function drawMarks(ctx, marks) {
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i];
      ctx.strokeStyle = 'rgba(5,5,8,' + (m.life * 0.5).toFixed(3) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(ctx, particles) {
    ctx.save();
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var a = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color.replace('A', a.toFixed(3));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHeadlights(ctx, cars) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < cars.length; i++) {
      var car = cars[i];
      var fx = Math.cos(car.angle);
      var fy = Math.sin(car.angle);
      var px = -fy;
      var py = fx;
      var len = 150 + car.speed * 0.12;
      var g = ctx.createRadialGradient(
        car.x + fx * 20, car.y + fy * 20, 8,
        car.x + fx * len, car.y + fy * len, len * 0.7);
      g.addColorStop(0, 'rgba(255,244,190,0.20)');
      g.addColorStop(1, 'rgba(255,244,190,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(car.x + fx * 18 + px * 8, car.y + fy * 18 + py * 8);
      ctx.lineTo(car.x + fx * len + px * 46, car.y + fy * len + py * 46);
      ctx.lineTo(car.x + fx * len - px * 46, car.y + fy * len - py * 46);
      ctx.lineTo(car.x + fx * 18 - px * 8, car.y + fy * 18 - py * 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCars(ctx, cars, time) {
    for (var i = 0; i < cars.length; i++) {
      var car = cars[i];
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      global.NR_CAR.drawCar(ctx, car, time);
      ctx.restore();
      // Name tag above rivals, small so the road stays clean.
      if (!car.isPlayer) {
        ctx.save();
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(car.name, car.x, car.y - 26);
        ctx.restore();
      }
    }
  }

  function drawRain(ctx, rain, dt) {
    ctx.save();
    ctx.strokeStyle = 'rgba(170,200,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i < rain.length; i++) {
      var d = rain[i];
      d.y += d.speed * dt;
      d.x += d.speed * 0.22 * dt;
      if (d.y > CFG.viewH + 20) { d.y = -20; d.x = Math.random() * (CFG.viewW + 100) - 50; }
      if (d.x > CFG.viewW + 20) d.x = -20;
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 3, d.y + d.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawVignette(ctx) {
    var g = ctx.createRadialGradient(
      CFG.viewW / 2, CFG.viewH / 2, CFG.viewH * 0.42,
      CFG.viewW / 2, CFG.viewH / 2, CFG.viewH * 0.85);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  }

  // Full frame. `state` carries track, cars, player, puddles, marks,
  // particles, rain, camera {x, y, shake}, time and phase.
  function render(ctx, state) {
    var cam = state.camera;
    ctx.save();
    ctx.clearRect(0, 0, CFG.viewW, CFG.viewH);
    ctx.fillStyle = CFG.grassDark;
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);

    // Camera shake on bumps, in screen space.
    var shX = 0;
    var shY = 0;
    if (cam.shake > 0.01) {
      shX = (Math.random() - 0.5) * cam.shake * 14;
      shY = (Math.random() - 0.5) * cam.shake * 14;
    }
    ctx.translate(-cam.x + shX, -cam.y + shY);

    drawCity(ctx, cam);
    drawTrack(ctx, state.track, state.time);
    drawPuddles(ctx, state.puddles, state.time);
    drawMarks(ctx, state.marks);
    drawGantry(ctx, state.track, state.time);
    drawBridge(ctx, state.track);
    drawParticles(ctx, state.particles);
    drawHeadlights(ctx, state.cars);
    drawCars(ctx, state.cars, state.time);

    ctx.restore();

    // Speed lines at high speed, in screen space.
    var player = state.player;
    if (player && player.speed > 380 && state.phase === 'racing') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      var n = 10;
      for (var i = 0; i < n; i++) {
        var sx = Math.random() * CFG.viewW;
        var sy = Math.random() * CFG.viewH;
        var ln = 30 + Math.random() * 60;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - ln, sy + ln * 0.18);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawRain(ctx, state.rain, state.dt);
    drawVignette(ctx);
  }

  global.NR_RENDER = {
    buildCity: buildCity,
    render: render,
    drawTrack: drawTrack
  };
})(window);
