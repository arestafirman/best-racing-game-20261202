// Neon Rain — car entities and their silhouettes.
// Each of the six cars is a different body shape drawn from scratch in
// canvas paths: hatchback, sedan, coupe, van, roadster and taxi. Cars
// point along +x in local space; the renderer rotates them.

(function (global) {
  'use strict';

  var CFG = global.NR_CONFIG;

  function makeCar(def, index) {
    return {
      index: index,
      def: def,
      name: def.name,
      color: def.color,
      dark: def.dark,
      shape: def.shape,
      isPlayer: !!def.player,
      skill: def.skill,
      x: 0, y: 0, angle: 0,
      vx: 0, vy: 0,
      speed: 0, forwardSpeed: 0,
      slip: 0, drift: 0,
      bumped: 0,
      offTrack: false,
      inPuddle: false,
      // Race bookkeeping.
      lap: 1,
      started: false,
      progress: 0,       // distance along current lap
      totalProgress: 0,  // lap-1 * trackLength + progress
      nearestIndex: 0,
      lapStartTime: 0,
      lapTimes: [],
      bestLap: null,
      finished: false,
      finishTime: null,
      // AI state.
      aiOffset: 0,
      aiTargetSpeed: 0
    };
  }

  // Rounded-rectangle path helper.
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Draw one car centred at the origin, nose pointing +x. `t` is time
  // in seconds (used for a faint brake-light pulse when braking).
  function drawCar(ctx, car, t) {
    var L = CFG.carLength;
    var W = CFG.carWidth;
    var hl = L / 2;
    var hw = W / 2;

    ctx.save();
    // Soft shadow under the car.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    rr(ctx, -hl + 2, -hw + 3, L, W, 7);
    ctx.fill();

    // Body.
    ctx.fillStyle = car.color;
    if (car.shape === 'van') {
      rr(ctx, -hl - 4, -hw, L + 6, W, 6);
    } else if (car.shape === 'roadster') {
      rr(ctx, -hl + 2, -hw + 1, L - 6, W - 2, 9);
    } else if (car.shape === 'coupe') {
      ctx.beginPath();
      ctx.moveTo(-hl + 2, -hw + 3);
      ctx.lineTo(hl - 10, -hw);
      ctx.quadraticCurveTo(hl + 2, -hw + 2, hl + 2, 0);
      ctx.quadraticCurveTo(hl + 2, hw - 2, hl - 10, hw);
      ctx.lineTo(-hl + 2, hw - 3);
      ctx.quadraticCurveTo(-hl - 3, 0, -hl + 2, -hw + 3);
      ctx.closePath();
    } else {
      rr(ctx, -hl, -hw, L, W, 7);
    }
    ctx.fill();

    // Dark outline so cars read against wet asphalt.
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Cabin / roof by shape.
    ctx.fillStyle = 'rgba(12,16,26,0.92)';
    if (car.shape === 'hatch') {
      rr(ctx, -8, -hw + 4, 18, W - 8, 4);
      ctx.fill();
      ctx.fillStyle = car.dark;
      rr(ctx, -16, -hw + 4, 7, W - 8, 3);
      ctx.fill();
    } else if (car.shape === 'sedan' || car.shape === 'taxi') {
      rr(ctx, -10, -hw + 4, 20, W - 8, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,200,255,0.35)';
      rr(ctx, 8, -hw + 5, 5, W - 10, 2);
      ctx.fill();
    } else if (car.shape === 'coupe') {
      rr(ctx, -4, -hw + 4, 16, W - 8, 5);
      ctx.fill();
    } else if (car.shape === 'van') {
      rr(ctx, -hl + 2, -hw + 3, L - 4, W - 6, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,200,255,0.30)';
      rr(ctx, hl - 12, -hw + 5, 6, W - 10, 2);
      ctx.fill();
    } else if (car.shape === 'roadster') {
      ctx.beginPath();
      ctx.ellipse(2, 0, 9, hw - 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = car.dark;
      ctx.beginPath();
      ctx.ellipse(-8, 0, 5, hw - 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spoiler for the sporty shapes.
    if (car.shape === 'coupe' || car.shape === 'hatch' || car.shape === 'roadster') {
      ctx.fillStyle = car.dark;
      rr(ctx, -hl - 2, -hw - 1, 4, W + 2, 2);
      ctx.fill();
    }

    // Taxi: roof sign + checker band.
    if (car.shape === 'taxi') {
      ctx.fillStyle = '#ffe9a8';
      rr(ctx, -3, -5, 7, 10, 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      for (var s = -hl + 4; s < hl - 4; s += 8) {
        ctx.fillRect(s, -hw + 1, 4, 3);
        ctx.fillRect(s + 4, hw - 4, 4, 3);
      }
    }

    // Headlights (front = +x) and tail lights.
    ctx.fillStyle = '#fff6c8';
    ctx.beginPath(); ctx.arc(hl - 1, -hw + 4, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(hl - 1, hw - 4, 2.4, 0, Math.PI * 2); ctx.fill();
    var brakeGlow = car.braking ? 1 : 0.55 + 0.1 * Math.sin(t * 6);
    ctx.fillStyle = 'rgba(255,40,40,' + brakeGlow.toFixed(2) + ')';
    ctx.fillRect(-hl - 1, -hw + 3, 2.5, 4);
    ctx.fillRect(-hl - 1, hw - 7, 2.5, 4);

    ctx.restore();
  }

  global.NR_CAR = { makeCar: makeCar, drawCar: drawCar };
})(window);
