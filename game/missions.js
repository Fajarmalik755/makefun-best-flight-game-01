// missions.js — the three sorties of Kestrel Ridge Run: what each one asks
// the pilot to do, where its rings and fuel drums sit, and how it scores.
window.KRR = window.KRR || {};

(function () {
  var T = window.KRR.terrain;

  var PALETTES = {
    day: {
      skyTop: '#4f9fd8', skyBot: '#cfe9fa', sun: '#fff3b0',
      far: '#8fb3d1', mid: '#6f9a6a', groundA: '#69a84f', groundB: '#3f7a34',
      fieldA: '#8fbf6a', fieldB: '#d9c27a', water: '#3d8fd1'
    },
    dusk: {
      skyTop: '#e8863c', skyBot: '#ffd9a0', sun: '#ffdf8a',
      far: '#b07a5e', mid: '#7d6a52', groundA: '#7a8a4a', groundB: '#4a5a30',
      fieldA: '#a89a5e', fieldB: '#c98a4a', water: '#c96a3d'
    },
    storm: {
      skyTop: '#3a4a5e', skyBot: '#6a7a8e', sun: '#c8d2da',
      far: '#4a5a6e', mid: '#3f4f42', groundA: '#4a6a42', groundB: '#2f4a2c',
      fieldA: '#5a7a4e', fieldB: '#8a7a4e', water: '#2f5a7a'
    }
  };

  function ringAt(n, x, y) { return { n: n, x: x, y: y, r: 26, passed: false, missed: false }; }

  var MISSION_DEFS = [
    {
      id: 'rings',
      name: '1 · Ridge Rings',
      short: 'Ridge Rings',
      briefing: 'Take off from Awan Valley Intl and thread all 8 rings down the valley. Smooth flying beats raw speed — every ring is worth 500 points.',
      objective: 'Fly through all 8 rings',
      palette: 'day',
      weather: 'clear',
      fuelStart: 100,
      timeLimit: 0,
      rings: [
        ringAt(1, 1700, 130), ringAt(2, 2400, 260), ringAt(3, 3300, 190),
        ringAt(4, 4400, 300), ringAt(5, 5600, 210), ringAt(6, 6900, 330),
        ringAt(7, 8300, 240), ringAt(8, 9500, 300)
      ],
      pickups: [{ x: 4900, y: 260, taken: false }, { x: 7600, y: 320, taken: false }]
    },
    {
      id: 'landing',
      name: '2 · Valley Landing',
      short: 'Valley Landing',
      briefing: 'Cross the valley at dusk and put the Kestrel down gently on Ridge Field, runway 27. Come in slow, shallow and level — a hard touchdown bends the gear.',
      objective: 'Land safely on Ridge Field (RWY 27)',
      palette: 'dusk',
      weather: 'dusk',
      fuelStart: 100,
      timeLimit: 0,
      rings: [ringAt(1, 3000, 260), ringAt(2, 6200, 300)],
      pickups: [{ x: 5000, y: 300, taken: false }]
    },
    {
      id: 'storm',
      name: '3 · Storm Run',
      short: 'Storm Run',
      briefing: 'A time trial through the storm: 6 rings in 150 seconds with a half tank of fuel. Grab the green fuel drums, ride the gusts, and do not fight the wind — fly through it.',
      objective: 'Clear 6 rings in 150 s — fuel is short',
      palette: 'storm',
      weather: 'storm',
      fuelStart: 70,
      timeLimit: 150,
      rings: [
        ringAt(1, 1500, 200), ringAt(2, 2800, 320), ringAt(3, 4200, 220),
        ringAt(4, 5700, 340), ringAt(5, 7200, 240), ringAt(6, 8800, 300)
      ],
      pickups: [
        { x: 2100, y: 260, taken: false }, { x: 4900, y: 280, taken: false },
        { x: 7900, y: 300, taken: false }
      ]
    }
  ];

  function createMissionState(def) {
    return {
      def: def,
      rings: def.rings.map(function (r) { return { n: r.n, x: r.x, y: r.y, r: r.r, passed: false, missed: false }; }),
      pickups: def.pickups.map(function (p) { return { x: p.x, y: p.y, taken: false }; }),
      ringsPassed: 0,
      ringsMissed: 0,
      score: 0,
      time: 0,
      timeLeft: def.timeLimit,
      done: false,
      failed: false,
      endReason: '',
      landedOk: false
    };
  }

  function nextRing(ms) {
    for (var i = 0; i < ms.rings.length; i++) if (!ms.rings[i].passed && !ms.rings[i].missed) return ms.rings[i];
    return null;
  }

  function ringsLeft(ms) { return ms.rings.length - ms.ringsPassed - ms.ringsMissed; }

  function allRingsResolved(ms) { return ms.ringsPassed + ms.ringsMissed >= ms.rings.length; }

  // Returns an array of events: 'ring', 'pickup', 'complete', 'timeout', 'fuelout'.
  function updateMission(ms, plane, dt) {
    var events = [];
    if (ms.done || ms.failed) return events;
    ms.time += dt;
    if (ms.def.timeLimit > 0) {
      ms.timeLeft = Math.max(0, ms.def.timeLimit - ms.time);
      if (ms.timeLeft <= 0 && !ms.done) {
        ms.failed = true; ms.endReason = 'Time up — the storm closed in.';
        events.push('timeout');
        return events;
      }
    }
    // rings: fly through, or fly past and it counts as missed — the
    // sortie goes on either way, so a missed gate never strands the pilot.
    var ring = nextRing(ms);
    if (ring) {
      var dx = plane.x - ring.x, dy = plane.y - ring.y;
      if (dx * dx + dy * dy < ring.r * ring.r) {
        ring.passed = true;
        ms.ringsPassed++;
        ms.score += 500;
        events.push('ring');
      } else if (plane.x > ring.x + 150) {
        ring.missed = true;
        ms.ringsMissed++;
        events.push('missed');
      }
    }
    // fuel drums
    for (var i = 0; i < ms.pickups.length; i++) {
      var pk = ms.pickups[i];
      if (pk.taken) continue;
      var pdx = plane.x - pk.x, pdy = plane.y - pk.y;
      if (pdx * pdx + pdy * pdy < 26 * 26) {
        pk.taken = true;
        plane.fuel = Math.min(100, plane.fuel + 25);
        ms.score += 100;
        events.push('pickup');
      }
    }
    // fuel out while airborne
    if (plane.fuel <= 0 && plane.airborne) {
      ms.failed = true; ms.endReason = 'Out of fuel over the valley.';
      events.push('fuelout');
    }
    // mission completion
    if (ms.def.id === 'rings' || ms.def.id === 'storm') {
      if (allRingsResolved(ms)) {
        ms.done = true;
        ms.score += Math.round(plane.fuel) * 5; // fuel bonus
        if (ms.def.timeLimit > 0) ms.score += Math.round(ms.timeLeft) * 10;
        ms.endReason = ms.ringsPassed >= ms.rings.length
          ? 'All rings cleared.'
          : 'Sortie done — ' + ms.ringsPassed + ' of ' + ms.rings.length + ' rings cleared.';
        events.push('complete');
      }
    }
    return events;
  }

  // Called when the plane touches down gently on a runway.
  function onLanded(ms, plane) {
    if (ms.done || ms.failed) return [];
    var events = [];
    if (ms.def.id === 'landing') {
      var rw = T.isOnRunway(plane.x);
      if (rw && rw.name === 'Ridge Field') {
        ms.done = true;
        ms.landedOk = true;
        var smooth = Math.max(0, 100 - Math.abs(plane.vs) * 8 - Math.abs(plane.pitch) * 4);
        ms.score += 1000 + Math.round(smooth) * 8 + Math.round(plane.fuel) * 5;
        ms.endReason = 'Greased it on Ridge Field. Smoothness ' + Math.round(smooth) + '%.';
        events.push('complete');
      }
    }
    return events;
  }

  // Rating bars are set against each mission's reachable maximum:
  // rings ≈ 4700 (8 rings + fuel + drums), landing ≈ 3300 (landing +
  // smoothness + fuel + 2 rings), storm ≈ 5150 (6 rings + time + fuel).
  function ratingFor(score, def) {
    var bars = {
      rings: [4300, 3800, 3200, 2200],
      landing: [3000, 2600, 2100, 1400],
      storm: [4600, 3900, 3200, 2200]
    };
    var b = bars[def.id] || bars.rings;
    if (score >= b[0]) return 'S';
    if (score >= b[1]) return 'A';
    if (score >= b[2]) return 'B';
    if (score >= b[3]) return 'C';
    return 'D';
  }

  function progressText(ms) {
    if (ms.def.id === 'landing') {
      return 'Ridge Field ahead — fly the dusk valley';
    }
    return 'Rings ' + ms.ringsPassed + ' / ' + ms.rings.length;
  }

  window.KRR.missions = {
    PALETTES: PALETTES,
    MISSION_DEFS: MISSION_DEFS,
    createMissionState: createMissionState,
    nextRing: nextRing,
    ringsLeft: ringsLeft,
    updateMission: updateMission,
    onLanded: onLanded,
    ratingFor: ratingFor,
    progressText: progressText
  };
})();
