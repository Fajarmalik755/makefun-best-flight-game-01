// main.js — Kestrel Ridge Run: bootstrap, game loop, camera, rendering
// and the state machine (menu / flying / paused / complete / crashed).
// The valley scrolls under a fixed chase camera; the plane stays in frame.
window.KRR = window.KRR || {};

(function () {
  var A = window.KRR.aircraft;
  var T = window.KRR.terrain;
  var M = window.KRR.missions;
  var AU = window.KRR.audio;
  var IN = window.KRR.input;
  var HUD = window.KRR.hud;

  var W = 1280, H = 720;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var input = IN.createInput();
  HUD.initHud();

  var game = {
    state: 'menu',           // menu | flying | paused | complete | crashed
    def: M.MISSION_DEFS[0],
    ms: null,
    plane: A.createAircraft(),
    camX: 0,
    camY: 0,
    t: 0,
    clock: 0,
    gust: 0,
    gustTarget: 0,
    gustTimer: 0,
    lightning: 0,
    rain: [],
    shotMode: null,          // 'cover' | 'takeoff' | 'rings' | 'landing'
    shotAutopilot: false,
    crashTimer: 0
  };

  // Storm rain streaks (screen space).
  for (var ri = 0; ri < 130; ri++) {
    game.rain.push({ x: Math.random() * W, y: Math.random() * H, l: 14 + Math.random() * 14, v: 520 + Math.random() * 260 });
  }

  function startMission(defId) {
    var def = null;
    for (var i = 0; i < M.MISSION_DEFS.length; i++) if (M.MISSION_DEFS[i].id === defId) def = M.MISSION_DEFS[i];
    if (!def) def = M.MISSION_DEFS[0];
    game.def = def;
    game.ms = M.createMissionState(def);
    game.plane = A.createAircraft();
    game.plane.x = 560;
    game.plane.y = 0;
    game.plane.fuel = def.fuelStart;
    game.plane.gearDown = true;
    game.camX = 140;
    game.camY = 0;
    game.gust = 0; game.gustTarget = 0; game.lightning = 0;
    game.state = 'flying';
    HUD.hideOverlay();
    AU.initAudio();
    AU.clickSound();
  }

  function toMenu() {
    game.state = 'menu';
    game.ms = M.createMissionState(M.MISSION_DEFS[0]);
    game.plane = A.createAircraft();
    game.plane.x = 560;
    game.camX = 140; game.camY = 0;
    HUD.showOverlay(HUD.menuScreen());
    wireOverlay();
  }

  function endMissionComplete() {
    game.state = 'complete';
    var rating = M.ratingFor(game.ms.score, game.def);
    HUD.showOverlay(HUD.completeScreen(game.ms, rating, { fuel: game.plane.fuel, damage: game.plane.damage }));
    AU.successJingle();
    wireOverlay();
  }

  function endCrash(reason) {
    game.state = 'crashed';
    game.crashTimer = 0;
    HUD.showOverlay(HUD.crashScreen(reason));
    AU.crashSound();
    wireOverlay();
  }

  function wireOverlay() {
    var card = document.getElementById('overlayCard');
    if (!card) return;
    var missionBtns = card.querySelectorAll('[data-mission]');
    for (var i = 0; i < missionBtns.length; i++) {
      missionBtns[i].addEventListener('click', function (e) {
        startMission(e.currentTarget.getAttribute('data-mission'));
      });
    }
    var actionBtns = card.querySelectorAll('[data-action]');
    for (var j = 0; j < actionBtns.length; j++) {
      actionBtns[j].addEventListener('click', function (e) {
        var act = e.currentTarget.getAttribute('data-action');
        AU.clickSound();
        if (act === 'resume') { game.state = 'flying'; HUD.hideOverlay(); }
        else if (act === 'restart' || act === 'retry') startMission(game.def.id);
        else if (act === 'menu') toMenu();
        else if (act === 'next') {
          var idx = 0;
          for (var k = 0; k < M.MISSION_DEFS.length; k++) if (M.MISSION_DEFS[k].id === game.def.id) idx = k;
          startMission(M.MISSION_DEFS[(idx + 1) % M.MISSION_DEFS.length].id);
        }
      });
    }
  }

  input.callbacks.onPause = function () {
    if (game.state === 'flying') {
      game.state = 'paused';
      HUD.showOverlay(HUD.pauseScreen(game.def.name));
      wireOverlay();
    } else if (game.state === 'paused') {
      game.state = 'flying';
      HUD.hideOverlay();
    }
  };
  input.callbacks.onRestart = function () {
    if (game.state === 'flying' || game.state === 'paused' || game.state === 'crashed' || game.state === 'complete') {
      startMission(game.def.id);
    }
  };
  input.callbacks.onMute = function () {
    AU.setMuted(!AU.isMuted());
    var b = document.getElementById('btnMute');
    if (b) b.textContent = AU.isMuted() ? 'SOUND OFF' : 'SOUND ON';
  };
  input.callbacks.onAnyKey = function () { AU.initAudio(); };

  // ---------- screenshot staging (?shot=cover|takeoff|rings|landing) ----------
  // Places the plane mid-flight at a readable moment and holds it there
  // with a gentle autopilot. The game still runs live: physics, HUD and
  // terrain all update; only the pilot's hands are steadied.
  function applyShot(shot) {
    game.shotMode = shot;
    game.shotAutopilot = true;
    if (shot === 'takeoff') {
      startMission('rings');
      game.plane.x = 450; game.plane.y = 0; game.plane.speed = 40;
      game.plane.throttle = 1; game.plane.pitch = 4; game.plane.gearDown = true;
    } else if (shot === 'landing') {
      startMission('landing');
      game.plane.x = 9600; game.plane.y = 80; game.plane.speed = 74;
      game.plane.throttle = 0.45; game.plane.pitch = -3; game.plane.airborne = true;
      game.plane.gearDown = true;
    } else if (shot === 'rings') {
      startMission('rings');
      game.plane.x = 5450; game.plane.y = 210; game.plane.speed = 98;
      game.plane.throttle = 0.7; game.plane.pitch = 0; game.plane.airborne = true;
      game.ms.ringsPassed = 4;
      for (var i = 0; i < 4; i++) game.ms.rings[i].passed = true;
      game.ms.score = 2000;
    } else { // cover
      startMission('rings');
      game.plane.x = 2950; game.plane.y = 200; game.plane.speed = 98;
      game.plane.throttle = 0.7; game.plane.pitch = 0; game.plane.airborne = true;
      game.ms.ringsPassed = 2;
      game.ms.rings[0].passed = true; game.ms.rings[1].passed = true;
      game.ms.score = 1000;
    }
    game.camX = game.plane.x - 420;
    game.camY = Math.max(-160, game.plane.y - 420);
  }

  // Gentle autopilot used only for screenshots: steer the pitch toward a
  // target altitude with proportional control and hold cruise speed, so
  // the plane stays level and framed instead of porpoising.
  function shotAutopilotInput() {
    var inp = { pitchUp: false, pitchDown: false, throttleUp: false, throttleDown: false, boost: false, brake: false };
    var ring = M.nextRing(game.ms);
    var targetY = ring ? ring.y : 240;
    if (game.shotMode === 'landing') targetY = 30 + (10275 - game.plane.x) * 0.07;
    if (game.shotMode === 'takeoff') targetY = 26;
    var dy = targetY - game.plane.y;
    var desiredPitch = Math.max(-15, Math.min(15, dy * 0.10));
    if (game.plane.pitch < desiredPitch - 2) inp.pitchUp = true;
    else if (game.plane.pitch > desiredPitch + 2) inp.pitchDown = true;
    var targetSpeed = game.shotMode === 'landing' ? 76 : 98;
    if (game.plane.speed < targetSpeed - 4) inp.throttleUp = true;
    if (game.plane.speed > targetSpeed + 6) inp.throttleDown = true;
    return inp;
  }

  // ---------- update ----------
  function update(dt) {
    game.clock += dt;
    if (game.state !== 'flying') return;
    game.t += dt;

    // storm gusts: a slowly wandering push on speed + pitch
    if (game.def.weather === 'storm') {
      game.gustTimer -= dt;
      if (game.gustTimer <= 0) {
        game.gustTarget = (Math.random() * 2 - 1) * 14;
        game.gustTimer = 1.2 + Math.random() * 1.6;
        if (Math.random() < 0.25) game.lightning = 0.14;
      }
      game.gust += (game.gustTarget - game.gust) * dt * 1.4;
    }
    if (game.lightning > 0) game.lightning -= dt;

    var inp = game.shotAutopilot ? shotAutopilotInput() : input.read();
    if (game.def.weather === 'storm') {
      // gusts shove the nose around: the pilot has to keep correcting
      game.plane.pitch += game.gust * 0.12 * dt;
    }
    var ev = A.stepAircraft(game.plane, inp, dt, T);
    AU.setEngine(game.plane.throttle, game.plane.speed, game.plane.airborne);

    if (ev === 'landed') {
      var landEvents = M.onLanded(game.ms, game.plane);
      if (landEvents.indexOf('complete') !== -1) { endMissionComplete(); return; }
      AU.landingChime();
    }
    if (ev === 'crashed') {
      endCrash(crashReason());
      return;
    }

    var events = M.updateMission(game.ms, game.plane, dt);
    for (var i = 0; i < events.length; i++) {
      if (events[i] === 'ring') { AU.ringChime(); game.ms.score += 0; }
      else if (events[i] === 'pickup') AU.pickupBlip();
      else if (events[i] === 'complete') { endMissionComplete(); return; }
      else if (events[i] === 'timeout' || events[i] === 'fuelout') {
        endCrash(game.ms.endReason);
        return;
      }
    }
    if (game.plane.damage >= 100) { endCrash('The airframe gave up — damage 100%.'); return; }
    if (game.plane.x >= T.WORLD_END - 80) {
      endCrash('You flew off the end of the valley.');
      return;
    }

    // camera follows the plane, smoothly; the plane sits in the upper
    // half of the frame so the ground and runway stay visible below it.
    var targetCamX = game.plane.x - 420;
    var targetCamY = Math.max(-160, Math.min(620, game.plane.y - 420));
    game.camX += (targetCamX - game.camX) * Math.min(1, dt * 4);
    game.camY += (targetCamY - game.camY) * Math.min(1, dt * 2.2);
  }

  function crashReason() {
    var p = game.plane;
    if (p.fuel <= 0) return 'Out of fuel — the Kestrel glided into the hillside.';
    if (T.isOnRunway(p.x)) return 'Hard landing on the runway — the gear folded.';
    return 'Terrain strike at ' + Math.round(p.speed * 3.6) + ' km/h. The valley wins this one.';
  }

  // ---------- render ----------
  function render() {
    var pal = M.PALETTES[game.def ? game.def.palette : 'day'];
    var cam = { x: game.camX, y: game.camY };

    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(1, pal.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // sun (low and warm at dusk, pale in the storm)
    var sunX = 1060 - cam.x * 0.05, sunY = game.def && game.def.palette === 'dusk' ? 430 : 120;
    ctx.fillStyle = pal.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, game.def && game.def.palette === 'dusk' ? 46 : 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,176,.25)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 70, 0, Math.PI * 2); ctx.fill();

    T.drawTerrain(ctx, cam, pal, game.clock, game.def && game.def.weather === 'storm');

    // rings + fuel drums
    if (game.ms) {
      var next = M.nextRing(game.ms);
      for (var i = 0; i < game.ms.rings.length; i++) {
        var rg = game.ms.rings[i];
        T.drawRing(ctx, rg, cam, next === rg, rg.passed, game.clock);
      }
      for (var j = 0; j < game.ms.pickups.length; j++) {
        T.drawFuelPickup(ctx, game.ms.pickups[j], cam, game.clock);
      }
    }

    // plane shadow on the ground
    var groundY = 720 - (T.terrainHeight(game.plane.x) - cam.y);
    var planeSX = 420, planeSY = 720 - (game.plane.y - cam.y);
    var hAbove = Math.max(0, groundY - planeSY);
    if (hAbove < 260) {
      ctx.fillStyle = 'rgba(0,0,0,' + (0.28 * (1 - hAbove / 260)) + ')';
      ctx.beginPath();
      ctx.ellipse(planeSX, groundY - 4, 34, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // plane
    A.drawAircraft(ctx, planeSX, planeSY, game.plane, game.clock);

    // storm rain + lightning
    if (game.def && game.def.weather === 'storm') {
      ctx.strokeStyle = 'rgba(200,215,230,.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (var r = 0; r < game.rain.length; r++) {
        var drop = game.rain[r];
        drop.y += drop.v * 0.016;
        drop.x -= drop.v * 0.16 * 0.016 * 10;
        if (drop.y > H) { drop.y = -20; drop.x = Math.random() * (W + 100); }
        if (drop.x < -20) drop.x = W + 10;
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - 4, drop.y + drop.l);
      }
      ctx.stroke();
      if (game.lightning > 0) {
        ctx.fillStyle = 'rgba(255,255,230,' + (game.lightning * 2.2) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }

    // next-ring direction arrow at the screen edge
    if (game.ms && game.state === 'flying') {
      var nr = M.nextRing(game.ms);
      if (nr) {
        var rx = nr.x - cam.x;
        if (rx > W - 60) {
          ctx.fillStyle = '#ffd166';
          ctx.font = 'bold 15px sans-serif';
          ctx.fillText('RING ' + nr.n + '  ▶', W - 170, 200);
        }
      }
    }

    HUD.drawMinimap(ctx, game.plane, game.ms, cam);
    HUD.updateHud(game.plane, game.ms, game.state);
  }

  // ---------- main loop ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // ---------- boot ----------
  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  if (shot === 'cover' || shot === 'takeoff' || shot === 'rings' || shot === 'landing') {
    applyShot(shot);
  } else {
    toMenu();
  }
  requestAnimationFrame(frame);

  // expose a tiny handle for automated play-testing
  window.KRR.game = game;
  window.KRR.startMission = startMission;
})();
