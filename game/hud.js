// hud.js — the cockpit instruments: the DOM readouts, the artificial
// horizon gauge, the valley minimap, and the overlay screens (menu,
// pause, mission complete, crash). All numbers come from the live game.
window.KRR = window.KRR || {};

(function () {
  var el = {};
  var horizonCtx = null;

  function initHud() {
    var ids = ['hudMission', 'hudObjective', 'hudProgress', 'hudAlt', 'hudSpeed',
      'hudHdg', 'hudVs', 'hudThr', 'hudScore', 'hudFuelTxt', 'hudDmgTxt',
      'hudThrTxt', 'fuelBar', 'dmgBar', 'thrBar', 'warn', 'overlay', 'overlayCard', 'btnMute'];
    for (var i = 0; i < ids.length; i++) el[ids[i]] = document.getElementById(ids[i]);
    var hc = document.getElementById('horizon');
    if (hc) horizonCtx = hc.getContext('2d');
  }

  function setText(node, txt) { if (node && node.textContent !== txt) node.textContent = txt; }

  function updateHud(plane, ms, gameState) {
    if (!el.hudAlt) return;
    var speedKmh = Math.round(plane.speed * 3.6);
    var hdg = 90 + Math.round(plane.pitch);
    if (hdg < 0) hdg += 360;
    setText(el.hudAlt, String(Math.max(0, Math.round(plane.y))));
    setText(el.hudSpeed, String(speedKmh));
    setText(el.hudHdg, String(hdg).padStart(3, '0'));
    setText(el.hudVs, (plane.vs >= 0 ? '+' : '') + plane.vs.toFixed(1));
    setText(el.hudThr, String(Math.round(plane.throttle * 100)));
    setText(el.hudScore, String(ms ? ms.score : 0));
    setText(el.hudFuelTxt, Math.round(plane.fuel) + '%');
    setText(el.hudDmgTxt, Math.round(plane.damage) + '%');
    setText(el.hudThrTxt, Math.round(plane.throttle * 100) + '%');
    if (el.fuelBar) {
      el.fuelBar.style.width = plane.fuel + '%';
      el.fuelBar.className = plane.fuel < 25 ? 'low' : '';
    }
    if (el.dmgBar) el.dmgBar.style.width = plane.damage + '%';
    if (el.thrBar) el.thrBar.style.width = (plane.throttle * 100) + '%';
    if (ms) {
      setText(el.hudMission, ms.def.name.toUpperCase());
      setText(el.hudObjective, ms.def.objective);
      var prog = ms.def.id === 'landing'
        ? (ms.done ? 'Landed on Ridge Field' : 'Distance to Ridge Field: ' + Math.max(0, Math.round(10275 - plane.x)) + ' m')
        : 'Rings ' + ms.ringsPassed + ' / ' + ms.rings.length
          + (ms.ringsMissed > 0 ? '  ·  missed ' + ms.ringsMissed : '')
          + (ms.def.timeLimit > 0 ? '   ·   Time left ' + Math.ceil(ms.timeLeft) + ' s' : '');
      setText(el.hudProgress, prog);
    }
    // pull-up warning: sinking fast close to the ground
    var warn = plane.airborne && plane.y < 90 && plane.vs < -6;
    if (el.warn) el.warn.style.display = warn ? 'block' : 'none';
    drawHorizon(plane);
  }

  function drawHorizon(plane) {
    if (!horizonCtx) return;
    var c = horizonCtx, W = 120, H = 120, cx = 60, cy = 60, r = 56;
    c.save();
    c.clearRect(0, 0, W, H);
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
    // sky / ground halves, shifted by pitch
    var pitchPx = Math.max(-40, Math.min(40, plane.pitch * 0.9));
    c.fillStyle = '#4f9fd8';
    c.fillRect(0, 0, W, cy - pitchPx);
    c.fillStyle = '#8a6f3f';
    c.fillRect(0, cy - pitchPx, W, H);
    // horizon line
    c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, cy - pitchPx); c.lineTo(W, cy - pitchPx); c.stroke();
    // pitch ladder
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1;
    for (var p = -30; p <= 30; p += 15) {
      if (p === 0) continue;
      var y = cy - pitchPx - p * 0.9;
      c.beginPath(); c.moveTo(cx - 16, y); c.lineTo(cx + 16, y); c.stroke();
    }
    c.restore();
    // fixed aircraft symbol
    c.strokeStyle = '#ffd166'; c.lineWidth = 3;
    c.beginPath();
    c.moveTo(cx - 22, cy); c.lineTo(cx - 6, cy); c.moveTo(cx + 6, cy); c.lineTo(cx + 22, cy);
    c.moveTo(cx, cy - 4); c.lineTo(cx, cy + 4);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  }

  // Valley minimap, drawn on the main canvas bottom-right.
  function drawMinimap(ctx, plane, ms, cam) {
    var mw = 260, mh = 54, mx = 1280 - mw - 16, my = 720 - mh - 16;
    ctx.save();
    ctx.fillStyle = 'rgba(8,22,34,.72)';
    ctx.strokeStyle = 'rgba(140,200,240,.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 8); ctx.fill(); ctx.stroke();
    var T = window.KRR.terrain;
    var X0 = 0, X1 = T.WORLD_END;
    function px(x) { return mx + 8 + (x - X0) / (X1 - X0) * (mw - 16); }
    function py(y) { return my + mh - 8 - Math.min(1, y / 500) * (mh - 16); }
    // ground profile
    ctx.strokeStyle = '#9fd08a'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var x = 0; x <= X1; x += 200) {
      var sx = px(x), sy = py(T.terrainHeight(x));
      if (x === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    // runways
    ctx.fillStyle = '#e8f2fb';
    for (var r = 0; r < T.RUNWAYS.length; r++) {
      ctx.fillRect(px(T.RUNWAYS[r].x0), my + mh - 12, Math.max(3, px(T.RUNWAYS[r].x1) - px(T.RUNWAYS[r].x0)), 3);
    }
    // rings
    if (ms) {
      for (var i = 0; i < ms.rings.length; i++) {
        var rg = ms.rings[i];
        ctx.fillStyle = rg.passed ? '#69db7c' : '#ffd166';
        ctx.beginPath(); ctx.arc(px(rg.x), py(rg.y), rg.passed ? 2.5 : 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    // plane
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(px(plane.x), py(plane.y), 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px(plane.x), py(plane.y), 7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#9fc6e8';
    ctx.font = '10px sans-serif';
    ctx.fillText('AWAN VALLEY', mx + 8, my + 11);
    ctx.restore();
  }

  function showOverlay(html) {
    if (!el.overlay || !el.overlayCard) return;
    el.overlayCard.innerHTML = html;
    el.overlay.classList.remove('hidden');
  }
  function hideOverlay() {
    if (el.overlay) el.overlay.classList.add('hidden');
  }

  function menuScreen() {
    var M = window.KRR.missions.MISSION_DEFS;
    var cards = M.map(function (d) {
      return '<button class="missionBtn" data-mission="' + d.id + '">'
        + '<div class="t">' + d.name + '</div>'
        + '<div class="d">' + d.briefing + '</div></button>';
    }).join('');
    return '<h1>KESTREL RIDGE RUN</h1>'
      + '<div class="sub">Fly the Kestrel K-7 over Awan Valley — three sorties, one valley, no second chances on fuel.</div>'
      + '<p>Take off from Awan Valley Intl, thread the rings, and bring her home in one piece. Watch your fuel, mind the stall, and land like you mean it.</p>'
      + '<div class="missions">' + cards + '</div>'
      + '<div class="keys"><b>↑ / W</b> pitch up &nbsp; <b>↓ / S</b> pitch down &nbsp; <b>→ / D</b> throttle up &nbsp; <b>← / A</b> throttle down<br>'
      + '<b>Shift</b> boost &nbsp; <b>Space</b> airbrake &nbsp; <b>P</b> pause &nbsp; <b>R</b> restart &nbsp; <b>M</b> mute &nbsp; · &nbsp; mouse works on every button</div>';
  }

  function pauseScreen(defName) {
    return '<h2>PAUSED</h2><p>' + defName + ' is holding short. The valley waits.</p>'
      + '<button class="btn" data-action="resume">RESUME</button> '
      + '<button class="btn ghost" data-action="restart">RESTART MISSION</button> '
      + '<button class="btn ghost" data-action="menu">CHANGE MISSION</button>';
  }

  function completeScreen(ms, rating, stats) {
    stats = stats || { fuel: 0, damage: 0 };
    return '<h2>MISSION COMPLETE</h2>'
      + '<div class="rating">' + rating + '</div>'
      + '<div class="bigscore">' + ms.score + ' pts</div>'
      + '<p>' + ms.endReason + ' Time ' + Math.round(ms.time) + ' s · Fuel left ' + Math.round(stats.fuel) + '%</p>'
      + '<p>Rings ' + ms.ringsPassed + ' / ' + ms.rings.length + ' · Damage ' + Math.round(stats.damage) + '%</p>'
      + '<button class="btn" data-action="next">NEXT MISSION</button> '
      + '<button class="btn ghost" data-action="retry">FLY AGAIN</button> '
      + '<button class="btn ghost" data-action="menu">MISSION MENU</button>';
  }

  function crashScreen(reason) {
    return '<h2>KESTREL DOWN</h2>'
      + '<p>' + reason + '</p>'
      + '<p>The Kestrel K-7 is a write-off, but the valley still has rings to fly. Walk it off, pilot.</p>'
      + '<button class="btn" data-action="retry">TRY AGAIN</button> '
      + '<button class="btn ghost" data-action="menu">MISSION MENU</button>';
  }

  window.KRR.hud = {
    initHud: initHud,
    updateHud: updateHud,
    drawMinimap: drawMinimap,
    showOverlay: showOverlay,
    hideOverlay: hideOverlay,
    menuScreen: menuScreen,
    pauseScreen: pauseScreen,
    completeScreen: completeScreen,
    crashScreen: crashScreen
  };
})();
