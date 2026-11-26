// aircraft.js — the Kestrel K-7: flight model and drawing.
// Side-view arcade physics: speed follows throttle, pitch steers the
// velocity vector, lift fades below stall speed and the nose drops.
window.KRR = window.KRR || {};

(function () {
  var DEG = Math.PI / 180;

  var PHYS = {
    maxSpeed: 150,        // m/s at full throttle
    boostSpeed: 188,      // m/s with boost
    accel: 26,            // m/s^2 toward target speed
    brakeAccel: 46,       // m/s^2 with airbrake
    stallSpeed: 52,       // m/s: below this lift fades
    sinkRate: 26,         // m/s sink when fully stalled
    pitchRate: 52,        // deg/s of pitch authority
    maxPitch: 55,         // deg nose up / down
    gravityTrim: 0,       // kept for tuning notes
    fuelBurnBase: 0.16,   // %/s at idle
    fuelBurnFull: 0.52,   // %/s extra at full throttle
    fuelBurnBoost: 0.85,  // %/s extra while boosting
    crashSink: 7.5,       // m/s vertical speed that breaks the gear
    crashSpeed: 96,       // m/s ground speed that breaks the gear
    crashPitch: 11        // deg of pitch the gear tolerates
  };

  function createAircraft() {
    return {
      x: 420,            // metres along the valley
      y: 0,              // altitude above the valley floor, metres
      speed: 0,          // m/s along the heading
      pitch: 0,          // deg, + nose up
      throttle: 0,       // 0..1
      boost: false,
      brake: false,
      gearDown: true,
      fuel: 100,
      damage: 0,
      airborne: false,
      propAngle: 0,
      bankWobble: 0,
      vs: 0              // vertical speed m/s (for HUD + landing checks)
    };
  }

  // One physics step. `input` is {pitchUp, pitchDown, throttleUp,
  // throttleDown, boost, brake} (booleans). `world` gives
  // terrainHeight(x) and isOnRunway(x). Returns an event string or ''.
  function stepAircraft(p, input, dt, world) {
    var event = '';

    // --- throttle ---
    if (input.throttleUp) p.throttle = Math.min(1, p.throttle + dt * 0.55);
    if (input.throttleDown) p.throttle = Math.max(0, p.throttle - dt * 0.7);
    p.boost = !!input.boost && p.throttle > 0.85 && p.fuel > 0;
    p.brake = !!input.brake;

    // --- speed follows throttle ---
    var target = p.boost ? PHYS.boostSpeed : PHYS.maxSpeed * p.throttle;
    var rate = p.brake ? PHYS.brakeAccel : PHYS.accel;
    if (p.speed < target) p.speed = Math.min(target, p.speed + rate * dt);
    else p.speed = Math.max(target, p.speed - rate * dt);
    if (p.fuel <= 0) { p.speed = Math.max(0, p.speed - 14 * dt); p.throttle = 0; }

    // --- pitch ---
    var authority = Math.min(1, p.speed / 40); // sluggish when slow
    if (input.pitchUp) p.pitch += PHYS.pitchRate * authority * dt;
    if (input.pitchDown) p.pitch -= PHYS.pitchRate * authority * dt;
    p.pitch = Math.max(-PHYS.maxPitch, Math.min(PHYS.maxPitch, p.pitch));

    // --- lift / sink ---
    var lift = Math.min(1, p.speed / PHYS.stallSpeed);
    var sink = (1 - lift) * PHYS.sinkRate;
    if (p.speed < PHYS.stallSpeed * 0.9 && p.airborne) {
      p.pitch -= 14 * dt * (1 - lift); // nose drops in a stall
      p.pitch = Math.max(-PHYS.maxPitch, p.pitch);
    }

    // --- integrate ---
    var rad = p.pitch * DEG;
    var vx = p.speed * Math.cos(rad);
    var vy = p.speed * Math.sin(rad) - sink;
    p.vs = vy;
    p.x += vx * dt;
    p.y += vy * dt;
    p.propAngle += (2 + p.throttle * 26) * dt;
    p.bankWobble = p.bankWobble * 0.9 + (input.pitchUp ? -1 : input.pitchDown ? 1 : 0) * 0.1;

    // --- fuel ---
    var burn = PHYS.fuelBurnBase + PHYS.fuelBurnFull * p.throttle + (p.boost ? PHYS.fuelBurnBoost : 0);
    p.fuel = Math.max(0, p.fuel - burn * dt);

    // --- ground ---
    var ground = world.terrainHeight(p.x);
    var runway = world.isOnRunway(p.x);
    // lifted off the ground without rolling through the takeoff check
    // (e.g. rotated early at low speed): still counts as airborne.
    if (!p.airborne && p.y > ground + 2 && p.speed > 40) {
      p.airborne = true;
      event = 'takeoff';
    }
    if (p.y <= ground + 0.4) {
      p.y = ground + 0.4;
      if (!p.airborne) {
        // rolling on the ground: keep rolling, drag slows the plane
        p.speed = Math.max(0, p.speed - (p.throttle > 0.1 ? 2 : 9) * dt);
        if (p.speed > 62 && p.pitch > 4) { p.airborne = true; event = 'takeoff'; }
      } else {
        // coming down: landing or crash?
        var gentle = Math.abs(p.vs) < PHYS.crashSink && p.speed < PHYS.crashSpeed && Math.abs(p.pitch) < PHYS.crashPitch;
        if (runway && gentle) {
          p.airborne = false;
          p.pitch = 0;
          event = 'landed';
        } else {
          p.damage = 100;
          event = 'crashed';
        }
      }
    }
    if (p.y > 620) { p.y = 620; p.pitch = Math.min(p.pitch, 0); } // service ceiling
    if (p.x < 60) { p.x = 60; }
    // landing gear: down on the ground and at low speed, up in fast flight
    p.gearDown = !p.airborne || p.speed < 90;
    return event;
  }

  function addDamage(p, amount) {
    p.damage = Math.min(100, p.damage + amount);
    return p.damage >= 100;
  }

  // Draw the Kestrel K-7 side view at screen position (sx, sy), nose right.
  // Scale is pixels per metre (1). t is the clock in seconds.
  function drawAircraft(ctx, sx, sy, p, t) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-p.pitch * DEG + p.bankWobble * 0.03);

    // drop shadow on the ground is drawn by the caller (needs terrain)
    var body = '#e8b23a';      // kestrel yellow
    var dark = '#7a4d12';
    var trim = '#1f6fb2';      // valley blue stripe
    var glass = '#bfe8ff';

    // tail
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(-34, -2); ctx.lineTo(-46, -20); ctx.lineTo(-38, -20); ctx.lineTo(-26, -4);
    ctx.closePath(); ctx.fill();
    // horizontal stabiliser
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-30, 0); ctx.lineTo(-48, -6); ctx.lineTo(-46, -2); ctx.lineTo(-28, 4);
    ctx.closePath(); ctx.fill();

    // fuselage
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-38, -4);
    ctx.quadraticCurveTo(-20, -12, 8, -10);
    ctx.quadraticCurveTo(30, -8, 38, -2);
    ctx.quadraticCurveTo(40, 1, 34, 4);
    ctx.quadraticCurveTo(0, 9, -30, 6);
    ctx.quadraticCurveTo(-40, 4, -38, -4);
    ctx.closePath(); ctx.fill();
    // belly stripe
    ctx.fillStyle = trim;
    ctx.fillRect(-30, 2, 58, 3);
    // nose stripe + registration
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 7px sans-serif';
    ctx.fillText('K-7', 18, -3);

    // canopy
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(2, -9); ctx.quadraticCurveTo(10, -16, 18, -9); ctx.lineTo(14, -7); ctx.lineTo(4, -7);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,60,90,.7)'; ctx.lineWidth = 1; ctx.stroke();

    // main wing (seen edge-on from the side, drawn as a swept panel below)
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-6, 4); ctx.lineTo(10, 4); ctx.lineTo(4, 16); ctx.lineTo(-14, 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a86a1c';
    ctx.fillRect(-14, 14, 18, 2);

    // landing gear
    if (p.gearDown && !p.airborne) {
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, 6); ctx.lineTo(-14, 16);
      ctx.moveTo(14, 5); ctx.lineTo(16, 16);
      ctx.stroke();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(-14, 17, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(16, 17, 3.4, 0, Math.PI * 2); ctx.fill();
    }

    // propeller (spinning, at the nose)
    var px = 40, py = -1;
    ctx.strokeStyle = 'rgba(40,40,40,.85)'; ctx.lineWidth = 3;
    var a = p.propAngle;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(a) * 13, py + Math.sin(a) * 13);
    ctx.lineTo(px - Math.cos(a) * 13, py - Math.sin(a) * 13);
    ctx.moveTo(px + Math.cos(a + Math.PI / 2) * 13, py + Math.sin(a + Math.PI / 2) * 13);
    ctx.lineTo(px - Math.cos(a + Math.PI / 2) * 13, py - Math.sin(a + Math.PI / 2) * 13);
    ctx.stroke();
    ctx.fillStyle = '#333';
    ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();

    // boost flame
    if (p.boost) {
      var fl = 12 + Math.sin(t * 40) * 5;
      ctx.fillStyle = 'rgba(255,150,40,.9)';
      ctx.beginPath();
      ctx.moveTo(-38, -2); ctx.lineTo(-38 - fl, 1); ctx.lineTo(-38, 4);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  window.KRR.aircraft = {
    PHYS: PHYS,
    createAircraft: createAircraft,
    stepAircraft: stepAircraft,
    addDamage: addDamage,
    drawAircraft: drawAircraft
  };
})();
