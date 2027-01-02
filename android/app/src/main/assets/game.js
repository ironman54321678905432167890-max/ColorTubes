/* Color Tubes v5 - UI, game state and effects. Requires logic.js to be loaded first. */
(function () {
  'use strict';

  const Logic = window.ColorTubesLogic;
  const CAP = Logic.CAP;
  const TOTAL_LEVELS = 60;
  const FREE_HINTS = 2;
  const START_UNDO = 5;
  const START_EXTRA = 2;
  const MAX_HISTORY = 400;

  const COLORS = [
    '#e63946', '#2cc96b', '#2b8cff', '#ff9f1c', '#9b5de5', '#f15bb5',
    '#00bbf9', '#8ac926', '#ffd166', '#6c757d', '#f8f9fa', '#a0522d'
  ];
  const SYMBOLS = ['●', '▲', '■', '◆', '★', '♥', '✚', '✖', '⬟', '◈', '◉', '⬢'];

  // Darken a #rrggbb color by factor f (0..1).
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * f);
    const gg = Math.round(((n >> 8) & 255) * f);
    const b = Math.round((n & 255) * f);
    return 'rgb(' + r + ',' + gg + ',' + b + ')';
  }
  // Faceted gem look: bright spot, saturated body, dark rim.
  function gemFill(hex) {
    return 'radial-gradient(circle at 34% 30%, #ffffff 0 4%, ' + hex + ' 16%, ' + shade(hex, 0.72) + ' 58%, ' + shade(hex, 0.3) + ' 100%)';
  }

  const SKINS = [
    { id: 'classic', name: 'Classic Glass', price: 0, ico: '🧪' },
    { id: 'crystal', name: 'Crystal Cyan', price: 100, ico: '💎' },
    { id: 'golden', name: 'Golden Lab', price: 180, ico: '✨' },
    { id: 'neon', name: 'Neon Violet', price: 240, ico: '🔮' },
    { id: 'emerald', name: 'Emerald Glow', price: 300, ico: '🟢' }
  ];

  const DAILY_MOTIFS = [
    { name: 'Cyber Blue Lab', color: '#3888ff' },
    { name: 'Emerald Pulse', color: '#2cc96b' },
    { name: 'Solar Amber', color: '#f5b72f' },
    { name: 'Violet Mist', color: '#9b5de5' },
    { name: 'Crimson Glow', color: '#ff5b62' },
    { name: 'Arctic Prism', color: '#00bbf9' },
    { name: 'Neon Dusk', color: '#f15bb5' }
  ];

  const HINT_LINES = [
    'Start from the glowing tube',
    'Pour it into the gold tube',
    'Smart move spotted!'
  ];

  const ACHIEVEMENTS = [
    { id: 'first', name: 'First Win', desc: 'Clear any level', test: (s) => s.stats.wins >= 1 },
    { id: 'three', name: 'Triple Star', desc: 'Get 3 stars on a level', test: (s) => Object.values(s.stars).some((v) => v === 3) },
    { id: 'nohint', name: 'Pure Mind', desc: 'Clear a level without any hint', test: (s) => s.stats.noHintWins >= 1 },
    { id: 'fast', name: 'Lightning', desc: 'Clear a level in under 30 seconds', test: (s) => s.stats.fastWins >= 1 },
    { id: 'streak3', name: 'Daily Regular', desc: 'Reach a daily streak of 3', test: (s) => (s.daily.streak || 0) >= 3 },
    { id: 'sector1', name: 'Sector 1 Clear', desc: 'Clear levels 1 to 10', test: (s) => s.unlockedLevel > 10 },
    { id: 'campaign', name: 'Campaign Complete', desc: 'Clear level 60', test: (s) => s.unlockedLevel > TOTAL_LEVELS },
    { id: 'collector', name: 'Collector', desc: 'Own 3 tube skins', test: (s) => s.ownedSkins.length >= 3 }
  ];

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  // ---------------------------------------------------------------------------
  // Persistent state (stays on this phone, localStorage)
  // ---------------------------------------------------------------------------
  const STORE_KEY = 'colortubes_v5';
  const LEGACY_KEY = 'colortubes_shivam_v4';

  function freshState() {
    return {
      unlockedLevel: 1,
      coins: 120,
      stars: {},
      best: {},
      done: {},
      ownedSkins: ['classic'],
      activeSkin: 'classic',
      prefs: { sound: true, haptics: 'subtle', colorblind: false },
      tutorialSeen: false,
      daily: { lastPlayed: null, streak: 0, done: {} },
      ach: {},
      stats: { wins: 0, noHintWins: 0, fastWins: 0, hintsUsed: 0 }
    };
  }

  function mergeState(base, p) {
    const out = Object.assign(base, p);
    out.prefs = Object.assign({}, base.prefs, p.prefs || {});
    out.daily = Object.assign({}, base.daily, p.daily || {});
    out.daily.done = p.daily && p.daily.done ? p.daily.done : {};
    out.stats = Object.assign({}, base.stats, p.stats || {});
    out.stars = p.stars || {};
    out.best = p.best || {};
    out.done = p.done || {};
    out.ach = p.ach || {};
    out.ownedSkins = Array.isArray(p.ownedSkins) && p.ownedSkins.length ? p.ownedSkins : ['classic'];
    return out;
  }

  function loadState() {
    try {
      let raw = localStorage.getItem(STORE_KEY);
      if (!raw) raw = localStorage.getItem(LEGACY_KEY); // migrate v4 progress once
      if (raw) return mergeState(freshState(), JSON.parse(raw));
    } catch (e) {}
    return freshState();
  }

  let state = loadState();

  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  const isDone = (lv) => !!(state.done[lv] || state.stars[lv]);

  // ---------------------------------------------------------------------------
  // Dates (daily puzzle is keyed by local date as YYYYMMDD)
  // ---------------------------------------------------------------------------
  function dateToKey(d) {
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
  const todayKey = () => dateToKey(new Date());
  function yesterdayOf(k) {
    const d = new Date(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100);
    d.setDate(d.getDate() - 1);
    return dateToKey(d);
  }

  function recordDaily(key, stars) {
    const d = state.daily;
    if (d.lastPlayed !== key) {
      d.streak = d.lastPlayed === yesterdayOf(key) ? (d.streak || 0) + 1 : 1;
      d.lastPlayed = key;
    }
    d.done[key] = stars;
  }

  // ---------------------------------------------------------------------------
  // Audio, haptics, toasts
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  function tone(f, d = 0.08, t = 'sine', v = 0.07, slide = 0) {
    if (!state.prefs.sound) return;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = t;
    o.frequency.setValueAtTime(f, audioCtx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(80, f + slide), audioCtx.currentTime + d);
    g.gain.setValueAtTime(v, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + d);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + d);
  }

  function sfx(k) {
    if (k === 'select') tone(520, 0.06, 'triangle', 0.07, 90);
    else if (k === 'pour') { tone(360, 0.09, 'sine', 0.08, 170); setTimeout(() => tone(560, 0.08, 'sine', 0.06, 80), 55); }
    else if (k === 'complete') { tone(523, 0.1, 'triangle', 0.09); setTimeout(() => tone(659, 0.12, 'triangle', 0.09), 70); setTimeout(() => tone(784, 0.14, 'triangle', 0.08), 140); }
    else if (k === 'error') tone(170, 0.14, 'sawtooth', 0.06, -40);
    else if (k === 'undo') tone(440, 0.09, 'sine', 0.07, -140);
    else if (k === 'win') [523, 659, 784, 1046, 1318].forEach((x, i) => setTimeout(() => tone(x, 0.24, 'triangle', 0.09), i * 85));
  }

  function haptic(type) {
    const mode = state.prefs.haptics;
    if (mode === 'off') return;
    try {
      if (window.AndroidHaptics && window.AndroidHaptics.vibrate) {
        window.AndroidHaptics.vibrate(type, mode);
        return;
      }
      if (navigator.vibrate) navigator.vibrate(type === 'win' ? [25, 40, 55] : 18);
    } catch (e) {}
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
  }

  let bubbleTimer = null;
  function bubble(msg) {
    const hb = $('hintBubble');
    hb.textContent = msg;
    hb.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => hb.classList.remove('show'), 3200);
  }

  function copyText(text, okMsg) {
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      toast(ok ? okMsg : 'Copy not supported here');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(okMsg), fallback);
    } else {
      fallback();
    }
  }

  function shareText(text) {
    if (window.AndroidShare && window.AndroidShare.shareText) {
      window.AndroidShare.shareText(text);
    } else {
      copyText(text, 'Result copied - paste it anywhere');
    }
  }

  // ---------------------------------------------------------------------------
  // Sparkle and glow effects (canvas). Intentionally loud and shiny.
  // ---------------------------------------------------------------------------
  const fxCanvas = $('fxCanvas');
  const fx = fxCanvas.getContext('2d');
  const parts = [];
  const trails = [];
  const MAX_PARTS = 420;
  let fxRunning = false;
  const spriteCache = {};

  function resizeFx() {
    fxCanvas.width = window.innerWidth;
    fxCanvas.height = window.innerHeight;
  }
  window.addEventListener('resize', () => { resizeFx(); invalidateSparkSpots(); });
  resizeFx();

  // A glow image per color, drawn once. Drawing a cached image is far cheaper than shadowBlur.
  function sprite(color) {
    if (spriteCache[color]) return spriteCache[color];
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const g = c.getContext('2d');
    if (g && g.createRadialGradient) {
      const grd = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.2, color);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 48, 48);
    }
    spriteCache[color] = c;
    return c;
  }

  function ensureFx() {
    if (!fxRunning) {
      fxRunning = true;
      requestAnimationFrame(fxFrame);
    }
  }

  function addPart(x, y, vx, vy, color, r, decay) {
    parts.push({ x, y, vx, vy, color, r, life: 1, decay });
    if (parts.length > MAX_PARTS) parts.splice(0, parts.length - MAX_PARTS);
    ensureFx();
  }

  function spawnBurst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const s = (0.5 + Math.random()) * speed;
      addPart(x, y, Math.cos(a) * s, Math.sin(a) * s - 0.9,
        Math.random() < 0.3 ? '#ffffff' : color,
        2.4 + Math.random() * 3.2, 0.016 + Math.random() * 0.02);
    }
  }

  function spawnRise(x, y, color) {
    addPart(x, y, (Math.random() - 0.5) * 0.7, -0.5 - Math.random() * 1.3,
      color, 1.6 + Math.random() * 2.6, 0.022 + Math.random() * 0.022);
  }

  function fxFrame() {
    fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    fx.globalCompositeOperation = 'lighter';
    for (let i = trails.length - 1; i >= 0; i--) {
      const t = trails[i];
      t.life -= 0.06;
      if (t.life <= 0) { trails.splice(i, 1); continue; }
      const s = t.r * 4 * t.life + 6;
      fx.globalAlpha = t.life * 0.6;
      fx.drawImage(sprite(t.color), t.x - s / 2, t.y - s / 2, s, s);
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05;
      p.vx *= 0.99;
      p.life -= p.decay;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const s = p.r * 7;
      fx.globalAlpha = Math.max(0, p.life);
      fx.drawImage(sprite(p.color), p.x - s / 2, p.y - s / 2, s, s);
    }
    fx.globalAlpha = 1;
    fx.globalCompositeOperation = 'source-over';
    if (parts.length || trails.length) {
      requestAnimationFrame(fxFrame);
    } else {
      fxRunning = false; // nothing to draw: stop the loop until the next effect
    }
  }

  // Positions of balls and complete tubes, read once per board render (no layout
  // reads every frame). Invalidated whenever the board changes.
  let sparkSpots = null;
  function invalidateSparkSpots() { sparkSpots = null; }
  function buildSparkSpots() {
    sparkSpots = { balls: [], tubes: [] };
    document.querySelectorAll('#boardWrap .ball').forEach((b) => {
      const r = b.getBoundingClientRect();
      if (r.width) sparkSpots.balls.push({ x: r.left, y: r.top, w: r.width, h: r.height, c: b.dataset.c || '#ffffff' });
    });
    document.querySelectorAll('#boardWrap .tube.complete').forEach((t) => {
      const r = t.getBoundingClientRect();
      if (r.width) sparkSpots.tubes.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    });
  }

  // Constant twinkle while playing. Fewer, cheaper sparkles than before.

  function celebrate() {
    let n = 0;
    const id = setInterval(() => {
      const x = Math.random() * window.innerWidth;
      const y = window.innerHeight * (0.15 + Math.random() * 0.55);
      spawnBurst(x, y, COLORS[(Math.random() * COLORS.length) | 0], 44, 4.6);
      if (++n >= 10) clearInterval(id);
    }, 170);
  }

  // One ball flying along an arc from one tube to another, leaving a glowing trail.
  function flyOne(fr, tr, col, done) {
    const sz = 38;
    const sx = fr.left + fr.width / 2 - sz / 2;
    const sy = fr.top - 10;
    const ex = tr.left + tr.width / 2 - sz / 2;
    const ey = tr.top + 6;
    const peakY = Math.min(sy, ey) - 90;
    ensureFx();
    const start = performance.now();
    const dur = 300;

    const ball = document.createElement('div');
    ball.className = 'flying-ball';
    ball.style.width = sz + 'px';
    ball.style.height = sz + 'px';
    ball.style.background = 'radial-gradient(circle at 32% 26%, rgba(255,255,255,0.9) 0 15%, ' + col + ' 62%, rgba(8,14,24,0.88) 100%)';
    ball.style.boxShadow = '0 0 26px ' + col + ', inset -5px -6px 10px rgba(0,0,0,0.6)';
    document.body.appendChild(ball);

    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - p, 2.2);
      const x = sx + (ex - sx) * e;
      const y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * peakY + e * e * ey;
      ball.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      trails.push({ x: x + sz / 2, y: y + sz / 2, r: 12, color: col, life: 0.9 });
      if (Math.random() < 0.8) spawnRise(x + sz / 2, y + sz / 2, col);
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        spawnBurst(ex + sz / 2, ey + sz / 2, col, 24, 3.8);
        ball.remove();
        done();
      }
    }
    requestAnimationFrame(step);
  }

  // Balls of one pour fly one after another. `done` runs when the last one lands.
  function pourFx(from, to, colorIdx, count, done) {
    const fEl = document.querySelector('[data-tube="' + from + '"]');
    const tEl = document.querySelector('[data-tube="' + to + '"]');
    if (!fEl || !tEl) { done(); return; }
    const fr = fEl.getBoundingClientRect();
    const tr = tEl.getBoundingClientRect();
    const col = COLORS[colorIdx];
    let landed = 0;
    for (let k = 0; k < count; k++) {
      setTimeout(() => flyOne(fr, tr, col, () => {
        landed++;
        if (landed === count) done();
      }), k * 70);
    }
  }

  function completeFx(idx) {
    const el = document.querySelector('[data-tube="' + idx + '"]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    spawnBurst(r.left + r.width / 2, r.top + r.height / 2, '#46f08c', 46, 4.2);
    spawnBurst(r.left + r.width / 2, r.top + r.height / 2, '#ffd454', 26, 3.2);
  }

  // ---------------------------------------------------------------------------
  // Modals and screens
  // ---------------------------------------------------------------------------
  function openModal(id) { $(id).classList.add('show'); }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('show');
    if (id === 'pauseModal' && G && G.paused && !G.won) resumeGame();
    if (id === 'tutorialModal') {
      state.tutorialSeen = true;
      saveState();
      if (G && G.tutPause) { G.tutPause = false; G.paused = false; G.lastTick = performance.now(); }
    }
  }

  function closeAllModals() {
    $$('.modal-bg.show').forEach((el) => closeModal(el.id));
  }

  function showScreen(name) {
    $('homeScreen').classList.toggle('active', name === 'home');
    $('gameScreen').classList.toggle('active', name === 'game');
    $('navLevels').classList.toggle('active', name === 'home');
  }

  function updateCoins() {
    $('coinCount').textContent = state.coins;
  }

  function applySkinAndPrefs() {
    document.body.className = 'skin-' + (state.activeSkin || 'classic');
    updateCoins();
    $$('[data-pref]').forEach((btn) => {
      const on = String(state.prefs[btn.dataset.pref]) === btn.dataset.val;
      btn.classList.toggle('active', on);
    });
  }

  function setPref(k, v) {
    state.prefs[k] = v;
    saveState();
    applySkinAndPrefs();
    if (G) renderBoard();
    haptic('tick');
  }

  function initAmbient() {
    const motif = DAILY_MOTIFS[(() => {
      const d = new Date();
      return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000) % DAILY_MOTIFS.length;
    })()];
    $('dailyMotifText').textContent = 'Today: ' + motif.name + ' • Offline Ready';
    const bg = $('labBg');
    for (let i = 0; i < 12; i++) {
      const o = document.createElement('div');
      o.className = 'amb-orb';
      const sz = 14 + ((i * 9) % 36);
      o.style.width = sz + 'px';
      o.style.height = sz + 'px';
      o.style.left = ((i * 27) % 96) + '%';
      o.style.background = motif.color;
      o.style.animationDuration = (14 + (i % 6) * 3) + 's';
      o.style.animationDelay = (-i * 1.5) + 's';
      bg.appendChild(o);
    }
  }

  // ---------------------------------------------------------------------------
  // Home: daily card, level path, shop, stats
  // ---------------------------------------------------------------------------
  function renderHome() {
    const key = todayKey();
    const dd = state.daily.done[key];
    $('dailySub').textContent = dd
      ? 'Done today ' + '★'.repeat(dd) + ' • Streak ' + (state.daily.streak || 0)
      : 'New puzzle every day • Streak ' + (state.daily.streak || 0);
    $('dailyGo').textContent = dd ? '✔' : '▶';
    renderPath();
    updateCoins();
  }

  function renderPath() {
    const wrap = $('pathWrap');
    wrap.innerHTML = '';
    const offsets = [0, 54, 74, 54, 0, -54, -74, -54];
    let cur = null;
    const upto = Math.max(TOTAL_LEVELS, state.unlockedLevel + 6);
    for (let lv = 1; lv <= upto; lv++) {
      if (lv === TOTAL_LEVELS + 1) {
        const st = document.createElement('div');
        st.className = 'stage-label';
        st.textContent = 'Endless • Levels 61+';
        wrap.appendChild(st);
      } else if (lv <= TOTAL_LEVELS && ((lv - 1) % 10 === 0)) {
        const st = document.createElement('div');
        st.className = 'stage-label';
        st.textContent = 'Sector ' + (Math.floor((lv - 1) / 10) + 1) + ' • Levels ' + lv + '–' + (lv + 9);
        wrap.appendChild(st);
      }
      const row = document.createElement('div');
      row.className = 'node-row';
      const holder = document.createElement('div');
      holder.className = 'node-holder';
      holder.style.transform = 'translateX(' + offsets[(lv - 1) % offsets.length] + 'px)';
      const done = isDone(lv);
      const isCur = lv === state.unlockedLevel;
      const isLock = lv > state.unlockedLevel;
      if (isCur) {
        const pill = document.createElement('div');
        pill.className = 'tap-pill';
        pill.textContent = 'TAP TO PLAY';
        holder.appendChild(pill);
      }
      const btn = document.createElement('button');
      btn.className = 'lvl-node ' + (isCur ? 'current' : done ? 'done' : 'locked');
      btn.innerHTML = isLock ? '🔒' : ('<span>' + lv + '</span>' + (done && state.stars[lv] ? '<div class="node-stars">' + '★'.repeat(state.stars[lv]) + '</div>' : ''));
      btn.onclick = () => {
        if (isLock) {
          haptic('error');
          toast('Complete Level ' + (lv - 1) + ' first');
        } else {
          haptic('click');
          sfx('select');
          startGame('campaign', lv);
        }
      };
      holder.appendChild(btn);
      row.appendChild(holder);
      wrap.appendChild(row);
      if (isCur) cur = row;
    }
    if (cur) setTimeout(() => cur.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
  }

  function renderShop() {
    const g = $('shopGrid');
    g.innerHTML = '';
    SKINS.forEach((sk) => {
      const owned = state.ownedSkins.includes(sk.id);
      const eq = state.activeSkin === sk.id;
      const c = document.createElement('div');
      c.className = 'shop-card' + (eq ? ' equipped' : '');
      c.innerHTML = '<div style="font-size:28px;">' + sk.ico + '</div><div class="sname">' + sk.name + '</div>';
      const b = document.createElement('button');
      if (eq) {
        b.className = 'mini-btn green';
        b.textContent = 'EQUIPPED';
      } else if (owned) {
        b.className = 'mini-btn';
        b.textContent = 'EQUIP';
        b.onclick = () => {
          state.activeSkin = sk.id;
          saveState();
          applySkinAndPrefs();
          renderShop();
          haptic('click');
        };
      } else {
        b.className = 'mini-btn gold';
        b.textContent = sk.price + ' 🪙';
        b.onclick = () => {
          if (state.coins >= sk.price) {
            state.coins -= sk.price;
            state.ownedSkins.push(sk.id);
            state.activeSkin = sk.id;
            checkAchievements();
            saveState();
            applySkinAndPrefs();
            renderShop();
            toast(sk.name + ' unlocked!');
            haptic('win');
          } else {
            toast('Need ' + sk.price + ' coins');
            haptic('error');
          }
        };
      }
      c.appendChild(b);
      g.appendChild(c);
    });
  }

  function buyPowerup(type, cost) {
    if (!G || G.won || G.busy || G.paused) {
      toast('Open a level first to use power-ups');
      return;
    }
    if (state.coins < cost) {
      toast('Need ' + cost + ' coins');
      haptic('error');
      return;
    }
    state.coins -= cost;
    saveState();
    updateCoins();
    if (type === 'undo') { G.undoLeft += 3; toast('+3 Undos added!'); }
    if (type === 'tube') { G.extraLeft += 1; toast('+1 Extra Tube added!'); }
    closeModal('powerupsModal');
    renderBoard();
    haptic('complete');
  }

  function renderStats() {
    const starVals = Object.values(state.stars);
    const cleared = Object.keys(state.done).length;
    const totalStars = starVals.reduce((a, b) => a + b, 0);
    const rows = [
      ['Levels cleared', cleared + ' / ' + TOTAL_LEVELS],
      ['Total stars', '⭐ ' + totalStars + ' / ' + (TOTAL_LEVELS * 3)],
      ['Unlocked level', String(state.unlockedLevel)],
      ['Wins', String(state.stats.wins)],
      ['Wins without hints', String(state.stats.noHintWins)],
      ['Wins under 30 seconds', String(state.stats.fastWins)],
      ['Daily streak', '🔥 ' + (state.daily.streak || 0)]
    ];
    let html = rows.map((r) => '<div class="stat-row"><span>' + r[0] + '</span><span>' + r[1] + '</span></div>').join('');
    html += '<p class="sub" style="margin-top:12px;">Achievements</p>';
    html += ACHIEVEMENTS.map((a) => {
      const got = !!state.ach[a.id];
      return '<div class="ach-row ' + (got ? '' : 'locked') + '"><span class="ach-ico">' + (got ? '🏅' : '🔒') + '</span><span>' + a.name + '<small>' + a.desc + '</small></span></div>';
    }).join('');
    $('statsBody').innerHTML = html;
  }

  function checkAchievements() {
    ACHIEVEMENTS.forEach((a) => {
      if (!state.ach[a.id] && a.test(state)) {
        state.ach[a.id] = true;
        toast('🏅 Achievement: ' + a.name);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Game state
  // ---------------------------------------------------------------------------
  let G = null;
  let tickTimer = null;
  let ambientOn = true;

  function fmtTime(ms) {
    const s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function starsText(n) {
    return '★'.repeat(n) + '☆'.repeat(3 - n);
  }

  function startGame(mode, lv) {
    closeModal('winModal');
    closeModal('cheatModal');
    closeModal('pauseModal');
    closeModal('powerupsModal');

    const isDaily = mode === 'daily';
    const dayKey = isDaily ? todayKey() : null;
    const cfg = isDaily ? Logic.dailyConfig(dayKey) : Logic.levelConfig(lv);
    const lvl = Logic.generateLevel(cfg);

    G = {
      mode,
      level: isDaily ? 0 : lv,
      dayKey,
      tubes: lvl.tubes.map((t) => t.slice()),
      par: Math.max(1, lvl.par),
      mainCount: cfg.colors,
      base: cfg.colors + cfg.empties,
      history: [],
      undoLeft: START_UNDO,
      extraLeft: START_EXTRA,
      sel: -1,
      moves: 0,
      hintsUsed: 0,
      hintStage: 0,
      hint: null,
      hintFrom: -1,
      hintTo: -1,
      won: false,
      busy: false,
      paused: false,
      tutPause: false,
      elapsed: 0,
      lastTick: performance.now(),
      shareText: ''
    };

    showScreen('game');
    renderBoard();
    startTimer();

    if (!isDaily && lv === 1 && !state.tutorialSeen) {
      G.paused = true;
      G.tutPause = true;
      openModal('tutorialModal');
    }
  }

  function goHome() {
    closeAllModals();
    G = null;
    clearInterval(tickTimer);
    showScreen('home');
    renderHome();
  }

  function startTimer() {
    clearInterval(tickTimer);
    tickTimer = setInterval(tick, 250);
  }

  function tick() {
    if (!G) return;
    const now = performance.now();
    if (!G.paused && !G.won) G.elapsed += now - G.lastTick;
    G.lastTick = now;
    $('timeText').textContent = '⏱ ' + fmtTime(G.elapsed);
  }

  function pauseGame() {
    if (!G || G.won || G.paused) return;
    G.paused = true;
    openModal('pauseModal');
    haptic('tick');
  }

  function resumeGame() {
    if (!G) return;
    G.paused = false;
    G.lastTick = performance.now();
  }

  function pushHistory() {
    G.history.push({
      tubes: G.tubes.map((t) => t.slice()),
      moves: G.moves,
      extraLeft: G.extraLeft
    });
    if (G.history.length > MAX_HISTORY) G.history.shift();
  }

  function clearHint() {
    G.hintStage = 0;
    G.hint = null;
    G.hintFrom = -1;
    G.hintTo = -1;
  }

  function canAct() {
    return !!G && !G.won && !G.busy && !G.paused;
  }

  // ---------------------------------------------------------------------------
  // Player actions
  // ---------------------------------------------------------------------------
  function onTubeTap(i) {
    if (!canAct()) return;
    const tubes = G.tubes;

    if (G.sel === -1) {
      if (tubes[i].length && !Logic.isComplete(tubes[i])) {
        G.sel = i;
        clearHint();
        haptic('tick');
        sfx('select');
        renderBoard();
      }
      return;
    }
    if (G.sel === i) {
      G.sel = -1;
      haptic('tick');
      renderBoard();
      return;
    }

    const cnt = Logic.canPour(tubes, G.sel, i);
    if (cnt > 0) {
      pushHistory();
      const from = G.sel;
      const colorIdx = tubes[from][tubes[from].length - 1];
      G.tubes = Logic.applyPour(tubes, from, i, cnt);
      G.moves++;
      G.sel = -1;
      clearHint();
      G.busy = true;
      const token = G;
      const completed = Logic.isComplete(G.tubes[i]);
      haptic('pour');
      sfx('pour');
      pourFx(from, i, colorIdx, cnt, () => {
        if (G !== token) return;
        G.busy = false;
        if (completed) {
          haptic('complete');
          sfx('complete');
          completeFx(i);
        }
        renderBoard();
        checkWin();
      });
    } else {
      haptic('error');
      sfx('error');
      const el = document.querySelector('[data-tube="' + i + '"]');
      if (el) {
        el.classList.remove('shake');
        void el.offsetWidth;
        el.classList.add('shake');
      }
      G.sel = -1;
      renderBoard();
    }
  }

  function onUndo() {
    if (!canAct() || G.undoLeft <= 0 || !G.history.length) return;
    const snap = G.history.pop();
    G.tubes = snap.tubes;
    G.moves = snap.moves;
    G.extraLeft = snap.extraLeft;
    G.undoLeft--;
    G.sel = -1;
    clearHint();
    pulseBtn('undoBtn', 'anim-undo');
    haptic('click');
    sfx('undo');
    renderBoard();
  }

  function onRestart() {
    if (!G || G.busy) return;
    pulseBtn('restartBtn', 'anim-restart');
    haptic('click');
    sfx('select');
    startGame(G.mode, G.level);
  }

  function onAddTube() {
    if (!canAct() || G.extraLeft <= 0) return;
    pushHistory();
    G.tubes.push([]);
    G.extraLeft--;
    G.sel = -1;
    clearHint();
    pulseBtn('extraBtn', 'anim-extra');
    haptic('click');
    sfx('select');
    renderBoard();
  }

  function onRemoveTube(idx, ev) {
    ev.stopPropagation();
    if (!canAct()) return;
    if (idx < G.base) return; // the starting empty tubes are protected
    if (G.tubes[idx].length) {
      toast('Empty this tube before removing it');
      haptic('error');
      return;
    }
    pushHistory();
    G.tubes.splice(idx, 1);
    G.extraLeft++;
    G.sel = -1;
    clearHint();
    haptic('tick');
    renderBoard();
    toast('Extra tube removed');
  }

  // ---------------------------------------------------------------------------
  // Hints: first tap shows the source tube, second tap shows the destination.
  // The move comes from the solver, so it is always a move that still solves.
  // ---------------------------------------------------------------------------
  function findHintMove() {
    const path = Logic.solve(G.tubes, 20000);
    if (path && path.length) return path[0];
    // Fallback: the legal move that leaves the board least mixed.
    let best = null;
    for (let i = 0; i < G.tubes.length; i++) {
      for (let j = 0; j < G.tubes.length; j++) {
        const cnt = Logic.canPour(G.tubes, i, j);
        if (cnt <= 0) continue;
        const h = Logic.heuristic(Logic.applyPour(G.tubes, i, j, cnt));
        if (!best || h < best.h) best = { from: i, to: j, count: cnt, h };
      }
    }
    return best;
  }

  function onHint() {
    if (!canAct()) return;
    if (G.hintStage === 0) {
      const mv = findHintMove();
      if (!mv) {
        toast('No move found - try UNDO');
        haptic('error');
        return;
      }
      G.hint = mv;
      G.hintStage = 1;
      G.hintFrom = mv.from;
      G.hintTo = -1;
      bubble(HINT_LINES[0]);
      haptic('tick');
      renderBoard();
      return;
    }
    if (G.hintStage === 1) {
      if (G.hintsUsed >= FREE_HINTS) {
        $('cheatMsg').textContent = 'You already used ' + G.hintsUsed + ' hints on this level.';
        openModal('cheatModal');
        haptic('error');
        return;
      }
      revealDestination();
      return;
    }
    // Stage 2: start a new hint.
    clearHint();
    onHint();
  }

  // Hint demo: the whole tube lifts, slides over the target, tips over and pours,
  // then returns. Only an animation: the real board state is not changed.
  let hintDemoClone = null;
  function playHintMove(mv) {
    if (!mv || !G) return;
    const srcEl = document.querySelector('[data-tube="' + mv.from + '"]');
    const dstEl = document.querySelector('[data-tube="' + mv.to + '"]');
    const src = G.tubes[mv.from];
    if (!srcEl || !dstEl || !src || !src.length || !srcEl.animate) return;

    const sr = srcEl.getBoundingClientRect();
    const dr = dstEl.getBoundingClientRect();
    const dx = dr.left - sr.left;
    const dir = dx >= 0 ? 1 : -1;
    const lift = -44;
    const tilt = dir * 80;
    const colorIdx = src[src.length - 1];
    const total = 2200;

    if (hintDemoClone) hintDemoClone.remove(); // only one demo on screen at a time
    const clone = srcEl.cloneNode(true);
    hintDemoClone = clone;
    clone.classList.remove('hint-from', 'hint-to', 'complete', 'shake');
    clone.removeAttribute('data-tube');
    clone.querySelectorAll('.done-tick, .shine, .rm-btn').forEach((n) => n.remove());
    clone.style.cssText = 'position:fixed;left:' + sr.left + 'px;top:' + sr.top + 'px;width:' + sr.width +
      'px;height:' + sr.height + 'px;margin:0;z-index:65;pointer-events:none;transform-origin:50% 0%;';
    document.body.appendChild(clone);
    srcEl.style.opacity = '0.2';

    const at = (x, y, r) => 'translate(' + x + 'px,' + y + 'px) rotate(' + r + 'deg)';
    const anim = clone.animate([
      { transform: at(0, 0, 0), offset: 0 },
      { transform: at(0, lift, 0), offset: 0.16 },
      { transform: at(dx, lift, 0), offset: 0.38 },
      { transform: at(dx, lift, tilt), offset: 0.58 },
      { transform: at(dx, lift, tilt), offset: 0.72 },
      { transform: at(dx, lift, 0), offset: 0.86 },
      { transform: at(0, 0, 0), offset: 1 }
    ], { duration: total, easing: 'ease-in-out', fill: 'none' });

    // The top balls that are poured fade out of the tilted tube.
    const balls = Array.from(clone.querySelectorAll('.ball'));
    balls.slice(Math.max(0, balls.length - mv.count)).forEach((b) => {
      b.animate([
        { opacity: 1, offset: 0 }, { opacity: 1, offset: 0.58 },
        { opacity: 0, offset: 0.66 }, { opacity: 0, offset: 1 }
      ], { duration: total, fill: 'forwards' });
    });

    // The balls fly from the tilted tube into the target while it pours.
    setTimeout(() => {
      const fr = clone.getBoundingClientRect();
      const tr = dstEl.getBoundingClientRect();
      for (let k = 0; k < mv.count; k++) {
        setTimeout(() => flyOne(fr, tr, COLORS[colorIdx], () => {}), k * 90);
      }
    }, total * 0.56);

    anim.onfinish = () => {
      clone.remove();
      if (hintDemoClone === clone) hintDemoClone = null;
      srcEl.style.opacity = '';
    };
  }

  function revealDestination() {
    if (!G || !G.hint) return;
    G.hintsUsed++;
    state.stats.hintsUsed++;
    saveState();
    G.hintStage = 2;
    G.hintTo = G.hint.to;
    bubble(HINT_LINES[1]);
    haptic('click');
    sfx('select');
    renderBoard();
    playHintMove(G.hint);
  }

  function confirmCheatHint() {
    closeModal('cheatModal');
    if (G && G.hintStage === 1) revealDestination();
  }

  function pulseBtn(id, cls) {
    const b = $(id);
    if (!b) return;
    b.classList.remove(cls);
    void b.offsetWidth;
    b.classList.add(cls);
  }

  // ---------------------------------------------------------------------------
  // Win handling and rewards. Coins are paid only once per level (or per day);
  // replays never pay the full reward again.
  // ---------------------------------------------------------------------------
  function checkWin() {
    if (!G || G.won || !Logic.isWin(G.tubes)) return;
    G.won = true;
    const g = G;
    const st = g.moves <= g.par ? 3 : g.moves <= Math.ceil(g.par * 1.6) ? 2 : 1;
    const noHint = g.hintsUsed === 0;
    const fast = g.elapsed < 30000;
    const notes = [];
    let reward = 0;
    let firstClear = false;
    let title;

    if (g.mode === 'campaign') {
      const lv = g.level;
      const prev = state.stars[lv] || 0;
      firstClear = !isDone(lv);
      if (firstClear) {
        reward = 20 + st * 15;
        if (noHint) { reward += 15; notes.push('Fair Play +15'); }
      } else if (st > prev) {
        reward = (st - prev) * 10;
        notes.push('Better stars');
      }
      if (st > prev) state.stars[lv] = st;
      if (!state.best[lv] || g.moves < state.best[lv]) state.best[lv] = g.moves;
      state.done[lv] = true;
      if (lv >= state.unlockedLevel) state.unlockedLevel = lv + 1;
      title = 'Level ' + lv + ' cleared!';
      g.shareText = 'Color Tubes: Level ' + lv + ' cleared with ' + st + ' stars in ' + g.moves + ' moves. Can you beat me?';
    } else {
      const key = g.dayKey;
      if (!state.daily.done[key]) {
        reward = 40 + st * 10;
        recordDaily(key, st);
        notes.push('Streak ' + state.daily.streak);
      } else {
        notes.push('Practice run, no coins');
      }
      title = 'Daily puzzle cleared!';
      g.shareText = 'Color Tubes Daily: ' + st + ' stars in ' + g.moves + ' moves. Can you beat me?';
    }

    state.stats.wins++;
    if (noHint) state.stats.noHintWins++;
    if (fast) state.stats.fastWins++;
    state.coins += reward;
    checkAchievements();
    saveState();
    updateCoins();

    $('winTitle').textContent = title;
    $('winStars').textContent = starsText(st);
    $('winStats').textContent = 'Solved in ' + g.moves + ' moves • ' + fmtTime(g.elapsed);
    let extra = (reward ? '+' + reward + ' coins' : 'No coins this time') + (notes.length ? ' • ' + notes.join(' • ') : '');
    if (firstClear && g.mode === 'campaign' && g.level === TOTAL_LEVELS) {
      extra += '\nCampaign complete! Endless levels unlocked.';
    }
    $('winExtra').textContent = extra;
    $('winNext').textContent = g.mode === 'campaign' ? 'Next Level' : 'Back to Levels';

    haptic('win');
    sfx('win');
    celebrate();
    setTimeout(() => { if (G === g) openModal('winModal'); }, 400);
  }

  function nextLevel() {
    closeModal('winModal');
    if (G && G.mode === 'campaign') startGame('campaign', G.level + 1);
    else goHome();
  }

  // ---------------------------------------------------------------------------
  // Board rendering
  // ---------------------------------------------------------------------------
  function renderTube(t, i, compact) {
    const slot = document.createElement('div');
    slot.className = 'tube-slot' + (G.sel === i ? ' is-sel' : '');

    const d = document.createElement('div');
    const complete = Logic.isComplete(t);
    let cls = 'tube' + (compact ? ' compact' : '');
    if (complete) cls += ' complete';
    if (G.hintFrom === i) cls += ' hint-from';
    if (G.hintTo === i) cls += ' hint-to';
    d.className = cls;
    d.dataset.tube = i;
    d.style.setProperty('--tube-glow', t.length ? COLORS[t[t.length - 1]] + 'bb' : 'rgba(200,225,255,0.45)');
    d.onclick = () => onTubeTap(i);

    if (complete) {
      const tk = document.createElement('div');
      tk.className = 'done-tick';
      tk.textContent = '✓';
      d.appendChild(tk);
      const shine = document.createElement('i');
      shine.className = 'shine';
      d.appendChild(shine);
    }

    if (i >= G.base && t.length === 0) {
      const rm = document.createElement('button');
      rm.className = 'rm-btn';
      rm.textContent = '×';
      rm.title = 'Remove extra tube';
      rm.onclick = (e) => onRemoveTube(i, e);
      slot.appendChild(rm);
    }

    t.forEach((c) => {
      const b = document.createElement('div');
      b.className = 'ball';
      b.dataset.c = COLORS[c];
      b.style.setProperty('--ball-glow', COLORS[c] + 'bb');
      b.style.background = gemFill(COLORS[c]);
      if (state.prefs.colorblind) b.textContent = SYMBOLS[c];
      d.appendChild(b);
    });

    const sh = document.createElement('div');
    sh.className = 'tube-shadow';
    slot.appendChild(d);
    slot.appendChild(sh);
    return slot;
  }

  function renderBoard() {
    if (!G) return;
    invalidateSparkSpots();
    const mainRow = $('mainRow');
    const extraRow = $('extraRow');
    mainRow.innerHTML = '';
    extraRow.innerHTML = '';
    const compact = G.mainCount > 5;
    let hasExtra = false;
    G.tubes.forEach((t, i) => {
      const node = renderTube(t, i, compact);
      if (i < G.mainCount) {
        mainRow.appendChild(node);
      } else {
        hasExtra = true;
        extraRow.appendChild(node);
      }
    });
    $('extraLabel').style.display = hasExtra ? 'block' : 'none';
    extraRow.style.display = hasExtra ? 'flex' : 'none';
    updateHud();
  }

  function updateHud() {
    if (!G) return;
    $('movesText').textContent = 'MOVES: ' + G.moves;
    const free = Math.max(0, FREE_HINTS - G.hintsUsed);
    $('hintsUsedBadge').textContent = free > 0 ? 'FREE HINTS: ' + free + ' LEFT' : 'HINTS: CHEAT MODE';
    $('hintTxt').textContent = free > 0 ? 'HINT (' + free + ')' : 'HINT (CHEAT)';
    $('undoTxt').textContent = 'UNDO (' + G.undoLeft + ')';
    $('undoBtn').disabled = G.undoLeft <= 0 || !G.history.length;
    $('extraTxt').textContent = 'TUBE (' + G.extraLeft + ')';
    $('extraBtn').disabled = G.extraLeft <= 0;
    if (G.mode === 'daily') {
      $('topLevelLabel').textContent = 'DAILY';
      const dd = state.daily.done[G.dayKey] || 0;
      $('topStarsLabel').textContent = starsText(dd);
    } else {
      $('topLevelLabel').textContent = 'LEVEL ' + G.level;
      $('topStarsLabel').textContent = starsText(state.stars[G.level] || 0);
    }
    $('timeText').textContent = '⏱ ' + fmtTime(G.elapsed);
  }

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------
  function bind(id, fn) {
    const el = $(id);
    if (el) el.addEventListener('click', fn);
  }

  function openBackup() {
    $('backupBox').value = JSON.stringify(state);
    openModal('backupModal');
  }

  function restoreBackup() {
    let parsed = null;
    try { parsed = JSON.parse($('backupBox').value); } catch (e) {}
    if (!parsed || typeof parsed !== 'object' || typeof parsed.coins !== 'number') {
      toast('That backup text is not valid');
      return;
    }
    state = mergeState(freshState(), parsed);
    saveState();
    applySkinAndPrefs();
    renderHome();
    closeModal('backupModal');
    toast('Progress restored');
  }

  let resetArmed = 0;
  function onResetClick() {
    const btn = $('resetBtn');
    if (Date.now() - resetArmed > 3000) {
      resetArmed = Date.now();
      btn.textContent = 'Tap again to confirm reset';
      return;
    }
    resetArmed = 0;
    state = freshState();
    saveState();
    btn.textContent = 'Reset progress';
    closeModal('settingsModal');
    goHome();
    applySkinAndPrefs();
    toast('Progress reset');
  }

  function openCreatorWhatsApp() {
    haptic('click');
    const phone = '916202913409';
    const msg = 'Hi Shivam, I have feedback for Color Tubes: ';
    if (window.AndroidWhatsApp && window.AndroidWhatsApp.openChat) {
      const ok = window.AndroidWhatsApp.openChat(phone, msg);
      if (!ok) { toast('WhatsApp not installed'); haptic('error'); }
      return;
    }
    toast('WhatsApp not installed');
  }

  function wire() {
    bind('creatorChip', () => { openModal('creatorModal'); haptic('click'); });
    bind('navCreator', () => { openModal('creatorModal'); haptic('click'); });
    bind('settingsBtn', () => { openModal('settingsModal'); haptic('click'); });
    bind('navPowerups', () => { openModal('powerupsModal'); haptic('click'); });
    bind('navShop', () => { openModal('shopModal'); renderShop(); haptic('click'); });
    bind('navLevels', () => { haptic('click'); goHome(); });
    bind('navStats', () => { renderStats(); openModal('statsModal'); haptic('click'); });

    bind('undoBtn', onUndo);
    bind('restartBtn', onRestart);
    bind('leaveBtn', () => { haptic('click'); sfx('select'); if (G && !G.busy) goHome(); });
    bind('extraBtn', onAddTube);
    bind('hintBtn', onHint);
    bind('pauseBtn', pauseGame);
    bind('dailyCard', () => {
      haptic('click');
      sfx('select');
      if (state.daily.done[todayKey()]) toast('Today\'s puzzle is already cleared. Practice mode: no coins.');
      startGame('daily');
    });

    bind('cheatOk', confirmCheatHint);
    bind('cheatNo', () => closeModal('cheatModal'));
    bind('buyUndo', () => buyPowerup('undo', 40));
    bind('buyTube', () => buyPowerup('tube', 60));

    bind('resumeBtn', () => closeModal('pauseModal'));
    bind('pauseRestart', () => { closeModal('pauseModal'); onRestart(); });
    bind('pauseLeave', () => { closeModal('pauseModal'); goHome(); });

    bind('tutOk', () => closeModal('tutorialModal'));
    bind('howBtn', () => { openModal('tutorialModal'); });
    bind('backupBtn', openBackup);
    bind('copyBackupBtn', () => copyText($('backupBox').value, 'Backup copied'));
    bind('restoreBackupBtn', restoreBackup);
    bind('resetBtn', onResetClick);

    bind('winNext', nextLevel);
    bind('winLevels', () => { closeModal('winModal'); goHome(); });
    bind('winShare', () => {
      if (G && G.shareText) shareText(G.shareText);
    });

    bind('copyPhoneBtn', () => { copyText('6202913409', 'Copied: 6202913409'); haptic('click'); });
    bind('waBtn', openCreatorWhatsApp);

    $$('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });

    $$('[data-pref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.val;
        const v = raw === 'true' ? true : raw === 'false' ? false : raw;
        setPref(btn.dataset.pref, v);
      });
    });

    $$('.modal-bg').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target !== el) return;
        if (el.id === 'winModal' || el.id === 'tutorialModal') return;
        closeModal(el.id);
      });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseGame();
    });
  }

  // Android back button: close the top modal first, then pause or leave the game.
  window.handleAndroidBack = function () {
    const open = $$('.modal-bg.show');
    if (open.length) {
      closeModal(open[open.length - 1].id);
      return true;
    }
    if ($('gameScreen').classList.contains('active')) {
      if (G && G.won) goHome();
      else pauseGame();
      return true;
    }
    return false;
  };

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  wire();
  applySkinAndPrefs();
  initAmbient();
  renderStats();
  showScreen('home');
  renderHome();
})();
