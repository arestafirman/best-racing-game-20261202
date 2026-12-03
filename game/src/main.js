// Neon Rain — game state machine and main loop.
// Phases: countdown (3-2-1 lights) -> racing -> results. Lap and
// position tracking, camera follow, tyre marks, spray, rain and the
// fixed-step simulation that the staging module fast-forwards.

(function (global) {
  'use strict';

  var CFG = global.NR_CONFIG;
  var clamp = global.NR_PHYSICS.clamp;

  var canvas = null;
  var ctx = null;
  var state = null;
  var rafId = 0;
  var lastTs = 0;

  function makeRain(seed) {
    var rng = global.NR_RNG.makeRng(seed || 7);
    var drops = [];
    for (var i = 0; i < CFG.rainDrops; i++) {
      drops.push({
        x: rng.range(-50, CFG.viewW + 50),
        y: rng.range(-20, CFG.viewH + 20),
        len: rng.range(10, 22),
        speed: rng.range(700, 1100)
      });
    }
    return drops;
  }

  // Pick the start line on the flattest stretch of the lower half of
  // the track: the sample with the least curvature over a window.
  function findStartDist(track) {
    var best = 0;
    var bestScore = Infinity;
    for (var i = 0; i < track.count; i++) {
      var p = track.pts[i];
      if (p[1] < 1050) continue;
      var s = 0;
      for (var k = -12; k <= 12; k++) {
        var idx = ((i + k) % track.count + track.count) % track.count;
        s += Math.abs(track.curv[idx]);
      }
      if (s < bestScore) { bestScore = s; best = i; }
    }
    return track.cum[best];
  }

  function findCrossing2(track) {
    // Second pass through the centre (1300, 850): the sample nearest
    // the centre in the second half of the loop.
    var best = -1;
    var bestD2 = Infinity;
    for (var i = Math.floor(track.count / 2); i < track.count; i++) {
      var dx = track.pts[i][0] - 1300;
      var dy = track.pts[i][1] - 850;
      var d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return best;
  }

  function placeOnGrid(track, cars) {
    var rng = global.NR_RNG.makeRng(99);
    for (var i = 0; i < cars.length; i++) {
      var car = cars[i];
      var row = Math.floor(i / 2);
      var side = i % 2 === 0 ? -1 : 1;
      var dist = track.startDist - 60 - row * 62;
      var c = global.NR_TRACK.pointAt(track, dist);
      var nx = -Math.sin(c.angle);
      var ny = Math.cos(c.angle);
      car.x = c.x + nx * side * 26;
      car.y = c.y + ny * side * 26;
      car.angle = c.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.forwardSpeed = 0;
      car.drift = 0;
      car.slip = 0;
      car.lap = 1;
      car.started = false;
      car.progress = 0;
      car.totalProgress = 0;
      car.nearestIndex = c.index;
      car.prevRel = null;
      car.lapStartTime = 0;
      car.lapTimes = [];
      car.bestLap = null;
      car.finished = false;
      car.finishTime = null;
      car.aiOffset = rng.range(-30, 30);
      car.braking = false;
    }
  }

  function newState(seed) {
    var track = global.NR_TRACK.buildTrack();
    track.startDist = findStartDist(track);
    track.crossingIndex2 = findCrossing2(track);
    var cars = [];
    for (var i = 0; i < global.NR_CARS.length; i++) {
      cars.push(global.NR_CAR.makeCar(global.NR_CARS[i], i));
    }
    placeOnGrid(track, cars);
    global.NR_RENDER.buildCity(track);
    return {
      track: track,
      cars: cars,
      player: cars[0],
      puddles: global.NR_TRACK.puddleWorld(track),
      phase: 'countdown',
      countdownT: 0,
      countdownStep: 3,
      time: 0,
      dt: 0,
      camera: { x: 0, y: 0, shake: 0 },
      marks: [],
      particles: [],
      rain: makeRain(seed),
      standings: [],
      position: 1,
      message: '',
      messageColor: '#fff',
      messageUntil: 0,
      resultsAt: 0,
      paused: false,
      autopilot: false,
      inputOverride: null,
      muted: false,
      seed: seed || 7
    };
  }

  function showMessage(text, color, dur) {
    state.message = text;
    state.messageColor = color || '#fff';
    state.messageUntil = state.time + (dur || 2.2);
  }

  function envFor(car) {
    var near = global.NR_TRACK.nearest(state.track, car.x, car.y, car.nearestIndex);
    var offTrack = near.radial > CFG.trackHalf + 8;
    var inPuddle = false;
    if (!offTrack) {
      for (var i = 0; i < state.puddles.length; i++) {
        var p = state.puddles[i];
        var dx = car.x - p.x;
        var dy = car.y - p.y;
        if (dx * dx + dy * dy < p.r * p.r * 0.81) { inPuddle = true; break; }
      }
    }
    return { near: near, offTrack: offTrack, inPuddle: inPuddle };
  }

  function crossLine(car) {
    var total = state.track.total;
    var rel = (car.progress - state.track.startDist + total) % total;
    if (car.prevRel !== null && car.prevRel > total * 0.85 && rel < total * 0.15) {
      // Crossed the start/finish line going forward.
      if (!car.started) {
        // First crossing: the grid sits behind the line, so this starts
        // lap 1 rather than completing one.
        car.started = true;
        car.lapStartTime = state.time;
      } else {
        var lapTime = state.time - car.lapStartTime;
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lap++;
        car.lapStartTime = state.time;
        if (car.lap > CFG.lapCount) {
          car.finished = true;
          car.finishTime = state.time;
          if (car.isPlayer) {
            showMessage('FINISH!', CFG.neonYellow, 2.5);
            if (global.NR_AUDIO) global.NR_AUDIO.finishChime();
          }
        } else if (car.isPlayer) {
          showMessage(car.lap === CFG.lapCount ? 'FINAL LAP!' : 'LAP ' + car.lap + '/' + CFG.lapCount,
            car.lap === CFG.lapCount ? CFG.neonYellow : '#fff', 2.2);
        }
      }
    }
    car.prevRel = rel;
    car.totalProgress = car.started
      ? (car.lap - 1) * total + rel
      : rel - total;
  }

  function rankCars() {
    var sorted = state.cars.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    return sorted;
  }

  function computeStandings() {
    var sorted = rankCars();
    var winner = sorted[0];
    state.standings = sorted.map(function (car) {
      var gap = 0;
      if (car.finished && winner.finished) gap = car.finishTime - winner.finishTime;
      else if (!car.finished) gap = (state.track.total * CFG.lapCount - car.totalProgress) / 320;
      return { car: car, gap: gap };
    });
    state.position = sorted.indexOf(state.player) + 1;
  }

  function addDriftMarks(car, dt) {
    if (car.drift < 0.3 || Math.abs(car.forwardSpeed) < 200) return;
    var fx = Math.cos(car.angle);
    var fy = Math.sin(car.angle);
    var px = -fy;
    var py = fx;
    var bx = car.x - fx * 16;
    var by = car.y - fy * 16;
    for (var s = -1; s <= 1; s += 2) {
      var wx = bx + px * s * 9;
      var wy = by + py * s * 9;
      var prev = car['markPrev' + s];
      if (prev) {
        state.marks.push({ x1: prev[0], y1: prev[1], x2: wx, y2: wy, life: 1 });
      }
      car['markPrev' + s] = [wx, wy];
    }
    if (state.marks.length > 900) state.marks.splice(0, state.marks.length - 900);
  }

  function addSpray(car) {
    var fx = Math.cos(car.angle);
    var fy = Math.sin(car.angle);
    var bx = car.x - fx * 18;
    var by = car.y - fy * 18;
    var n = car.inPuddle ? 3 : 1;
    for (var i = 0; i < n; i++) {
      if (state.particles.length > 260) return;
      state.particles.push({
        x: bx + (Math.random() - 0.5) * 16,
        y: by + (Math.random() - 0.5) * 16,
        vx: -fx * 60 + (Math.random() - 0.5) * 90,
        vy: -fy * 60 + (Math.random() - 0.5) * 90,
        life: 0.5,
        maxLife: 0.5,
        size: 2 + Math.random() * 2.5,
        color: 'rgba(180,210,255,A)'
      });
    }
  }

  function stepSimulation(dt) {
    state.time += dt;
    state.dt = dt;

    if (state.phase === 'countdown') {
      state.countdownT += dt;
      var step = 3 - Math.floor(state.countdownT / CFG.countdownStep);
      if (step !== state.countdownStep) {
        state.countdownStep = step;
        if (global.NR_AUDIO) global.NR_AUDIO.countdownBeep(Math.max(0, step));
      }
      if (state.countdownT >= CFG.countdownStep * 3) {
        state.phase = 'racing';
        for (var i = 0; i < state.cars.length; i++) state.cars[i].lapStartTime = state.time;
        showMessage('GO!', CFG.neonYellow, 1.2);
      }
      return;
    }

    if (state.phase === 'results') return;

    var playerProgress = state.player.totalProgress;
    for (var c = 0; c < state.cars.length; c++) {
      var car = state.cars[c];
      var input;
      if (state.inputOverride) {
        input = state.inputOverride(car, state.time);
      } else if (car.isPlayer && !state.autopilot) {
        input = global.NR_INPUT.readInput();
      } else {
        input = global.NR_RIVALS.driveAI(car, state.track, dt, playerProgress);
      }
      car.braking = input.brake > 0;
      var env = envFor(car);
      car.nearestIndex = env.near.index;
      car.progress = env.near.dist;
      global.NR_PHYSICS.stepCar(car, input, dt, env);
      if (!car.finished) crossLine(car);
      addDriftMarks(car, dt);
      if ((car.drift > 0.3 || car.inPuddle) && Math.abs(car.forwardSpeed) > 150) addSpray(car);
      if (car.bumped > 0) car.bumped = Math.max(0, car.bumped - dt);
    }
    global.NR_PHYSICS.separateCars(state.cars);
    computeStandings();

    // Marks fade; particles age.
    for (var m = state.marks.length - 1; m >= 0; m--) {
      state.marks[m].life -= dt * 0.12;
      if (state.marks[m].life <= 0) state.marks.splice(m, 1);
    }
    for (var p = state.particles.length - 1; p >= 0; p--) {
      var pt = state.particles[p];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) state.particles.splice(p, 1);
    }

    // Camera follows the player, clamped to the world.
    var p = state.player;
    var tx = clamp(p.x - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW);
    var ty = clamp(p.y - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH);
    state.camera.x += (tx - state.camera.x) * Math.min(1, dt * 5);
    state.camera.y += (ty - state.camera.y) * Math.min(1, dt * 5);
    state.camera.shake = Math.max(0, state.camera.shake - dt * 2.5);
    if (p.bumped > 0) state.camera.shake = Math.max(state.camera.shake, p.bumped);

    if (global.NR_AUDIO) {
      global.NR_AUDIO.update(
        clamp(p.speed / CFG.maxSpeed, 0, 1), p.drift);
    }

    // Player finished: hold a beat, then show results.
    if (state.player.finished && state.phase === 'racing') {
      if (!state.resultsAt) state.resultsAt = state.time + CFG.resultsHold;
      if (state.time >= state.resultsAt) {
        state.phase = 'results';
        computeStandings();
      }
    }
  }

  function renderFrame() {
    global.NR_RENDER.render(ctx, state);
    global.NR_HUD.drawHUD(ctx, state);
  }

  function loop(ts) {
    rafId = global.requestAnimationFrame(loop);
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    if (!state.paused) stepSimulation(dt);
    renderFrame();
  }

  function restart() {
    var seed = state.seed;
    var keepRain = state.rain;
    state = newState(seed);
    state.rain = keepRain;
    state.camera.x = clamp(state.player.x - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW);
    state.camera.y = clamp(state.player.y - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH);
  }

  function init() {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    var params = new URLSearchParams(global.location.search);
    var seed = parseInt(params.get('seed') || '7', 10) || 7;
    state = newState(seed);
    // Centre the camera on the grid before the lights go out.
    state.camera.x = clamp(state.player.x - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW);
    state.camera.y = clamp(state.player.y - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH);

    global.NR_INPUT.initInput({
      onMute: function () {
        state.muted = !state.muted;
        if (global.NR_AUDIO) global.NR_AUDIO.setMuted(state.muted);
      },
      onRestart: function () {
        if (state.phase === 'results') restart();
      },
      onPause: function () {
        if (state.phase === 'racing') state.paused = !state.paused;
      }
    });

    // Staged screenshots run their fast-forward synchronously here, so
    // the first painted frame is already the staged scene.
    if (params.get('shot')) {
      global.NR_SHOTS.stageShot(params.get('shot'), seed);
      renderFrame();
      global.__shotReady = true;
    }

    lastTs = global.performance.now();
    rafId = global.requestAnimationFrame(loop);
  }

  global.NR_GAME = {
    init: init,
    restart: restart,
    getState: function () { return state; },
    stepSimulation: stepSimulation,
    renderFrame: renderFrame
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
