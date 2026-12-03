// Neon Rain — rival AI and the staging autopilot.
// Every car (rivals, and the player in staged shots) steers toward a
// look-ahead point on the racing line, brakes for curvature, and gets a
// light rubber-band so the pack stays close without feeling scripted.

(function (global) {
  'use strict';

  var CFG = global.NR_CONFIG;
  var clamp = global.NR_PHYSICS.clamp;

  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  // Target speed from the curvature ahead: hairpins force a lift, fast
  // sweepers barely cost anything.
  function cornerSpeed(track, dist, skill) {
    var worst = 0;
    var steps = 14;
    for (var i = 0; i < steps; i++) {
      var p = global.NR_TRACK.pointAt(track, dist + 40 + i * 22);
      var c = Math.abs(track.curv[p.index]);
      if (c > worst) worst = c;
    }
    // curv is radians per sample (~9 px); 0.06 is a hairpin, 0.01 a sweeper.
    var factor = clamp(1 - (worst - 0.012) * 14, 0.34, 1);
    return CFG.maxSpeed * skill * factor;
  }

  // Drive one car for a step. `playerProgress` is the player's total
  // progress (for rubber-banding); pass null to disable it.
  function driveAI(car, track, dt, playerProgress) {
    var near = global.NR_TRACK.nearest(track, car.x, car.y, car.nearestIndex);
    car.nearestIndex = near.index;
    car.progress = near.dist;

    var speed = car.forwardSpeed;
    var look = 70 + Math.abs(speed) * 0.42;
    var target = global.NR_TRACK.pointAt(track, near.dist + look);
    var nx = -Math.sin(target.angle);
    var ny = Math.cos(target.angle);
    var tx = target.x + nx * car.aiOffset;
    var ty = target.y + ny * car.aiOffset;

    var want = Math.atan2(ty - car.y, tx - car.x);
    var diff = angleDiff(want, car.angle);
    var steer = clamp(diff * 2.4, -1, 1);

    var targetSpeed = cornerSpeed(track, near.dist, car.skill);
    if (typeof playerProgress === 'number' && !car.isPlayer) {
      var gap = playerProgress - car.totalProgress;
      if (gap > 350) targetSpeed *= 1.08;
      else if (gap < -350) targetSpeed *= 0.93;
    }

    var throttle = 0;
    var brake = 0;
    if (speed < targetSpeed) throttle = 1;
    else if (speed > targetSpeed * 1.08) brake = 0.9;

    // Nudge the racing-line offset occasionally so rivals pick different
    // lines through corners instead of queuing single-file.
    if (Math.abs(diff) < 0.05 && Math.random() < 0.002) {
      car.aiOffset = clamp(car.aiOffset + (Math.random() - 0.5) * 40, -34, 34);
    }

    return { throttle: throttle, brake: brake, steer: steer };
  }

  global.NR_RIVALS = {
    driveAI: driveAI,
    angleDiff: angleDiff,
    cornerSpeed: cornerSpeed
  };
})(window);
