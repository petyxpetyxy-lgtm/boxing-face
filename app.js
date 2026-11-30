(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var stage = $('stage');
  var poster = $('poster');
  var damage = $('damage');
  var hint = $('hint');
  var hitsVal = $('hitsVal');
  var comboVal = $('comboVal');
  var comboStat = $('comboStat');
  var timeVal = $('timeVal');
  var hpFill = $('hpFill');
  var hpPct = $('hpPct');
  var bestVal = $('bestVal');
  var muteBtn = $('muteBtn');
  var resetBtn = $('resetBtn');
  var ko = $('ko');
  var koHits = $('koHits');
  var koCombo = $('koCombo');
  var koTime = $('koTime');
  var koBest = $('koBest');
  var againBtn = $('againBtn');

  var MAX_HITS = 12;
  var DAMAGE_PER_HIT = 9;
  var WORDS = ['БАМ!', 'ХРЯСЬ!', 'БУМ!', 'ШЛЁП!', 'ПАК!', 'ТРЕСЬ!', 'ХЛОП!', 'ХРУСТЬ!', 'БАБАХ!'];
  var EYES = [[33, 51], [62, 49]];
  var MOUTH = [47, 68];
  var NOSE = [51, 61];

  var state = {
    hits: 0,
    combo: 0,
    bestCombo: 0,
    hp: 100,
    start: 0,
    running: false,
    lastHit: -9999,
    sound: true,
    ko: false,
    timer: null,
    plasterDone: false,
    shinerL: false,
    shinerR: false,
    lip: false
  };

  var best = { hits: 0, combo: 0 };
  try {
    var saved = JSON.parse(localStorage.getItem('boxingBest') || '{}');
    if (saved && typeof saved === 'object') best = { hits: saved.hits || 0, combo: saved.combo || 0 };
  } catch (e) {}

  /* ============================================================
     ЗВУК
     ============================================================ */
  var ac = null;

  function audio() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac && ac.state === 'suspended') ac.resume().catch(function () {});
    } catch (e) { ac = null; }
    return ac;
  }

  function noiseBuffer(ctx, dur) {
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    }
    return buf;
  }

  function punchSound(power) {
    if (!state.sound) return;
    var ctx = audio();
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime;

    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(180 + Math.random() * 60, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5 + (power || 0) * 0.15, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.28);

    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 0.1);
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500 + Math.random() * 600;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.3, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(lp).connect(ng).connect(ctx.destination);
    src.start(t);
  }

  function gongSound() {
    if (!state.sound) return;
    var ctx = audio();
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime;
    [196, 294, 392, 588].forEach(function (f, i) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22 / (i + 1), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0007, t + 1.7);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1.8);
    });
  }

  /* ============================================================
     ПЕРЧАТКА
     ============================================================ */
  var GLOVE_SVG =
    '<svg class="glove-svg" viewBox="0 0 250 210" xmlns="http://www.w3.org/2000/svg">' +
    '<defs>' +
    '<linearGradient id="glv" x1="0" y1="0" x2="0.45" y2="1">' +
    '<stop offset="0" stop-color="#ff6d78"/><stop offset="0.42" stop-color="#e21f38"/>' +
    '<stop offset="0.78" stop-color="#a50f24"/><stop offset="1" stop-color="#7c0717"/>' +
    '</linearGradient>' +
    '<linearGradient id="cuff" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#fffdf4"/><stop offset="0.6" stop-color="#efe3cc"/>' +
    '<stop offset="1" stop-color="#cdbb9c"/>' +
    '</linearGradient>' +
    '<radialGradient id="shine" cx="0.36" cy="0.3" r="0.52">' +
    '<stop offset="0" stop-color="#ffffff" stop-opacity="0.8"/>' +
    '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/>' +
    '</radialGradient>' +
    '</defs>' +
    '<rect x="6" y="72" width="64" height="86" rx="18" fill="url(#cuff)" stroke="#b39d78" stroke-width="2"/>' +
    '<rect x="18" y="72" width="8" height="86" fill="#d61f33" opacity="0.9"/>' +
    '<rect x="50" y="72" width="8" height="86" fill="#d61f33" opacity="0.9"/>' +
    '<path d="M66 78 C70 48 98 28 136 26 C178 24 214 44 228 78 C242 112 230 144 202 160 C178 174 144 178 114 168 C84 158 60 132 58 104 Z" ' +
    'fill="url(#glv)" stroke="rgba(255,220,160,.5)" stroke-width="2.5"/>' +
    '<path d="M76 122 C58 126 50 148 64 162 C78 176 102 170 110 156 Z" fill="url(#glv)" ' +
    'stroke="rgba(255,220,160,.4)" stroke-width="2"/>' +
    '<path d="M66 78 C70 48 98 28 136 26 C178 24 214 44 228 78" fill="none" ' +
    'stroke="rgba(0,0,0,.16)" stroke-width="3"/>' +
    '<path d="M150 34 C158 50 160 62 158 74" fill="none" stroke="rgba(0,0,0,.2)" ' +
    'stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M182 44 C190 60 192 72 190 84" fill="none" stroke="rgba(0,0,0,.18)" ' +
    'stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M114 34 C120 48 122 60 120 72" fill="none" stroke="rgba(0,0,0,.18)" ' +
    'stroke-width="3" stroke-linecap="round"/>' +
    '<ellipse cx="136" cy="96" rx="86" ry="62" fill="url(#shine)"/>' +
    '</svg>';

  function launchGlove(x, y, fromLeft, onImpact) {
    var g = document.createElement('div');
    g.className = 'glove ' + (fromLeft ? 'from-left' : 'from-right');
    g.innerHTML = GLOVE_SVG;
    document.body.appendChild(g);

    var w = g.offsetWidth || 170;
    var startX = fromLeft ? -w * 1.6 : window.innerWidth + w * 1.6;
    var startY = y + (Math.random() * 46 - 23);

    g.animate([
      {
        transform: 'translate(' + startX + 'px,' + startY + 'px) translate(-50%,-50%) rotate(' +
          (fromLeft ? -26 : 26) + 'deg) scale(.86)',
        opacity: 1
      },
      {
        transform: 'translate(' + (x + (fromLeft ? 62 : -62)) + 'px,' + y + 'px) translate(-50%,-50%) rotate(' +
          (fromLeft ? -6 : 6) + 'deg) scale(.99)',
        opacity: 1,
        offset: 0.74
      },
      {
        transform: 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) rotate(0deg) scale(1.02)',
        opacity: 1
      }
    ], { duration: 150, easing: 'cubic-bezier(.55,0,.9,.4)', fill: 'forwards' });

    var fired = false;
    var exitX = fromLeft ? -w * 2 : window.innerWidth + w * 2;

    function fire() {
      if (fired) return;
      fired = true;
      onImpact();

      g.animate([
        {
          transform: 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) rotate(0deg) scale(1.02)',
          opacity: 1
        },
        {
          transform: 'translate(' + (x + (fromLeft ? -95 : 95)) + 'px,' + (y - 34) + 'px) translate(-50%,-50%) rotate(' +
            (fromLeft ? 15 : -15) + 'deg) scale(.94)',
          opacity: 0.92,
          offset: 0.42
        },
        {
          transform: 'translate(' + exitX + 'px,' + (y - 110) + 'px) translate(-50%,-50%) rotate(' +
            (fromLeft ? 24 : -24) + 'deg) scale(.8)',
          opacity: 0
        }
      ], { duration: 330, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });

      setTimeout(function () { g.remove(); }, 700);
    }

    setTimeout(fire, 150);
  }

  /* ============================================================
     ЭФФЕКТЫ
     ============================================================ */
  function shake() {
    stage.classList.remove('shake');
    void stage.offsetWidth;
    stage.classList.add('shake');
  }

  function showPow(x, y) {
    var p = document.createElement('div');
    p.className = 'pow';
    p.textContent = WORDS[Math.floor(Math.random() * WORDS.length)];
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    var rot = Math.random() * 26 - 13;
    document.body.appendChild(p);
    p.animate([
      { transform: 'translate(-50%,-50%) rotate(' + rot + 'deg) scale(.35)', opacity: 0 },
      { transform: 'translate(-50%,-50%) rotate(' + rot + 'deg) scale(1.08)', opacity: 1, offset: 0.32 },
      { transform: 'translate(-50%,-62%) rotate(' + rot + 'deg) scale(1)', opacity: 1, offset: 0.7 },
      { transform: 'translate(-50%,-95%) rotate(' + rot + 'deg) scale(.9)', opacity: 0 }
    ], { duration: 640, easing: 'cubic-bezier(.2,.9,.3,1)' });
    setTimeout(function () { p.remove(); }, 680);
  }

  function sparks(x, y) {
    for (var i = 0; i < 10; i++) {
      var s = document.createElement('div');
      s.className = 'spark';
      var size = 4 + Math.random() * 6;
      s.style.setProperty('--ss', size.toFixed(1) + 'px');
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      s.style.marginLeft = (-size / 2) + 'px';
      s.style.marginTop = (-size / 2) + 'px';
      document.body.appendChild(s);

      var ang = Math.random() * Math.PI * 2;
      var dist = 40 + Math.random() * 95;
      var dx = Math.cos(ang) * dist;
      var dy = Math.sin(ang) * dist;

      (function (node) {
        node.animate([
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.2)', opacity: 0 }
        ], { duration: 340 + Math.random() * 240, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = function () {
          node.remove();
        };
        setTimeout(function () { node.remove(); }, 800);
      })(s);
    }
  }

  function comboPop(x, y) {
    var el = document.createElement('div');
    el.className = 'combo-pop';
    el.textContent = 'x' + state.combo + '!';
    el.style.left = (x + 34) + 'px';
    el.style.top = (y - 52) + 'px';
    document.body.appendChild(el);
    el.animate([
      { transform: 'translate(0,0) scale(.5)', opacity: 0 },
      { transform: 'translate(6px,-24px) scale(1.1)', opacity: 1, offset: 0.4 },
      { transform: 'translate(10px,-58px) scale(1)', opacity: 0 }
    ], { duration: 720, easing: 'cubic-bezier(.2,.8,.3,1)' });
    setTimeout(function () { el.remove(); }, 760);
  }

  /* ============================================================
     СИНЯКИ
     ============================================================ */
  function placeBruise(cls, px, py, rect, sizeFactor, rot) {
    var el = document.createElement('div');
    el.className = 'bruise ' + cls;
    var size = rect.width * sizeFactor;
    el.style.left = px + '%';
    el.style.top = py + '%';
    el.style.setProperty('--szw', size.toFixed(0) + 'px');
    el.style.setProperty('--szh', (size * (0.78 + Math.random() * 0.36)).toFixed(0) + 'px');
    el.style.setProperty('--rot', (rot !== undefined ? rot : Math.random() * 60 - 30).toFixed(0) + 'deg');
    damage.appendChild(el);
    return el;
  }

  function addBruise(px, py, rect) {
    var nearestEye = null;
    var eyeDist = 1e9;

    for (var i = 0; i < EYES.length; i++) {
      var e = EYES[i];
      var dx = (px - e[0]) / 11;
      var dy = (py - e[1]) / 9;
      var d = dx * dx + dy * dy;
      if (d < eyeDist) { eyeDist = d; nearestEye = e; }
    }

    if (eyeDist < 1) {
      if (nearestEye === EYES[0]) state.shinerL = true; else state.shinerR = true;
      placeBruise('shiner', nearestEye[0], nearestEye[1], rect, 0.2, Math.random() * 40 - 20);
      return;
    }

    var mx = (px - MOUTH[0]) / 9;
    var my = (py - MOUTH[1]) / 6;
    if (mx * mx + my * my < 1) {
      state.lip = true;
      placeBruise('lip-bruise', px, py, rect, 0.24, Math.random() * 30 - 15);
      return;
    }

    var variants = ['b1', 'b2', 'b3', 'b4'];
    placeBruise(variants[Math.floor(Math.random() * variants.length)], px, py, rect, 0.15 + Math.random() * 0.09);
  }

  function addPlaster(rect) {
    var el = document.createElement('div');
    el.className = 'plaster';
    el.style.left = (NOSE[0] + 3) + '%';
    el.style.top = (NOSE[1] + 1) + '%';
    el.style.setProperty('--pw', (rect.width * 0.34).toFixed(0) + 'px');
    el.style.setProperty('--rot', '-16deg');
    damage.appendChild(el);
  }

  function milestone(rect) {
    if (state.hits === 3 && !state.shinerL) {
      state.shinerL = true;
      placeBruise('shiner', EYES[0][0], EYES[0][1], rect, 0.2, -8);
    }
    if (state.hits === 6 && !state.shinerR) {
      state.shinerR = true;
      placeBruise('shiner', EYES[1][0], EYES[1][1], rect, 0.2, 10);
    }
    if (state.hits === 9 && !state.lip) {
      state.lip = true;
      placeBruise('lip-bruise', MOUTH[0], MOUTH[1], rect, 0.24, -6);
    }
    if (state.hits === 11 && !state.plasterDone) {
      state.plasterDone = true;
      addPlaster(rect);
    }
  }

  /* ============================================================
     HUD
     ============================================================ */
  function fmt(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function startTimer() {
    if (state.timer) clearInterval(state.timer);
    state.timer = setInterval(function () {
      var sec = Math.floor((Date.now() - state.start) / 1000);
      timeVal.textContent = fmt(sec);
    }, 250);
  }

  function bestText() {
    return best.hits ? (best.hits + ' / x' + best.combo) : '—';
  }

  function updateHud() {
    hitsVal.textContent = state.hits;
    comboVal.textContent = 'x' + Math.max(1, state.combo);
    comboStat.classList.toggle('hot', state.combo >= 3);

    var pct = Math.round(state.hp);
    hpFill.style.width = pct + '%';
    hpPct.textContent = pct + '%';

    var hue = Math.round(Math.max(0, Math.min(132, pct * 1.32)));
    hpFill.style.background = 'linear-gradient(90deg, hsl(' + hue + ',88%,50%), hsl(' + Math.min(150, hue + 24) + ',92%,62%))';
    hpFill.style.boxShadow = '0 0 14px hsla(' + hue + ',95%,60%,.5)';

    bestVal.textContent = bestText();
  }

  function saveBest() {
    var changed = false;
    if (state.hits > best.hits) { best.hits = state.hits; changed = true; }
    if (state.bestCombo > best.combo) { best.combo = state.bestCombo; changed = true; }
    if (changed) {
      try { localStorage.setItem('boxingBest', JSON.stringify(best)); } catch (e) {}
    }
    bestVal.textContent = bestText();
  }

  /* ============================================================
     УДАР
     ============================================================ */
  function hitAt(pctX, pctY) {
    if (state.ko) return;

    var rect = poster.getBoundingClientRect();
    var px = Math.max(4, Math.min(96, pctX));
    var py = Math.max(4, Math.min(96, pctY));
    var x = rect.left + rect.width * px / 100;
    var y = rect.top + rect.height * py / 100;

    state.hits++;
    state.hp = Math.max(0, 100 - state.hits * DAMAGE_PER_HIT);

    var now = performance.now();
    state.combo = (now - state.lastHit < 1000) ? state.combo + 1 : 1;
    state.lastHit = now;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;

    if (!state.running) {
      state.running = true;
      state.start = Date.now();
      startTimer();
    }

    if (state.hits === 1) hint.classList.add('hide');

    updateHud();

    var fromLeft = px < 50;
    var comboNow = state.combo;

    launchGlove(x, y, fromLeft, function () {
      var r = poster.getBoundingClientRect();
      addBruise(px, py, r);
      milestone(r);
      showPow(x, y);
      sparks(x, y);
      shake();
      punchSound(Math.min(1, comboNow / 5));

      if (comboNow >= 3) comboPop(x, y);
    });

    if (state.hits >= MAX_HITS) setTimeout(showKo, 900);
  }

  /* ============================================================
     НОКАУТ / СБРОС
     ============================================================ */
  function showKo() {
    if (state.ko) return;
    state.ko = true;
    state.running = false;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }

    var sec = state.start ? Math.floor((Date.now() - state.start) / 1000) : 0;
    koHits.textContent = state.hits;
    koCombo.textContent = 'x' + Math.max(1, state.bestCombo);
    koTime.textContent = fmt(sec);
    saveBest();
    koBest.textContent = bestText();

    ko.classList.add('on');
    ko.setAttribute('aria-hidden', 'false');
    gongSound();
  }

  function reset() {
    state.hits = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.hp = 100;
    state.ko = false;
    state.running = false;
    state.lastHit = -9999;
    state.plasterDone = false;
    state.shinerL = false;
    state.shinerR = false;
    state.lip = false;

    if (state.timer) { clearInterval(state.timer); state.timer = null; }

    damage.innerHTML = '';
    ko.classList.remove('on');
    ko.setAttribute('aria-hidden', 'true');
    hint.classList.remove('hide');
    timeVal.textContent = '0:00';
    updateHud();
  }

  /* ============================================================
     СОБЫТИЯ
     ============================================================ */
  poster.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    audio();
    var r = poster.getBoundingClientRect();
    var px = (e.clientX - r.left) / r.width * 100;
    var py = (e.clientY - r.top) / r.height * 100;
    hitAt(px, py);
  });

  poster.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      var pts = [[40, 52], [60, 50], [48, 66], [35, 60], [64, 58]];
      var p = pts[state.hits % pts.length];
      hitAt(p[0], p[1]);
    }
  });

  poster.addEventListener('dragstart', function (e) { e.preventDefault(); });
  poster.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  muteBtn.addEventListener('click', function () {
    state.sound = !state.sound;
    muteBtn.textContent = state.sound ? '🔊' : '🔇';
    muteBtn.setAttribute('aria-label', state.sound ? 'Звук включён' : 'Звук выключен');
  });

  resetBtn.addEventListener('click', reset);
  againBtn.addEventListener('click', reset);

  /* ============================================================
     ПЫЛЬ В ЗАЛЕ
     ============================================================ */
  (function () {
    var dust = $('dust');
    if (!dust) return;
    for (var i = 0; i < 26; i++) {
      var d = document.createElement('i');
      d.style.left = (Math.random() * 100).toFixed(2) + '%';
      d.style.top = (35 + Math.random() * 70).toFixed(2) + '%';
      d.style.setProperty('--d', (9 + Math.random() * 12).toFixed(1) + 's');
      d.style.setProperty('--dl', (-Math.random() * 18).toFixed(1) + 's');
      d.style.setProperty('--dx', (Math.random() * 90 - 45).toFixed(0) + 'px');
      d.style.animationDelay = 'var(--dl)';
      d.style.opacity = '0';
      dust.appendChild(d);
    }
  })();

  /* ============================================================
     СТАРТ
     ============================================================ */
  updateHud();

  /* отладка для скриншотов: ?hits=N, ?ko, ?still */
  var q = new URLSearchParams(location.search);
  if (q.get('still') !== null) document.body.classList.add('no-anim');
  var seq = [
    [40, 52], [60, 50], [48, 66], [35, 60], [65, 58], [49, 79],
    [44, 45], [55, 70], [52, 61], [38, 63], [62, 64], [47, 68]
  ];

  if (q.get('ko') !== null && q.get('ko') !== '') {
    var ki = 0;
    var kiv = setInterval(function () {
      var p = seq[ki % seq.length];
      hitAt(p[0], p[1]);
      ki++;
      if (ki >= MAX_HITS) clearInterval(kiv);
    }, 200);
  } else {
    var n = parseInt(q.get('hits') || '0', 10);
    if (n > 0) {
      var hi = 0;
      var hiv = setInterval(function () {
        var p = seq[hi % seq.length];
        hitAt(p[0], p[1]);
        hi++;
        if (hi >= n) clearInterval(hiv);
      }, 200);
    }
  }
})();
