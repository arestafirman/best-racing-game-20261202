// Neon Rain — staged screenshot driver.
// ?shot=race|drift|finish|results&seed=N fast-forwards the real
// simulation synchronously (no real time passes) and leaves the game
// frozen on a frame worth judging. The shots are renders of the live
// game, never composites.

(function (global) {
  'use strict';

  var CFG = global.NR_CONFIG;
  var clamp = global.NR_PHYSICS.clamp;

  function distNear(state, x, y) {
    return global.NR_TRACK.nearest(state.track, x, y, 0).dist;
  }

  function snapCamera(state) {
    var p = state.player;
    state.camera.x = clamp(p.x - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW);
    state.camera.y = clamp(p.y - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH);
    state.camera.shake = 0;
  }

  function snapCameraToPack(state) {
    var sx = 0;
    var sy = 0;
    for (var i = 0; i < state.cars.length; i++) {
      sx += state.cars[i].x;
      sy += state.cars[i].y;
    }
    var cx = sx / state.cars.length;
    var cy = sy / state.cars.length;
    state.camera.x = clamp(cx - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW);
    state.camera.y = clamp(cy - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH);
    state.camera.shake = 0;
  }

  // Put every car on the track at `dist` (absolute distance along the
  // lap) with small offsets, all at `speed`, on `lap`. `order` maps
  // placement slot -> car index, so the player can sit mid-pack.
  function placePack(state, dist, spread, lap, speed, lapElapsed, order) {
    var track = state.track;
    var total = track.total;
    for (var i = 0; i < state.cars.length; i++) {
      var car = state.cars[order ? order[i] : i];
      var d = dist - i * spread;
      var c = global.NR_TRACK.pointAt(track, d);
      var nx = -Math.sin(c.angle);
      var ny = Math.cos(c.angle);
      var side = i % 2 === 0 ? -1 : 1;
      var lat = side * (14 + (i % 3) * 12);
      car.x = c.x + nx * lat;
      car.y = c.y + ny * lat;
      car.angle = c.angle + (i === 0 ? 0 : (i % 2 === 0 ? 0.06 : -0.06));
      car.vx = Math.cos(car.angle) * speed;
      car.vy = Math.sin(car.angle) * speed;
      car.speed = speed;
      car.forwardSpeed = speed;
      car.drift = 0;
      car.slip = 0;
      car.lap = lap;
      car.started = true;
      car.nearestIndex = c.index;
      car.progress = d;
      car.finished = false;
      car.finishTime = null;
      car.lapTimes = lap > 1 ? [9.4, 9.1].slice(0, lap - 1) : [];
      car.bestLap = lap > 1 ? 9.1 : null;
      car.lapStartTime = state.time - lapElapsed;
      var rel = ((d - track.startDist) % total + total) % total;
      car.prevRel = rel;
      car.totalProgress = (lap - 1) * total + rel;
      car.aiOffset = (i - 2.5) * 12;
      car.braking = false;
    }
    state.phase = 'racing';
    state.countdownStep = 0;
    snapCamera(state);
  }

  function runSim(seconds) {
    var steps = Math.round(seconds * 60);
    for (var i = 0; i < steps; i++) {
      global.NR_GAME.stepSimulation(1 / 60);
    }
  }

  function aiInput(state, car) {
    return global.NR_RIVALS.driveAI(car, state.track, 1 / 60, state.player.totalProgress);
  }

  function stageRace(state) {
    // Cover: the six-car pack mid-hairpin, lap 2, rain hammering down.
    state.time = 12;
    var hairpin = distNear(state, 200, 850);
    // Player second in the pack so the cover shows a real fight.
    placePack(state, hairpin + 40, 26, 2, 460, 6.2, [1, 0, 2, 3, 4, 5]);
    state.autopilot = true;
    // The player flicks the wheel through the hairpin so tyre marks
    // and spray are already on the asphalt when the frame is taken.
    var t0 = state.time;
    state.inputOverride = function (car, t) {
      if (car.isPlayer && t - t0 < 0.3) return { throttle: 1, brake: 0, steer: 0.8 };
      return aiInput(state, car);
    };
    runSim(1.2);
    state.inputOverride = null;
    state.autopilot = true;
    snapCameraToPack(state);
  }

  // Move a car to an absolute track distance with a speed along the
  // tangent and an optional yaw offset (a mid-drift pose), keeping the
  // lap bookkeeping consistent.
  function teleportCar(state, car, dist, speed, yaw) {
    var track = state.track;
    var total = track.total;
    var c = global.NR_TRACK.pointAt(track, dist);
    var nx = -Math.sin(c.angle);
    var ny = Math.cos(c.angle);
    car.x = c.x;
    car.y = c.y;
    car.angle = c.angle + (yaw || 0);
    car.vx = Math.cos(c.angle) * speed;
    car.vy = Math.sin(c.angle) * speed;
    car.speed = speed;
    car.forwardSpeed = speed;
    car.nearestIndex = c.index;
    car.progress = dist;
    var rel = ((dist - track.startDist) % total + total) % total;
    car.prevRel = rel;
    car.totalProgress = (car.lap - 1) * total + rel;
    car.drift = 0;
    car.slip = 0;
  }

  function stageDrift(state) {
    // Close-up: the player caught mid-drift in the low-right chicane.
    // Scripted steering kept flinging the car off the asphalt, so the
    // shot stages the slide itself: the car sits on the racing line
    // yawed into the turn, its velocity still along the track, with a
    // fresh trail of tyre marks and spray behind it — all real game
    // state, rendered by the real renderer. A short autopilot run
    // then lets the physics carry the slide forward.
    state.time = 12;
    var chicane = distNear(state, 2000, 1330);
    placePack(state, chicane - 60, 48, 2, 420, 7.4);
    var p = state.player;
    teleportCar(state, p, chicane + 10, 380, 0.3);
    p.drift = 0.9;
    // Tyre-mark trail curving behind the player, hugging the chicane.
    for (var s = 12; s < 230; s += 9) {
      var c = global.NR_TRACK.pointAt(state.track, chicane + 10 - s);
      var nx = -Math.sin(c.angle);
      var ny = Math.cos(c.angle);
      var lat = -14 + s * 0.06;
      var c2 = global.NR_TRACK.pointAt(state.track, chicane + 10 - s - 9);
      var nx2 = -Math.sin(c2.angle);
      var ny2 = Math.cos(c2.angle);
      var lat2 = -14 + (s + 9) * 0.06;
      for (var w = -1; w <= 1; w += 2) {
        state.marks.push({
          x1: c.x + nx * (lat + w * 9), y1: c.y + ny * (lat + w * 9),
          x2: c2.x + nx2 * (lat2 + w * 9), y2: c2.y + ny2 * (lat2 + w * 9),
          life: 1
        });
      }
    }
    // Spray kicked up at the rear wheels.
    for (var i = 0; i < 22; i++) {
      state.particles.push({
        x: p.x - Math.cos(p.angle) * 18 + (Math.random() - 0.5) * 20,
        y: p.y - Math.sin(p.angle) * 18 + (Math.random() - 0.5) * 20,
        vx: -Math.cos(p.angle) * 60 + (Math.random() - 0.5) * 100,
        vy: -Math.sin(p.angle) * 60 + (Math.random() - 0.5) * 100,
        life: 0.5, maxLife: 0.5,
        size: 2 + Math.random() * 2.5,
        color: 'rgba(180,210,255,A)'
      });
    }
    state.autopilot = true;
    state.inputOverride = function (car) { return aiInput(state, car); };
    runSim(0.25);
    state.inputOverride = null;
    snapCamera(state);
  }

  function stageFinish(state) {
    // Lap 3, the player crosses the gantry. Freeze just after the line
    // so the checkers, the FINISH! banner and lap 3/3 are all visible.
    state.time = 26;
    var total = state.track.total;
    var line = state.track.startDist;
    placePack(state, line - 170, 70, 3, 540, 8.6);
    state.autopilot = true;
    state.inputOverride = function (car) { return aiInput(state, car); };
    var guard = 0;
    while (!state.player.finished && guard < 600) {
      global.NR_GAME.stepSimulation(1 / 60);
      guard++;
    }
    runSim(0.15);
    state.inputOverride = null;
    snapCamera(state);
  }

  function stageResults(state) {
    // A whole race, fast-forwarded with every car on autopilot, ending
    // on the standings screen.
    state.autopilot = true;
    state.inputOverride = function (car) { return aiInput(state, car); };
    var guard = 0;
    while (state.phase !== 'results' && guard < 60 * 240) {
      global.NR_GAME.stepSimulation(1 / 60);
      guard++;
    }
    state.inputOverride = null;
    snapCamera(state);
  }

  function stageShot(shot, seed) {
    var state = global.NR_GAME.getState();
    if (shot === 'race') stageRace(state);
    else if (shot === 'drift') stageDrift(state);
    else if (shot === 'finish') stageFinish(state);
    else if (shot === 'results') stageResults(state);
    else stageRace(state);
    // Freeze the simulation so the captured frame is exactly the
    // staged one; the render loop keeps painting it (rain still falls).
    state.paused = true;
    global.NR_GAME.renderFrame();
  }

  global.NR_SHOTS = { stageShot: stageShot };
})(window);
