// input.js — keyboard and mouse input for Kestrel Ridge Run.
// Arrow keys / WASD fly the plane; Shift boosts, Space brakes;
// P pauses, R restarts, M mutes. On-screen buttons mirror the same actions.
window.KRR = window.KRR || {};

(function () {
  var KEYMAP = {
    ArrowUp: 'pitchUp', KeyW: 'pitchUp',
    ArrowDown: 'pitchDown', KeyS: 'pitchDown',
    ArrowRight: 'throttleUp', KeyD: 'throttleUp',
    ArrowLeft: 'throttleDown', KeyA: 'throttleDown',
    ShiftLeft: 'boost', ShiftRight: 'boost',
    Space: 'brake'
  };

  function createInput() {
    var state = {
      pitchUp: false, pitchDown: false,
      throttleUp: false, throttleDown: false,
      boost: false, brake: false,
      heldThrUp: false, heldThrDown: false
    };
    var callbacks = { onPause: null, onRestart: null, onMute: null, onAnyKey: null };

    function keyDown(e) {
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
      var action = KEYMAP[e.code];
      if (action) state[action] = true;
      if (e.code === 'KeyP' || e.code === 'Escape') { if (callbacks.onPause) callbacks.onPause(); }
      if (e.code === 'KeyR') { if (callbacks.onRestart) callbacks.onRestart(); }
      if (e.code === 'KeyM') { if (callbacks.onMute) callbacks.onMute(); }
      if (callbacks.onAnyKey) callbacks.onAnyKey();
    }
    function keyUp(e) {
      var action = KEYMAP[e.code];
      if (action) state[action] = false;
    }
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);

    function bindHold(id, action) {
      var el = document.getElementById(id);
      if (!el) return;
      var on = function (e) { e.preventDefault(); state[action] = true; };
      var off = function () { state[action] = false; };
      el.addEventListener('mousedown', on);
      el.addEventListener('mouseup', off);
      el.addEventListener('mouseleave', off);
      el.addEventListener('touchstart', on, { passive: false });
      el.addEventListener('touchend', off);
    }
    bindHold('btnThrUp', 'throttleUp');
    bindHold('btnThrDown', 'throttleDown');

    var pauseBtn = document.getElementById('btnPause');
    if (pauseBtn) pauseBtn.addEventListener('click', function () { if (callbacks.onPause) callbacks.onPause(); });
    var muteBtn = document.getElementById('btnMute');
    if (muteBtn) muteBtn.addEventListener('click', function () { if (callbacks.onMute) callbacks.onMute(); });

    return {
      state: state,
      callbacks: callbacks,
      read: function () {
        return {
          pitchUp: state.pitchUp, pitchDown: state.pitchDown,
          throttleUp: state.throttleUp, throttleDown: state.throttleDown,
          boost: state.boost, brake: state.brake
        };
      }
    };
  }

  window.KRR.input = { createInput: createInput };
})();
