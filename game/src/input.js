// Neon Rain — keyboard input.
// Arrows / WASD drive. M mutes, R restarts a finished race, P pauses.
// The game never waits on a key: it opens straight into the countdown.

(function (global) {
  'use strict';

  var keys = {};

  function isDown(code) { return !!keys[code]; }

  function readInput() {
    var up = isDown('ArrowUp') || isDown('KeyW');
    var down = isDown('ArrowDown') || isDown('KeyS');
    var left = isDown('ArrowLeft') || isDown('KeyA');
    var right = isDown('ArrowRight') || isDown('KeyD');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      anyKey: up || down || left || right
    };
  }

  function initInput(callbacks) {
    global.addEventListener('keydown', function (e) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) {
        e.preventDefault();
      }
      if (e.repeat) return;
      keys[e.code] = true;
      if (callbacks) {
        if (e.code === 'KeyM' && callbacks.onMute) callbacks.onMute();
        if (e.code === 'KeyR' && callbacks.onRestart) callbacks.onRestart();
        if (e.code === 'KeyP' && callbacks.onPause) callbacks.onPause();
      }
      if (global.NR_AUDIO) global.NR_AUDIO.unlock();
    });
    global.addEventListener('keyup', function (e) {
      keys[e.code] = false;
    });
    global.addEventListener('blur', function () {
      keys = {};
    });
  }

  global.NR_INPUT = { initInput: initInput, readInput: readInput };
})(window);
