/* Krosz shared Playgama Bridge wrapper (Bridge v2 JS core, bundled locally as ./playgama-bridge.js).
 * Startup order (Playgama requirement): Bridge script first -> this wrapper initializes the Bridge
 * -> saved data is preloaded through bridge.storage -> only then the game scripts are injected.
 * Game scripts are listed in index.html as <script type="application/x-krosz-game" src="...">.
 */
(function () {
  'use strict';
  var W = window;
  var CFG = W.KROSZ_PG_CONFIG || {};
  var COOLDOWN_MS = (CFG.interstitialCooldownSec == null ? 0 : CFG.interstitialCooldownSec) * 1000;
  var B = null, ready = false, initDone = false;
  var log = [];
  function note(m) { log.push(m); try { if (CFG.debug) console.log('[KroszPlaygama]', m); } catch (e) {} }

  /* ---------- storage: route localStorage through bridge.storage (Playgama required step 4) ---------- */
  var nativeLS = null;
  try { nativeLS = W.localStorage; } catch (e) { nativeLS = null; }
  var mem = {}, dirty = {}, deleted = {}, saveTimer = null, shimOn = false;
  var INDEX = '__krosz_keys';
  function bridgeStorageOK() { try { return !!(B && B.isInitialized && B.storage && B.storage.isSupported !== false); } catch (e) { return false; } }
  function flush() {
    saveTimer = null;
    if (!shimOn) return;
    var ks = Object.keys(dirty), ds = Object.keys(deleted);
    dirty = {}; deleted = {};
    try {
      if (bridgeStorageOK()) {
        if (ks.length) {
          var vals = ks.map(function (k) { return mem[k]; });
          ks.push(INDEX); vals.push(JSON.stringify(Object.keys(mem)));
          B.storage.set(ks, vals).catch(function () {});
        }
        if (ds.length) B.storage.delete(ds).catch(function () {});
        if (!ks.length && ds.length) B.storage.set([INDEX], [JSON.stringify(Object.keys(mem))]).catch(function () {});
      } else if (nativeLS) {
        ks.forEach(function (k) { try { nativeLS.setItem(k, mem[k]); } catch (e) {} });
        ds.forEach(function (k) { try { nativeLS.removeItem(k); } catch (e) {} });
      }
    } catch (e) {}
  }
  function scheduleSave() { if (saveTimer) return; saveTimer = setTimeout(flush, 400); }
  var shim = {
    getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { k = String(k); mem[k] = String(v); dirty[k] = 1; delete deleted[k]; scheduleSave(); },
    removeItem: function (k) { k = String(k); if (Object.prototype.hasOwnProperty.call(mem, k)) { delete mem[k]; deleted[k] = 1; delete dirty[k]; scheduleSave(); } },
    clear: function () { Object.keys(mem).forEach(function (k) { deleted[k] = 1; }); mem = {}; dirty = {}; scheduleSave(); },
    key: function (i) { var ks = Object.keys(mem); return i < ks.length ? ks[i] : null; },
    get length() { return Object.keys(mem).length; }
  };
  function installShim() {
    try {
      Object.defineProperty(W, 'localStorage', { configurable: true, get: function () { return shim; } });
      shimOn = W.localStorage === shim;
    } catch (e) { shimOn = false; }
    note('storage shim ' + (shimOn ? 'on' : 'unavailable'));
  }
  function preloadStorage() {
    return new Promise(function (res) {
      var done = false; function fin() { if (!done) { done = true; res(); } }
      setTimeout(fin, 4000);
      if (!bridgeStorageOK()) {
        if (nativeLS) { try { for (var i = 0; i < nativeLS.length; i++) { var k = nativeLS.key(i); mem[k] = nativeLS.getItem(k); } } catch (e) {} }
        return fin();
      }
      B.storage.get([INDEX]).then(function (r) {
        var keys = [];
        try { var v = Array.isArray(r) ? r[0] : r; keys = typeof v === 'string' ? JSON.parse(v) : (Array.isArray(v) ? v : []); } catch (e) { keys = []; }
        if (!keys.length) {
          // first run on this platform: migrate anything already saved locally
          if (nativeLS) { try { for (var i = 0; i < nativeLS.length; i++) { var k = nativeLS.key(i); mem[k] = nativeLS.getItem(k); dirty[k] = 1; } scheduleSave(); } catch (e) {} }
          return fin();
        }
        return B.storage.get(keys).then(function (vals) {
          if (!Array.isArray(vals)) vals = [vals];
          keys.forEach(function (k, i) { var v = vals[i]; if (v !== null && v !== undefined) mem[k] = typeof v === 'string' ? v : JSON.stringify(v); });
          fin();
        });
      }).catch(function () { fin(); });
    });
  }
  W.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });

  /* ---------- pause / mute ---------- */
  var paused = false, platformMuted = false, adOpen = false, hidden = false, platformPaused = false;
  var pauseReasons = {};
  var N = {
    raf: W.requestAnimationFrame.bind(W), caf: W.cancelAnimationFrame.bind(W),
    st: W.setTimeout.bind(W), ct: W.clearTimeout.bind(W), si: W.setInterval.bind(W), ci: W.clearInterval.bind(W),
    now: (W.performance && performance.now) ? performance.now.bind(performance) : function () { return Date.now(); }
  };
  var heldRaf = {}, rafSeq = 1, timers = {}, tSeq = 1, frozenAt = 0;
  function installTimerHooks() {
    W.requestAnimationFrame = function (cb) {
      if (paused) { var id = 'k' + (rafSeq++); heldRaf[id] = cb; return id; }
      return N.raf(cb);
    };
    W.cancelAnimationFrame = function (id) { if (typeof id === 'string' && id.charAt(0) === 'k') { delete heldRaf[id]; return; } return N.caf(id); };
    function wrap(native, clearNative, repeat) {
      return function (fn, delay) {
        if (typeof fn !== 'function') return native(fn, delay);
        var args = Array.prototype.slice.call(arguments, 2), id = 'k' + (tSeq++);
        var sdkCall = false; try { sdkCall = /playgama-bridge\.js/.test(String(new Error().stack || '')); } catch (e) {}
        if (sdkCall) { var nid = repeat ? N.si(fn, delay) : N.st.apply(W, [fn, delay].concat(args)); return nid; }
        var rec = { fn: fn, args: args, delay: +delay || 0, repeat: repeat, due: N.now() + (+delay || 0), nativeId: null };
        timers[id] = rec;
        if (!paused) arm(id, rec, rec.delay);
        return id;
      };
    }
    function arm(id, rec, delay) {
      if (rec.repeat) rec.nativeId = N.si(function () { rec.due = N.now() + rec.delay; rec.fn.apply(W, rec.args); }, delay);
      else rec.nativeId = N.st(function () { delete timers[id]; rec.fn.apply(W, rec.args); }, delay);
    }
    W.setTimeout = wrap(N.st, N.ct, false);
    W.setInterval = wrap(N.si, N.ci, true);
    W.clearTimeout = function (id) { var r = typeof id === 'string' && timers[id]; if (r) { if (r.nativeId != null) (r.repeat ? N.ci : N.ct)(r.nativeId); delete timers[id]; return; } return N.ct(id); };
    W.clearInterval = function (id) { var r = typeof id === 'string' && timers[id]; if (r) { if (r.nativeId != null) (r.repeat ? N.ci : N.ct)(r.nativeId); delete timers[id]; return; } return N.ci(id); };
    W.__kroszArm = arm;
  }
  var audioCtxs = [];
  function trackAudio() {
    ['AudioContext', 'webkitAudioContext'].forEach(function (n) {
      var O = W[n]; if (!O || O.__krosz) return;
      var P = function () { var c = Reflect.construct(O, arguments, new.target || P); audioCtxs.push(c); if (paused || platformMuted) { try { c.suspend(); } catch (e) {} } return c; };
      P.prototype = O.prototype; P.__krosz = true;
      try { W[n] = P; } catch (e) {}
    });
    try {
      var play = W.HTMLMediaElement && HTMLMediaElement.prototype.play;
      if (play) HTMLMediaElement.prototype.play = function () { if (paused || platformMuted) { try { this.muted = true; } catch (e) {} } return play.apply(this, arguments); };
    } catch (e) {}
  }
  function applyAudio() {
    var mute = paused || platformMuted;
    audioCtxs.forEach(function (c) { try { if (mute && c.state === 'running') c.suspend(); else if (!mute && c.state === 'suspended') c.resume(); } catch (e) {} });
    try { document.querySelectorAll('audio,video').forEach(function (m) { if (mute) { m.__kroszWasMuted = m.muted; m.muted = true; } else if (m.__kroszWasMuted === false) { m.muted = false; } }); } catch (e) {}
  }
  function freeze() {
    frozenAt = N.now();
    Object.keys(timers).forEach(function (id) { var r = timers[id]; if (r.nativeId != null) { (r.repeat ? N.ci : N.ct)(r.nativeId); r.nativeId = null; } r.left = Math.max(0, r.due - frozenAt); });
  }
  function thaw() {
    var shift = N.now() - frozenAt;
    Object.keys(timers).forEach(function (id) { var r = timers[id]; if (r.nativeId == null) { r.due = N.now() + (r.repeat ? r.delay : (r.left || 0)); W.__kroszArm(id, r, r.repeat ? r.delay : (r.left || 0)); } });
    var held = heldRaf; heldRaf = {};
    Object.keys(held).forEach(function (k) { N.raf(held[k]); });
  }
  function overlay(on) {
    var el = document.getElementById('krosz-pg-pause');
    if (on && !el) {
      el = document.createElement('div'); el.id = 'krosz-pg-pause';
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:transparent;touch-action:none;';
      var stop = function (e) { e.preventDefault(); e.stopPropagation(); };
      ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'keydown', 'wheel', 'contextmenu'].forEach(function (t) { el.addEventListener(t, stop, { passive: false }); });
      (document.body || document.documentElement).appendChild(el);
    } else if (!on && el) el.remove();
  }
  function setPaused(reason, on) {
    if (on) pauseReasons[reason] = 1; else delete pauseReasons[reason];
    var want = Object.keys(pauseReasons).length > 0;
    if (want === paused) { applyAudio(); return; }
    paused = want;
    if (paused) freeze(); else thaw();
    overlay(paused);
    applyAudio();
    try { var g = W.__portalGame; if (g) { if (paused && g.pause) g.pause(); if (!paused && g.resume) g.resume(); } } catch (e) {}
    try { W.dispatchEvent(new CustomEvent(paused ? 'krosz:pause' : 'krosz:resume', { detail: { reason: reason } })); } catch (e) {}
    note((paused ? 'pause' : 'resume') + ' (' + reason + ')');
  }
  function recompute() {
    setPaused('ad', adOpen);
    setPaused('hidden', hidden);
    setPaused('platform', platformPaused);
  }

  /* ---------- lifecycle ---------- */
  var playing = false;
  function send(msg) { try { if (B && B.isInitialized) B.platform.sendMessage(msg); note('send ' + msg); } catch (e) {} }
  function gameplayStart() { if (playing) return; playing = true; send('gameplay_started'); }
  function gameplayStop() { if (!playing) return; playing = false; send('gameplay_stopped'); }
  function markReady() {
    if (ready) return; ready = true;
    try { if (B && B.isInitialized && B.setGameLoadingProgress) B.setGameLoadingProgress(100); } catch (e) {}
    send('game_ready');
    W.__kroszReadyAt = Date.now();
  }

  /* ---------- ads ---------- */
  var lastInterstitialAt = 0, interBusy = false;
  function showInterstitial(placement) {
    return new Promise(function (res) {
      var fin = false; function done(shown) { if (!fin) { fin = true; interBusy = false; res(!!shown); } }
      try {
        if (!B || !B.isInitialized || interBusy) return done(false);
        if (B.advertisement.isInterstitialSupported === false) return done(false);
        if (Date.now() - lastInterstitialAt < COOLDOWN_MS) { note('interstitial skipped (cooldown)'); return done(false); }
        interBusy = true;
        var opened = false;
        var onState = function (s) {
          if (s === 'opened' || s === 'loading') { opened = true; if (s === 'opened') { adOpen = true; recompute(); gameplayStop(); } }
          if (s === 'closed' || s === 'failed') {
            if (s === 'closed') lastInterstitialAt = Date.now();
            adOpen = false; recompute();
            try { B.advertisement.off(B.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState); } catch (e) {}
            done(s === 'closed');
          }
        };
        B.advertisement.on(B.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState);
        N.st(function () { if (!opened) { try { B.advertisement.off(B.EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState); } catch (e) {} done(false); } }, 8000);
        N.st(function () { adOpen = false; recompute(); done(opened); }, 125000);
        B.advertisement.showInterstitial(placement || undefined);
      } catch (e) { adOpen = false; recompute(); done(false); }
    });
  }
  var rewBusy = false;
  function showRewarded(placement) {
    return new Promise(function (res) {
      var fin = false, got = false;
      function done(v) { if (!fin) { fin = true; rewBusy = false; adOpen = false; recompute(); res(!!v); } }
      try {
        if (!B || !B.isInitialized || rewBusy) return done(false);
        if (B.advertisement.isRewardedSupported === false) return done(false);
        rewBusy = true;
        var onState = function (s) {
          if (s === 'opened') { adOpen = true; recompute(); }
          if (s === 'rewarded') got = true;
          if (s === 'closed' || s === 'failed') {
            try { B.advertisement.off(B.EVENT_NAME.REWARDED_STATE_CHANGED, onState); } catch (e) {}
            N.st(function () { done(got); }, 50);
          }
          if (s === 'rewarded') N.st(function () { if (!fin && !adOpen) done(true); }, 1500);
        };
        B.advertisement.on(B.EVENT_NAME.REWARDED_STATE_CHANGED, onState);
        N.st(function () { if (!fin && !adOpen) done(got); }, 20000);
        B.advertisement.showRewarded(placement || undefined);
      } catch (e) { done(false); }
    });
  }
  function rewardedAvailable() { try { return !!(B && B.isInitialized && B.advertisement.isRewardedSupported !== false); } catch (e) { return false; } }

  /* existing Chesz/Ludo portal hook: window.__portal.adBreak(reason) -> Promise */
  W.__portal = { adBreak: function (reason) { if (reason === 'start') return Promise.resolve(false); return showInterstitial(String(reason || 'restart')); } };

  W.KroszPlaygama = {
    ready: markReady, gameplayStart: gameplayStart, gameplayStop: gameplayStop,
    showInterstitial: showInterstitial, showRewarded: showRewarded, rewardedAvailable: rewardedAvailable,
    isPaused: function () { return paused; }, isReady: function () { return ready; },
    isPlaying: function () { return playing; }, log: log,
    bridge: function () { return B; }, version: '1.0.0'
  };

  /* ---------- block outbound navigation (strict portal rule) ---------- */
  function blockOutbound() {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var h = a.getAttribute('href') || '';
      if (/^(https?:)?\/\//i.test(h) || /^(mailto|tel):/i.test(h)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    try { W.open = function () { return null; }; } catch (e) {}
  }

  /* ---------- game script loading ---------- */
  function gameScripts() { return Array.prototype.slice.call(document.querySelectorAll('script[type="application/x-krosz-game"]')); }
  function loadGame() {
    return gameScripts().reduce(function (p, s) {
      return p.then(function () {
        return new Promise(function (res) {
          var n = document.createElement('script');
          if (s.src) { n.src = s.src; n.onload = function () { res(); }; n.onerror = function () { note('failed ' + s.src); res(); }; }
          else { n.text = s.textContent; }
          n.async = false;
          if (s.id) n.id = s.id;
          s.parentNode.insertBefore(n, s.nextSibling);
          if (!s.src) res();
        });
      });
    }, Promise.resolve()).then(function () {
      try { if (B && B.isInitialized && B.setGameLoadingProgress) B.setGameLoadingProgress(80); } catch (e) {}
    });
  }
  function afterGameLoaded() {
    var fired = false;
    function go() { if (fired) return; fired = true; N.raf(function () { N.raf(function () { markReady(); if (typeof W.KroszPlaygamaSetup === 'function') { try { W.KroszPlaygamaSetup(W.KroszPlaygama); } catch (e) { console.error(e); } } }); }); }
    if (document.readyState === 'complete') N.st(go, 0); else W.addEventListener('load', function () { N.st(go, 0); });
    N.st(go, 6000);
  }

  function subscribe() {
    try {
      var E = B.EVENT_NAME;
      B.advertisement.on(E.INTERSTITIAL_STATE_CHANGED, function (s) { note('interstitial ' + s); if (s === 'opened') { adOpen = true; recompute(); } if (s === 'closed' || s === 'failed') { adOpen = false; recompute(); } });
      B.advertisement.on(E.REWARDED_STATE_CHANGED, function (s) { note('rewarded ' + s); if (s === 'opened') { adOpen = true; recompute(); } if (s === 'closed' || s === 'failed' || s === 'rewarded') { if (s !== 'rewarded' || !adOpen) {} if (s !== 'rewarded') { adOpen = false; recompute(); } } });
      B.platform.on(E.PAUSE_STATE_CHANGED, function (p) { platformPaused = !!p; recompute(); });
      B.platform.on(E.AUDIO_STATE_CHANGED, function (a) { platformMuted = !a; applyAudio(); });
      if (E.VISIBILITY_STATE_CHANGED) B.game && B.game.on && B.game.on(E.VISIBILITY_STATE_CHANGED, function (v) { hidden = (v === 'hidden'); recompute(); });
      if (B.platform.isAudioEnabled === false) platformMuted = true;
    } catch (e) { note('subscribe error ' + e); }
    document.addEventListener('visibilitychange', function () { hidden = document.hidden; recompute(); });
    W.addEventListener('blur', function () { /* iframe focus loss is not a reliable hide signal; visibility events cover it */ });
  }

  installTimerHooks();
  trackAudio();

  function boot() {
    blockOutbound();
    B = W.bridge || null;
    var initP;
    if (B && typeof B.initialize === 'function') {
      initP = Promise.race([Promise.resolve().then(function () { return B.initialize(); }), new Promise(function (r) { N.st(r, 8000); })])
        .then(function () { initDone = !!(B && B.isInitialized); note('bridge initialized=' + initDone + ' v=' + (B.version || '?')); })
        .catch(function (e) { note('bridge init failed ' + e); });
    } else { note('bridge missing: running standalone'); initP = Promise.resolve(); }
    initP.then(function () {
      subscribe();
      installShim();
      return preloadStorage();
    }).then(function () {
      try { if (B && B.isInitialized && B.setGameLoadingProgress) B.setGameLoadingProgress(10); } catch (e) {}
      return loadGame();
    }).then(afterGameLoaded).catch(function (e) { note('boot error ' + e); loadGame().then(afterGameLoaded); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
