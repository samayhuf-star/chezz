/* Per-game Playgama hooks. Selected by window.KROSZ_PG_CONFIG.profile. */
(function () {
  'use strict';
  var CFG = window.KROSZ_PG_CONFIG || {};
  var css = '#krosz-rw{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid #fbbf24;background:linear-gradient(135deg,#f59e0b,#f97316);color:#1a1000;font:700 15px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer;touch-action:manipulation;margin:4px}' +
    '#krosz-rw[hidden]{display:none!important}' +
    '#krosz-rw-float{position:fixed;right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));z-index:2147483000;box-shadow:0 6px 20px rgba(0,0,0,.35);font-size:13px;min-height:38px;padding:0 12px;border-radius:999px;opacity:.95}' +
    '#krosz-pg-toast{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);background:#111827;color:#fff;padding:10px 16px;border-radius:12px;font:600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;z-index:2147483001;box-shadow:0 6px 20px rgba(0,0,0,.4);pointer-events:none}';
  function injectCss() { var s = document.createElement('style'); s.id = 'krosz-pg-css'; s.textContent = css; document.head.appendChild(s); }
  function toast(msg) { var t = document.getElementById('krosz-pg-toast'); if (!t) { t = document.createElement('div'); t.id = 'krosz-pg-toast'; document.body.appendChild(t); } t.textContent = msg; clearTimeout(t._h); t._h = setTimeout(function () { t.remove(); }, 2200); }
  function mkBtn(label, floating) { var b = document.createElement('button'); b.type = 'button'; b.id = floating ? 'krosz-rw-float' : 'krosz-rw'; if (floating) b.id = 'krosz-rw-float'; b.textContent = label; b.hidden = true; return b; }
  function txt(el) { return (el && (el.innerText || el.textContent) || '').replace(/\s+/g, ' ').trim(); }

  /* ---------------- Klenzer plain-JS games ---------------- */
  function kz(K) {
    var slug = CFG.game;
    var ov = document.getElementById('ov');
    var ovt = document.getElementById('ovt');
    var ended = false, attemptRewardUsed = false;
    var START_TITLES = ['Beat Tiles', 'Block Drop', 'Dodge Rush', 'Echo Memory', 'Flap Hop', 'Snake', 'Stack Tower'];
    var rewardBtn = null;

    function rewardLabel() {
      if (slug === '2048-game') return '\u25B6 Watch ad: Undo & continue';
      if (slug === 'color-sort-game') return '\u25B6 Watch ad: +1 extra tube';
      if (slug === 'minesweeper-game') return '\u25B6 Watch ad: Continue (flag the mine)';
      if (slug === 'wordgrid-game') return '\u25B6 Watch ad: Reveal a letter';
      if (slug === 'echo-memory-game') return '\u25B6 Watch ad: Continue this run';
      return '\u25B6 Watch ad: Continue';
    }
    function rewardPossible() {
      var R = window.__kzReward;
      if (!R || !K.rewardedAvailable()) return false;
      try { return !!R.can(); } catch (e) { return false; }
    }
    function placeRewardButton() {
      if (!rewardBtn) {
        rewardBtn = mkBtn(rewardLabel(), false);
        rewardBtn.addEventListener('click', function () {
          if (!rewardPossible()) return;
          rewardBtn.disabled = true;
          K.showRewarded('continue_' + slug).then(function (ok) {
            rewardBtn.disabled = false;
            if (ok) {
              var done = false; try { done = !!window.__kzReward.apply(); } catch (e) {}
              if (done) { attemptRewardUsed = true; rewardBtn.hidden = true; ended = false; K.gameplayStart(); toast('Reward unlocked!'); }
              else toast('Could not apply the reward');
            } else toast('Ad not completed - no reward');
            refreshReward();
          });
        });
      }
      if (slug === 'wordgrid-game') {
        var row = document.querySelector('.wg .row'); if (row && rewardBtn.parentNode !== row) row.insertBefore(rewardBtn, row.firstChild);
      } else if (ov) {
        var r = ov.querySelector('.row'); if (r && rewardBtn.parentNode !== r) r.appendChild(rewardBtn);
      }
    }
    function refreshReward() { placeRewardButton(); if (rewardBtn) rewardBtn.hidden = !(ended && !attemptRewardUsed && rewardPossible()); }

    function overlayShown() { return ov && ov.classList.contains('show'); }
    function overlayTitle() { return txt(ovt); }
    function isPauseOverlay() { return overlayTitle() === 'Paused'; }
    function isStartOverlay() { return START_TITLES.indexOf(overlayTitle()) >= 0; }

    function onOverlayChange() {
      if (!ov) return;
      if (overlayShown()) {
        if (isPauseOverlay()) { K.gameplayStop(); return; }
        if (isStartOverlay()) { refreshReward(); return; }
        // game over / level cleared / win
        if (!ended) {
          ended = true;
          K.gameplayStop();
          setTimeout(refreshReward, 50);
        }
      } else {
        // overlay hidden => play resumed or new attempt started
        if (ended) {
          ended = false;
          if (rewardBtn) rewardBtn.hidden = true;
          K.showInterstitial('game_over_' + slug).then(function () { K.gameplayStart(); });
        } else {
          K.gameplayStart();
        }
      }
    }
    if (ov) new MutationObserver(onOverlayChange).observe(ov, { attributes: true, attributeFilter: ['class'] });

    // "New game" / restart buttons in the middle of play: natural pause -> interstitial
    ['new', 'restart', 'face'].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener('click', function () { if (K.isPlaying()) { K.gameplayStop(); K.showInterstitial('restart_' + slug); } }, true);
    });
    // first interaction starts gameplay for games without a start overlay
    if (!ov || !overlayShown() || slug === '2048-game') {
      var startOnce = function () { if (!ended) K.gameplayStart(); document.removeEventListener('pointerdown', startOnce, true); document.removeEventListener('keydown', startOnce, true); };
      document.addEventListener('pointerdown', startOnce, true); document.addEventListener('keydown', startOnce, true);
    }

    if (slug === 'wordgrid-game') {
      var seen = '';
      var check = function () {
        var share = document.getElementById('share');
        var fin = share && share.style.display !== 'none';
        var st = fin ? 'end' : 'play';
        if (st === seen) return;
        var prev = seen; seen = st;
        if (fin) { ended = true; attemptRewardUsed = true; K.gameplayStop(); if (prev) K.showInterstitial('round_end_wordgrid'); }
        else if (prev === 'end') { ended = false; K.gameplayStart(); }
      };
      new MutationObserver(check).observe(document.querySelector('.wg') || document.body, { attributes: true, childList: true, subtree: true });
      check();
      var again = document.getElementById('again');
      if (again) again.addEventListener('click', function () { K.gameplayStart(); });
      // rewarded letter reveal
      rewardBtn = mkBtn(rewardLabel(), false);
      rewardBtn.addEventListener('click', function () {
        if (!rewardPossible()) return;
        rewardBtn.disabled = true;
        K.showRewarded('hint_wordgrid').then(function (ok) {
          rewardBtn.disabled = false;
          if (ok) { try { window.__kzReward.apply(); } catch (e) {} attemptRewardUsed = true; toast('Letter revealed!'); }
          else toast('Ad not completed - no reward');
          refreshReward();
        });
      });
      var refreshHint = function () { placeRewardButton(); rewardBtn.hidden = !(!attemptRewardUsed && rewardPossible()); };
      new MutationObserver(refreshHint).observe(document.getElementById('wgrid') || document.body, { childList: true, subtree: true, attributes: true });
      setTimeout(refreshHint, 300);
      var modes = document.getElementById('modes');
      if (modes) modes.addEventListener('click', function () { attemptRewardUsed = false; setTimeout(refreshHint, 200); });
      if (again) again.addEventListener('click', function () { attemptRewardUsed = false; setTimeout(refreshHint, 200); });
    }
    if (slug === 'color-sort-game') {
      // new level resets the once-per-attempt reward
      var lvl = document.getElementById('lvl'), last = txt(lvl);
      if (lvl) new MutationObserver(function () { var v = txt(lvl); if (v !== last) { last = v; attemptRewardUsed = false; } }).observe(lvl, { childList: true, characterData: true, subtree: true });
      var rs = document.getElementById('restart'); if (rs) rs.addEventListener('click', function () { attemptRewardUsed = false; });
    }
  }

  /* ---------------- Expo games (Chesz, Ludo, Twist 21, 2 Patti, klenzer chess/ludo) ---------------- */
  function expo(K) {
    var p = CFG.profile;
    var started = false, ended = false, rewardedUsed = false;
    function leaves() {
      var root = document.getElementById('root');
      var out = [];
      var all = document.querySelectorAll('div,span');
      for (var i = 0; i < all.length; i++) { var e = all[i]; if (e.childElementCount === 0 && e.textContent) out.push(e); }
      return out;
    }
    function has(re) { return leaves().some(function (e) { return re.test(txt(e)); }); }
    function clickText(re) {
      var els = leaves().filter(function (e) { return re.test(txt(e)); });
      if (!els.length) return false;
      var t = els[0].closest('[tabindex],button,[role=button]') || els[0];
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (type) {
        try { t.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window })); } catch (e) {}
      });
      return true;
    }
    var endRe = {
      chesz: /^(Rematch|New opponent)$/,
      'chess-klenzer': /^(Rematch|New opponent)$/,
      ludo: /^Play again$/,
      'ludo-klenzer': /^Play again$/,
      twist21: /^(Next round|New match)$/,
      '2patti': null
    }[p];
    var reward = {
      chesz: { label: '\u25B6 Watch ad: Hint', act: function () { return clickText(/^Hint$/); }, when: function () { return !ended && has(/^Hint$/) && has(/^Undo$/); } },
      'chess-klenzer': { label: '\u25B6 Watch ad: Hint', act: function () { return clickText(/^Hint$/); }, when: function () { return !ended && has(/^Hint$/) && has(/^Undo$/); } },
      ludo: null, 'ludo-klenzer': null,
      twist21: { label: '\u25B6 Watch ad: +500 chips', act: function () { return grantChips(500); }, when: function () { return ended; } },
      '2patti': { label: '\u25B6 Watch ad: +500 chips', act: function () { return grantChips(500); }, when: function () { return ended; } }
    }[p];
    function grantChips(n) {
      // chips are stored by the game in localStorage (now routed to Bridge storage); add bonus and reload to show it
      try {
        var ls = window.localStorage, keys = [], found = null;
        for (var i = 0; i < ls.length; i++) keys.push(ls.key(i));
        for (var j = 0; j < keys.length && !found; j++) {
          var raw = ls.getItem(keys[j]); if (!raw || raw.charAt(0) !== '{') continue;
          try { var o = JSON.parse(raw); var k = ['bank', 'chips', 'balance'].find(function (x) { return typeof o[x] === 'number'; }); if (k) found = { key: keys[j], o: o, k: k }; } catch (e) {}
        }
        if (!found) return false;
        found.o[found.k] += n; ls.setItem(found.key, JSON.stringify(found.o));
        setTimeout(function () { location.reload(); }, 900);
        return true;
      } catch (e) { return false; }
    }
    var btn = null;
    if (reward) {
      btn = mkBtn(reward.label, true);
      document.body.appendChild(btn);
      btn.addEventListener('click', function () {
        btn.disabled = true;
        K.showRewarded('reward_' + p).then(function (ok) {
          btn.disabled = false;
          if (ok) { var done = reward.act(); rewardedUsed = true; btn.hidden = true; toast(done ? 'Reward unlocked!' : 'Reward could not be applied'); }
          else toast('Ad not completed - no reward');
        });
      });
    }
    function refreshBtn() {
      if (!btn) return;
      var show = !rewardedUsed && K.rewardedAvailable() && reward.when();
      btn.hidden = !show;
    }
    function evaluate() {
      if (endRe) {
        var over = has(endRe);
        if (over && !ended) { ended = true; K.gameplayStop(); if (started) K.showInterstitial('match_end_' + p); }
        else if (!over && ended) { ended = false; rewardedUsed = false; }
      }
      refreshBtn();
    }
    var pending = null;
    new MutationObserver(function () { if (pending) return; pending = setTimeout(function () { pending = null; evaluate(); }, 150); }).observe(document.body, { childList: true, subtree: true, characterData: true });

    // gameplay start detection
    if (p === 'chesz' || p === 'chess-klenzer') {
      // existing portal hook: window.__portal.adBreak is called by the game on start/restart (portal builds)
      var tick = function () {
        var inGame = has(/^Undo$/) && has(/^Hint$/);
        if (inGame && !started) { started = true; }
        if (inGame && !ended && !K.isPlaying()) K.gameplayStart();
        if (!inGame && K.isPlaying() && !ended) K.gameplayStop();
      };
      setInterval(tick, 700);
    } else {
      document.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? (e.target.closest('[tabindex],button,[role=button]') || e.target) : e.target;
        var s = txt(t);
        if (p === 'ludo' || p === 'ludo-klenzer') {
          if (/^Play vs/.test(s)) { started = true; setTimeout(function () { K.gameplayStart(); }, 300); }
        } else if (p === 'twist21') {
          if (/^Deal me in$/.test(s)) { started = true; setTimeout(function () { K.gameplayStart(); }, 300); }
        } else if (p === '2patti') {
          if (/^(Play|Start|Deal|New game|Play now)/i.test(s) && !started) { started = true; setTimeout(function () { K.gameplayStart(); }, 300); }
        }
        if (ended && /^(Play again|Play vs.*|Next round|New match|Rematch|New game)$/.test(s)) { /* next attempt */ }
      }, true);
    }
    // klenzer chess/ludo builds have no __portal hook: interstitial on Rematch / Play again taps after a finished game
    if (p === 'chess-klenzer' || p === 'ludo-klenzer' || p === 'twist21' || p === '2patti') {
      document.addEventListener('click', function (e) {
        if (!ended) return;
        var t = e.target && e.target.closest ? (e.target.closest('[tabindex],button,[role=button]') || e.target) : e.target;
        var s = txt(t);
        var re = p === 'chess-klenzer' ? /^(Rematch|New game|New opponent)$/ : p === 'ludo-klenzer' ? /^(Play again|.*Quit)$/ : p === 'twist21' ? /^(Next round|New match)$/ : /^(Next|New|Play|Deal|Continue)/;
        if (re.test(s)) { ended = false; K.showInterstitial('match_end_' + p); }
      }, true);
    }
    setTimeout(evaluate, 800);
  }

  window.KroszPlaygamaSetup = function (K) {
    injectCss();
    if (CFG.profile === 'kz') kz(K); else expo(K);
  };
})();
