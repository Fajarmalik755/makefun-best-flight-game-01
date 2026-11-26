// audio.js — every sound in Kestrel Ridge Run is synthesised with WebAudio:
// engine hum, wind, ring chimes, landing bells and a quiet bass loop.
// No audio files, no network.
window.KRR = window.KRR || {};

(function () {
  var ctx = null;
  var engineOsc = null, engineOsc2 = null, engineGain = null;
  var windSrc = null, windGain = null, windFilter = null;
  var musicTimer = null;
  var muted = false;
  var musicStep = 0;
  // a slow, calm bass line in A minor, one note per beat
  var BASSLINE = [110, 0, 130.81, 0, 98, 0, 146.83, 0, 110, 0, 164.81, 0, 130.81, 0, 196, 0];

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // engine: two detuned saws through a lowpass
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 55.7;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(lp); engineOsc2.connect(lp);
    lp.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start(); engineOsc2.start();
    // wind: looped noise buffer through a bandpass
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf; windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 500; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
    windSrc.start();
    return ctx;
  }

  function initAudio() {
    var c = ensureCtx();
    if (c && c.state === 'suspended') c.resume();
    startMusic();
  }

  function setEngine(throttle, speed, airborne) {
    if (!ctx || muted) { if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; return; }
    var f = 52 + throttle * 68 + speed * 0.12;
    engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.08);
    engineOsc2.frequency.setTargetAtTime(f * 1.013, ctx.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(airborne ? 0.05 + throttle * 0.05 : 0.02 + throttle * 0.03, ctx.currentTime, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.12, speed * 0.0006), ctx.currentTime, 0.15);
    windFilter.frequency.setTargetAtTime(300 + speed * 4, ctx.currentTime, 0.15);
  }

  function tone(freq, dur, type, vol, when) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.16, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function ringChime() { tone(880, 0.35, 'sine', 0.2); tone(1318.5, 0.5, 'sine', 0.14, 0.07); }
  function pickupBlip() { tone(659.3, 0.18, 'triangle', 0.18); tone(987.8, 0.3, 'triangle', 0.14, 0.06); }
  function clickSound() { tone(1200, 0.05, 'square', 0.06); }
  function successJingle() {
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) tone(notes[i], 0.4, 'triangle', 0.18, i * 0.12);
  }
  function landingChime() { tone(523.25, 0.5, 'sine', 0.18); tone(783.99, 0.7, 'sine', 0.16, 0.14); }
  function crashSound() {
    if (!ctx || muted) return;
    var len = ctx.sampleRate * 0.5;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var g = ctx.createGain(); g.gain.value = 0.5;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    src.connect(lp); lp.connect(g); g.connect(ctx.destination);
    src.start();
    tone(65, 0.6, 'sawtooth', 0.2);
  }

  function startMusic() {
    if (!ctx || musicTimer) return;
    musicTimer = setInterval(function () {
      if (muted || !ctx) return;
      var f = BASSLINE[musicStep % BASSLINE.length];
      musicStep++;
      if (f > 0) tone(f, 0.42, 'triangle', 0.05);
    }, 300);
  }

  function setMuted(m) {
    muted = !!m;
    if (engineGain) engineGain.gain.value = 0;
    if (windGain) windGain.gain.value = 0;
  }
  function isMuted() { return muted; }

  window.KRR.audio = {
    initAudio: initAudio,
    setEngine: setEngine,
    ringChime: ringChime,
    pickupBlip: pickupBlip,
    clickSound: clickSound,
    successJingle: successJingle,
    landingChime: landingChime,
    crashSound: crashSound,
    setMuted: setMuted,
    isMuted: isMuted
  };
})();
