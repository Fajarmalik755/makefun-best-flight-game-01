// terrain.js — Awan Valley: procedural terrain, runways, rings, town,
// river, road, trees and the parallax mountain layers. Everything is
// deterministic: the same seed always builds the same valley.
window.KRR = window.KRR || {};

(function () {
  // Deterministic PRNG (mulberry32).
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var WORLD_END = 11200;

  var RUNWAYS = [
    { x0: 300, x1: 950, name: 'Awan Valley Intl', heading: '09' },
    { x0: 9750, x1: 10800, name: 'Ridge Field', heading: '27' }
  ];
  var RIVER = { x0: 4300, x1: 4720 };

  // Smooth value noise: random control points every 420 m, cosine-blended.
  var rng = mulberry32(20261126);
  var noisePts = [];
  for (var i = 0; i < 40; i++) noisePts.push(rng() * 2 - 1);

  function smoothNoise(x) {
    var seg = x / 420;
    var i0 = Math.floor(seg);
    var f = seg - i0;
    var a = noisePts[Math.max(0, Math.min(noisePts.length - 1, i0))];
    var b = noisePts[Math.max(0, Math.min(noisePts.length - 1, i0 + 1))];
    var u = (1 - Math.cos(f * Math.PI)) / 2;
    return a + (b - a) * u;
  }

  function rawHeight(x) {
    var h = 62
      + 42 * Math.sin(x * 0.00012 + 1.7)
      + 26 * Math.sin(x * 0.00031 + 0.4)
      + 13 * Math.sin(x * 0.0011 + 2.2)
      + 20 * smoothNoise(x);
    // valley walls at both ends
    if (x < 900) h += (900 - x) * 0.35;
    if (x > 11000) h += (x - 11000) * 0.5;
    return h;
  }

  // Flatten the ground across each runway with a smooth blend.
  function flatten(x, h) {
    for (var r = 0; r < RUNWAYS.length; r++) {
      var rw = RUNWAYS[r];
      var m = 420; // blend margin: the ground eases down to the runway
      if (x > rw.x0 - m && x < rw.x1 + m) {
        var d = Math.min(x - (rw.x0 - m), (rw.x1 + m) - x) / m;
        var w = Math.max(0, Math.min(1, d));
        var s = w * w * (3 - 2 * w);
        h = h * (1 - s);
      }
    }
    return h;
  }

  // Gentle corridors: the valley floor stays low just past the home
  // runway (clean departure) and just before Ridge Field (clean approach),
  // then the hills rise to full height mid-valley.
  function corridor(x, h) {
    var f = 1;
    if (x > 950 && x < 2600) {
      var u = (x - 950) / 1650;
      var s = u * u * (3 - 2 * u);
      f = 0.15 + 0.85 * s;
    }
    if (x > 8600 && x < 9750) {
      var v = (9750 - x) / 1150;
      var s2 = v * v * (3 - 2 * v);
      f = Math.min(f, 0.2 + 0.8 * s2);
    }
    return h * f;
  }

  function terrainHeight(x) {
    if (x < 0) x = 0;
    if (x > WORLD_END) x = WORLD_END;
    var h = rawHeight(x);
    h = flatten(x, h);
    h = corridor(x, h);
    // the river cuts a channel
    if (x > RIVER.x0 && x < RIVER.x1) {
      var cx = (x - RIVER.x0) / (RIVER.x1 - RIVER.x0);
      var dip = Math.sin(cx * Math.PI);
      h = h * (1 - dip * 0.85) + 6 * dip;
    }
    return Math.max(0, h);
  }

  function isOnRunway(x) {
    for (var i = 0; i < RUNWAYS.length; i++) {
      if (x >= RUNWAYS[i].x0 && x <= RUNWAYS[i].x1) return RUNWAYS[i];
    }
    return null;
  }

  // --- fixed scenery, placed once from the same seed ---
  var treeRng = mulberry32(77031);
  var TREES = [];
  for (var ti = 0; ti < 110; ti++) {
    var tx = 200 + treeRng() * (WORLD_END - 400);
    if (isOnRunway(tx) || (tx > RIVER.x0 - 60 && tx < RIVER.x1 + 60)) continue;
    TREES.push({ x: tx, s: 0.7 + treeRng() * 0.9, kind: treeRng() < 0.5 ? 0 : 1 });
  }
  var cloudRng = mulberry32(5150);
  var CLOUDS = [];
  for (var ci = 0; ci < 16; ci++) {
    CLOUDS.push({ x: cloudRng() * WORLD_END, y: 440 + cloudRng() * 150, s: 0.7 + cloudRng() * 1.1, v: 2 + cloudRng() * 4 });
  }
  // town: a row of houses near x 5900-6600
  var townRng = mulberry32(9911);
  var HOUSES = [];
  for (var hi = 0; hi < 14; hi++) {
    HOUSES.push({ x: 5920 + hi * 52 + townRng() * 20, w: 26 + townRng() * 14, h: 16 + townRng() * 12, c: ['#c96f4a', '#d9a441', '#7d9b6a', '#b0524f'][hi % 4] });
  }

  function drawCloud(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath();
    ctx.ellipse(x, y, 46 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 30 * s, y + 5 * s, 28 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 32 * s, y + 5 * s, 30 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ridge silhouette for a parallax layer.
  function drawRidge(ctx, camX, factor, baseY, amp, color, seedOff) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-10, 720);
    var step = 46;
    for (var sx = -10; sx <= 1290; sx += step) {
      var wx = camX * factor + sx;
      var y = baseY - (Math.sin(wx * 0.0021 + seedOff) * 0.5 + 0.5) * amp
        - (Math.sin(wx * 0.0053 + seedOff * 2.7) * 0.5 + 0.5) * amp * 0.45;
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(1290, 720);
    ctx.closePath();
    ctx.fill();
  }

  // Draw the whole valley for the current camera.
  // cam = {x, y} world metres of the screen's bottom-left corner.
  // pal = {skyTop, skyBot, far, mid, groundA, groundB, fieldA, fieldB, water}
  function drawTerrain(ctx, cam, pal, t, storm) {
    // far + mid ridges (parallax)
    drawRidge(ctx, cam.x, 0.18, 560, 150, pal.far, 1.3);
    drawRidge(ctx, cam.x, 0.42, 610, 110, pal.mid, 4.1);

    // ground: sample the height profile across the screen
    var top = [];
    for (var sx = -8; sx <= 1288; sx += 8) {
      var wx = cam.x + sx;
      top.push([sx, 720 - (terrainHeight(wx) - cam.y)]);
    }
    ctx.beginPath();
    ctx.moveTo(-8, 720);
    for (var i = 0; i < top.length; i++) ctx.lineTo(top[i][0], top[i][1]);
    ctx.lineTo(1288, 720);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, 300, 0, 720);
    g.addColorStop(0, pal.groundA);
    g.addColorStop(1, pal.groundB);
    ctx.fillStyle = g;
    ctx.fill();

    // field patchwork: alternating crop strips following the ground
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-8, 720);
    for (var j = 0; j < top.length; j++) ctx.lineTo(top[j][0], top[j][1]);
    ctx.lineTo(1288, 720);
    ctx.closePath();
    ctx.clip();
    var strip = 260;
    var x0 = Math.floor(cam.x / strip) * strip;
    for (var fx = x0; fx < cam.x + 1300; fx += strip) {
      var idx = Math.floor(fx / strip);
      ctx.fillStyle = idx % 2 === 0 ? pal.fieldA : pal.fieldB;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(fx - cam.x, 0, strip, 720);
    }
    ctx.globalAlpha = 1;
    // river
    ctx.fillStyle = pal.water;
    ctx.fillRect(RIVER.x0 - cam.x, 0, RIVER.x1 - RIVER.x0, 720);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (var wi = 0; wi < 3; wi++) {
      var wy = 300 + ((t * 30 + wi * 140) % 420);
      ctx.fillRect(RIVER.x0 - cam.x + 20, wy, RIVER.x1 - RIVER.x0 - 40, 3);
    }
    // road along the valley
    ctx.strokeStyle = 'rgba(60,60,64,.85)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (var rx = 1200; rx <= 9600; rx += 60) {
      var ry = 720 - (terrainHeight(rx) - cam.y) - 3;
      if (rx === 1200) ctx.moveTo(rx - cam.x, ry); else ctx.lineTo(rx - cam.x, ry);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([14, 18]);
    ctx.beginPath();
    for (var rx2 = 1200; rx2 <= 9600; rx2 += 60) {
      var ry2 = 720 - (terrainHeight(rx2) - cam.y) - 3;
      if (rx2 === 1200) ctx.moveTo(rx2 - cam.x, ry2); else ctx.lineTo(rx2 - cam.x, ry2);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // town houses
    for (var h = 0; h < HOUSES.length; h++) {
      var hs = HOUSES[h];
      var hx = hs.x - cam.x;
      if (hx < -60 || hx > 1340) continue;
      var hy = 720 - (terrainHeight(hs.x) - cam.y);
      ctx.fillStyle = hs.c;
      ctx.fillRect(hx, hy - hs.h, hs.w, hs.h);
      ctx.fillStyle = '#5a3a28';
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy - hs.h);
      ctx.lineTo(hx + hs.w / 2, hy - hs.h - 12);
      ctx.lineTo(hx + hs.w + 3, hy - hs.h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(hx + 5, hy - hs.h + 5, 6, 6);
      ctx.fillRect(hx + hs.w - 11, hy - hs.h + 5, 6, 6);
    }

    // trees
    for (var tr = 0; tr < TREES.length; tr++) {
      var tree = TREES[tr];
      var txp = tree.x - cam.x;
      if (txp < -30 || txp > 1310) continue;
      var typ = 720 - (terrainHeight(tree.x) - cam.y);
      var s = tree.s;
      ctx.fillStyle = '#5a3a26';
      ctx.fillRect(txp - 2 * s, typ - 14 * s, 4 * s, 14 * s);
      ctx.fillStyle = tree.kind === 0 ? '#2f7a3d' : '#3f9148';
      ctx.beginPath();
      ctx.moveTo(txp, typ - 34 * s);
      ctx.lineTo(txp - 11 * s, typ - 10 * s);
      ctx.lineTo(txp + 11 * s, typ - 10 * s);
      ctx.closePath(); ctx.fill();
    }

    // runways
    for (var r = 0; r < RUNWAYS.length; r++) {
      var rw = RUNWAYS[r];
      var rx0 = rw.x0 - cam.x, rx1 = rw.x1 - cam.x;
      if (rx1 < -40 || rx0 > 1320) continue;
      var ry = 720 + cam.y; // runway ground is altitude 0: screen y of world y=0
      ctx.fillStyle = '#3d4148';
      ctx.fillRect(rx0, ry - 8, rx1 - rx0, 8);
      ctx.fillStyle = '#565b64';
      ctx.fillRect(rx0, ry - 8, rx1 - rx0, 2);
      // centreline dashes
      ctx.fillStyle = '#f5f5f5';
      for (var dx = rx0 + 18; dx < rx1 - 18; dx += 44) ctx.fillRect(dx, ry - 5, 22, 2);
      // threshold bars
      ctx.fillRect(rx0 + 8, ry - 7, 4, 5);
      ctx.fillRect(rx1 - 12, ry - 7, 4, 5);
      // edge lights
      ctx.fillStyle = '#ffd166';
      for (var lx = rx0 + 30; lx < rx1 - 10; lx += 60) {
        ctx.beginPath(); ctx.arc(lx, ry - 8, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      // runway label
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(rw.name + '  ·  RWY ' + rw.heading, rx0 + 14, ry - 14);
      // windsock at the near end
      var wx = rx0 + 26, wy = ry - 6;
      ctx.strokeStyle = '#888'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx, wy - 26); ctx.stroke();
      ctx.fillStyle = '#ff7b54';
      ctx.beginPath();
      ctx.moveTo(wx, wy - 26);
      ctx.lineTo(wx + 18 + Math.sin(t * 2) * 3, wy - 22);
      ctx.lineTo(wx, wy - 18);
      ctx.closePath(); ctx.fill();
    }

    // hangar + tower at the home runway
    var hx0 = 330 - cam.x;
    if (hx0 > -140 && hx0 < 1320) {
      var hy0 = 720 + cam.y;
      ctx.fillStyle = '#8a6f4d';
      ctx.beginPath();
      ctx.moveTo(hx0, hy0 - 6);
      ctx.lineTo(hx0, hy0 - 42);
      ctx.quadraticCurveTo(hx0 + 45, hy0 - 62, hx0 + 90, hy0 - 42);
      ctx.lineTo(hx0 + 90, hy0 - 6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a4630';
      ctx.fillRect(hx0 + 28, hy0 - 26, 34, 20);
      ctx.fillStyle = '#e8f2fb';
      ctx.fillRect(hx0 + 96, hy0 - 58, 10, 52);
      ctx.fillStyle = '#2b4a63';
      ctx.fillRect(hx0 + 90, hy0 - 70, 22, 14);
      ctx.fillStyle = 'rgba(255,220,120,.9)';
      ctx.fillRect(hx0 + 94, hy0 - 67, 14, 8);
    }

    // clouds (screen-space drift, parallax 0.6)
    for (var c = 0; c < CLOUDS.length; c++) {
      var cl = CLOUDS[c];
      var cx = ((cl.x - cam.x * 0.6 + t * cl.v) % (WORLD_END + 400)) - 200;
      if (cx < -160 || cx > 1440) continue;
      var cy = cl.y - cam.y * 0.35;
      if (cy < -40 || cy > 760) continue;
      drawCloud(ctx, cx, cy, cl.s * (storm ? 1.25 : 1));
    }
  }

  // A ring gate: circle in the vertical plane, drawn as an ellipse.
  function drawRing(ctx, ring, cam, isNext, passed, t) {
    var sx = ring.x - cam.x;
    var sy = 720 - (ring.y - cam.y);
    if (sx < -90 || sx > 1370) return;
    var r = ring.r;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.lineWidth = 5;
    if (passed) {
      ctx.strokeStyle = 'rgba(120,200,120,.55)';
    } else if (isNext) {
      var pulse = 0.75 + Math.sin(t * 5) * 0.25;
      ctx.strokeStyle = 'rgba(255,209,102,' + pulse + ')';
      ctx.shadowColor = '#ffd166';
      ctx.shadowBlur = 18;
    } else {
      ctx.strokeStyle = 'rgba(240,244,248,.85)';
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // checkered inner band
    ctx.lineWidth = 2;
    ctx.strokeStyle = isNext ? '#ffd166' : 'rgba(220,230,240,.7)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r - 7, (r - 7) * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    // number flag above the next ring
    if (isNext) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RING ' + ring.n, 0, -r - 12);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function drawFuelPickup(ctx, pk, cam, t) {
    var sx = pk.x - cam.x;
    var sy = 720 - (pk.y - cam.y);
    if (sx < -60 || sx > 1340 || pk.taken) return;
    var bob = Math.sin(t * 3 + pk.x) * 4;
    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.fillStyle = '#37b24d';
    ctx.strokeStyle = '#e8f2fb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('F', 0, 5);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  window.KRR.terrain = {
    WORLD_END: WORLD_END,
    RUNWAYS: RUNWAYS,
    RIVER: RIVER,
    terrainHeight: terrainHeight,
    isOnRunway: isOnRunway,
    drawTerrain: drawTerrain,
    drawRing: drawRing,
    drawFuelPickup: drawFuelPickup
  };
})();
