// Neon Rain — synthetic WebAudio: engine hum, skid hiss, beeps.
// Everything is generated with oscillators and filtered noise; there
// are no audio files. Audio only starts after a user gesture, so staged
// screenshots stay silent.

(function (global) {
  'use strict';

  var ctx = null;
  var engineOsc = null;
  var engineOsc2 = null;
  var engineGain = null;
  var skidSrc = null;
  var skidGain = null;
  var skidFilter = null;
  var muted = false;
  var started = false;

  function ensure() {
    if (ctx) return true;
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 28;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      engineOsc.connect(lp);
      engineOsc2.connect(lp);
      lp.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();

      // Skid: looped white noise through a band-pass.
      var len = ctx.sampleRate * 1;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidFilter.Q.value = 1.2;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      started = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
  }

  // Called every frame with the player's speed (0..max) and drift amount.
  function update(speedNorm, drift) {
    if (!started || !ctx || muted) return;
    var t = ctx.currentTime;
    var freq = 52 + speedNorm * 165 + drift * 30;
    engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    engineOsc2.frequency.setTargetAtTime(freq * 0.5, t, 0.06);
    engineGain.gain.setTargetAtTime(0.05 + speedNorm * 0.05, t, 0.1);
    skidGain.gain.setTargetAtTime(drift > 0.25 ? 0.05 + drift * 0.06 : 0, t, 0.08);
  }

  function beep(freq, dur, when) {
    if (!ensure() || muted) return;
    try {
      var t = ctx.currentTime + (when || 0);
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch (e) {}
  }

  function countdownBeep(step) {
    // step 3,2,1 low; 0 (GO) high and longer.
    if (step === 0) beep(880, 0.5);
    else beep(440, 0.18);
  }

  function finishChime() {
    beep(523, 0.22, 0);
    beep(659, 0.22, 0.2);
    beep(784, 0.4, 0.4);
  }

  function setMuted(m) {
    muted = m;
    if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    if (skidGain && ctx) skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }

  global.NR_AUDIO = {
    unlock: unlock,
    update: update,
    countdownBeep: countdownBeep,
    finishChime: finishChime,
    setMuted: setMuted,
    isMuted: function () { return muted; }
  };
})(window);
