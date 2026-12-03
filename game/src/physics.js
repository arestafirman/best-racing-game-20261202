// Neon Rain — arcade car physics.
// Velocity is split into forward and lateral parts every step: the
// lateral part decays with grip, so hard steering at speed builds a
// visible drift slide, and puddles cut grip so the car slides further.

(function (global) {
  'use strict';

  var CFG = global.NR_CONFIG;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // One physics step for a car. `input` is {throttle:0..1, brake:0..1,
  // steer:-1..1}. `env` carries {offTrack, inPuddle, gripScale}.
  // Returns nothing; the car object is mutated in place.
  function stepCar(car, input, dt, env) {
    var grip = CFG.grip * (env.gripScale || 1);
    if (env.inPuddle) grip = CFG.puddleGrip;

    var fx = Math.cos(car.angle);
    var fy = Math.sin(car.angle);

    // Split velocity into forward / lateral components.
    var vForward = car.vx * fx + car.vy * fy;
    var vLat = -car.vx * fy + car.vy * fx;

    // Longitudinal drive.
    if (input.throttle > 0) vForward += CFG.accel * input.throttle * dt;
    if (input.brake > 0) {
      if (vForward > 20) vForward -= CFG.brake * input.brake * dt;
      else vForward -= CFG.reverseAccel * input.brake * dt;
    }
    // Drag, heavier off the asphalt.
    var drag = CFG.drag + (env.offTrack ? CFG.offTrackDrag : 0);
    vForward -= vForward * drag * dt;
    if (vForward > CFG.maxSpeed) vForward = CFG.maxSpeed;
    if (vForward < -CFG.maxReverse) vForward = -CFG.maxReverse;

    // Steering: stronger with speed, capped so low speed still turns.
    var speedFactor = clamp(Math.abs(vForward) / 220, 0, 1);
    var steerAuthority = 0.35 + 0.65 * speedFactor;
    var dir = vForward >= 0 ? 1 : -1;
    car.angle += input.steer * CFG.steerRate * steerAuthority * dir * dt;

    // Drift: hard steering at speed feeds lateral velocity.
    var driftInput = Math.abs(input.steer) > CFG.driftThreshold &&
      Math.abs(vForward) > 240;
    if (driftInput) {
      vLat += input.steer * Math.abs(vForward) * 0.55 * dt;
      car.drift = Math.min(1, car.drift + dt * 3);
    } else {
      car.drift = Math.max(0, car.drift - dt * 2.5);
    }
    // Lateral grip bleeds the slide away; less grip, longer slide.
    var latDecay = Math.exp(-grip * dt);
    vLat *= latDecay;
    car.slip = vLat;

    // Recompose velocity from the (possibly new) heading.
    fx = Math.cos(car.angle);
    fy = Math.sin(car.angle);
    car.vx = fx * vForward + -fy * vLat;
    car.vy = fy * vForward + fx * vLat;

    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.abs(vForward);
    car.forwardSpeed = vForward;
    car.offTrack = !!env.offTrack;
    car.inPuddle = !!env.inPuddle;
  }

  // Soft pairwise push so cars do not overlap: they nudge apart along
  // the line between their centres and lose a little speed.
  function separateCars(cars) {
    for (var i = 0; i < cars.length; i++) {
      for (var j = i + 1; j < cars.length; j++) {
        var a = cars[i];
        var b = cars[j];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        var min = 44;
        if (d2 > 0.01 && d2 < min * min) {
          var d = Math.sqrt(d2);
          var push = (min - d) / 2;
          var nx = dx / d;
          var ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          var damp = 0.985;
          a.vx *= damp; a.vy *= damp;
          b.vx *= damp; b.vy *= damp;
          a.bumped = 0.25;
          b.bumped = 0.25;
        }
      }
    }
  }

  global.NR_PHYSICS = {
    stepCar: stepCar,
    separateCars: separateCars,
    clamp: clamp
  };
})(window);
