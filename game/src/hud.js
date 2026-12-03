// Neon Rain — HUD, minimap, countdown lights and results screen.
// The HUD lives in the top bar only, so the road stays clean; the
// minimap sits bottom-right and the results panel covers the centre.

(function (global) {
  'use strict';

  var CFG = global.NR_CONFIG;

  function fmtTime(sec) {
    if (sec === null || sec === undefined || !isFinite(sec)) return '--:--.-';
    var m = Math.floor(sec / 60);
    var s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  function kmh(speedPx) {
    return Math.round(speedPx * 0.32);
  }

  function ordinal(n) {
    if (n === 1) return '1st';
    if (n === 2) return '2nd';
    if (n === 3) return '3rd';
    return n + 'th';
  }

  function drawTopBar(ctx, state) {
    var p = state.player;
    ctx.save();
    // Bar.
    ctx.fillStyle = 'rgba(8,9,14,0.82)';
    ctx.fillRect(0, 0, CFG.viewW, 66);
    ctx.fillStyle = CFG.neonPink;
    ctx.fillRect(0, 66, CFG.viewW, 2);

    // Left: lap + track name.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('LAP ' + Math.min(p.lap, CFG.lapCount) + '/' + CFG.lapCount, 18, 38);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '12px monospace';
    ctx.fillText('MERIDIAN RING — NIGHT LOOP', 18, 58);

    // Centre: position.
    ctx.textAlign = 'center';
    ctx.fillStyle = CFG.neonYellow;
    ctx.font = 'bold 34px monospace';
    ctx.fillText(ordinal(state.position) + ' / 6', CFG.viewW / 2, 40);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '12px monospace';
    ctx.fillText('POSITION', CFG.viewW / 2, 58);

    // Right: speed + best lap.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px monospace';
    ctx.fillText(String(kmh(p.speed)), CFG.viewW - 90, 42);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '13px monospace';
    ctx.fillText('km/h', CFG.viewW - 18, 42);
    ctx.textAlign = 'right';
    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('BEST  ' + fmtTime(p.bestLap), CFG.viewW - 18, 58);

    ctx.restore();
  }

  function drawMinimap(ctx, state) {
    var track = state.track;
    var mw = 236;
    var mh = 156;
    var mx = CFG.viewW - mw - 16;
    var my = CFG.viewH - mh - 16;
    var sx = mw / CFG.worldW;
    var sy = mh / CFG.worldH;
    ctx.save();
    ctx.fillStyle = 'rgba(8,9,14,0.78)';
    ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
    ctx.strokeStyle = 'rgba(255,46,136,0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx - 6.5, my - 6.5, mw + 12, mh + 12);

    ctx.beginPath();
    var pts = track.pts;
    ctx.moveTo(mx + pts[0][0] * sx, my + pts[0][1] * sy);
    for (var i = 4; i < pts.length; i += 4) {
      ctx.lineTo(mx + pts[i][0] * sx, my + pts[i][1] * sy);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Start line tick.
    var s = global.NR_TRACK.pointAt(track, track.startDist);
    ctx.fillStyle = '#fff';
    ctx.fillRect(mx + s.x * sx - 3, my + s.y * sy - 3, 6, 6);

    // Cars.
    for (var c = 0; c < state.cars.length; c++) {
      var car = state.cars[c];
      ctx.fillStyle = car.isPlayer ? CFG.neonYellow : '#fff';
      ctx.beginPath();
      ctx.arc(mx + car.x * sx, my + car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCountdown(ctx, state) {
    if (state.phase !== 'countdown') return;
    var step = state.countdownStep; // 3, 2, 1, 0=GO
    var cx = CFG.viewW / 2;
    var cy = CFG.viewH / 2 - 60;
    ctx.save();
    // Three lights.
    for (var i = 0; i < 3; i++) {
      var lit = step <= 3 - i;
      var gx = cx - 90 + i * 90;
      ctx.beginPath();
      ctx.arc(gx, cy, 34, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ff2e2e' : 'rgba(60,20,20,0.9)';
      ctx.shadowColor = lit ? '#ff2e2e' : 'transparent';
      ctx.shadowBlur = lit ? 30 : 0;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    var label = step > 0 ? String(step) : 'GO!';
    ctx.fillText(label, cx, cy + 110);
    ctx.restore();
  }

  function drawMessage(ctx, state) {
    if (!state.message || state.messageUntil < state.time) return;
    ctx.save();
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    var alpha = Math.min(1, (state.messageUntil - state.time) / 0.4);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = state.messageColor || '#fff';
    ctx.fillText(state.message, CFG.viewW / 2, 116);
    ctx.restore();
  }

  function drawLapTime(ctx, state) {
    // Current lap timer, bottom-left.
    var p = state.player;
    if (state.phase !== 'racing' || p.finished) return;
    ctx.save();
    ctx.fillStyle = 'rgba(8,9,14,0.7)';
    ctx.fillRect(16, CFG.viewH - 52, 210, 36);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('LAP ' + fmtTime(state.time - p.lapStartTime), 28, CFG.viewH - 28);
    ctx.restore();
  }

  function drawResults(ctx, state) {
    var p = state.player;
    ctx.save();
    ctx.fillStyle = 'rgba(4,5,9,0.82)';
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);

    ctx.textAlign = 'center';
    ctx.fillStyle = CFG.neonYellow;
    ctx.font = 'bold 46px monospace';
    var title = state.position === 1 ? 'YOU WIN — MERIDIAN RING' : 'RACE COMPLETE';
    ctx.fillText(title, CFG.viewW / 2, 130);

    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '16px monospace';
    ctx.fillText('3 LAPS  •  NIGHT LOOP  •  RAIN', CFG.viewW / 2, 164);

    // Standings table.
    var rows = state.standings;
    var tableX = CFG.viewW / 2 - 300;
    var tableY = 210;
    var rowH = 44;
    ctx.font = 'bold 20px monospace';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var y = tableY + i * rowH;
      var isPlayer = r.car.isPlayer;
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255,210,62,0.16)';
        ctx.fillRect(tableX - 16, y - 28, 632, rowH);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = isPlayer ? CFG.neonYellow : '#fff';
      ctx.fillText(ordinal(i + 1), tableX, y);
      ctx.fillStyle = r.car.color;
      ctx.fillRect(tableX + 70, y - 16, 18, 18);
      ctx.fillStyle = '#fff';
      ctx.fillText(r.car.name, tableX + 104, y);
      ctx.textAlign = 'right';
      var timeText = r.car.finished ? fmtTime(r.car.finishTime) : fmtTime(r.car.totalProgress / 400) + '  (DNF)';
      ctx.fillText(r.car.finished ? fmtTime(r.car.finishTime) : '+' + fmtTime(r.gap || 0), tableX + 600, y);
    }

    // Best lap + total.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('YOUR BEST LAP  ' + fmtTime(p.bestLap) + '    •    TOTAL  ' + fmtTime(p.finishTime),
      CFG.viewW / 2, tableY + rows.length * rowH + 40);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '16px monospace';
    ctx.fillText('Press R to race again', CFG.viewW / 2, tableY + rows.length * rowH + 76);
    ctx.restore();
  }

  function drawHUD(ctx, state) {
    if (state.phase === 'results') {
      drawResults(ctx, state);
      return;
    }
    drawTopBar(ctx, state);
    drawMinimap(ctx, state);
    drawLapTime(ctx, state);
    drawCountdown(ctx, state);
    drawMessage(ctx, state);
    if (global.NR_AUDIO && global.NR_AUDIO.isMuted && global.NR_AUDIO.isMuted()) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('MUTED (M)', 16, CFG.viewH - 64);
      ctx.restore();
    }
  }

  global.NR_HUD = {
    drawHUD: drawHUD,
    fmtTime: fmtTime,
    kmh: kmh,
    ordinal: ordinal
  };
})(window);
