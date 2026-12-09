// 화면. 규칙은 engine.js, 데이터는 data.js에 있다.
(function () {
  'use strict';
  const E = window.SockEngine;
  const D = window.SockData;
  const INK = D.INK, CREAM = '#EFE9D8', BLUE = '#7F9EF5', ORANGE = '#FF4B0F';
  const CARD_COLORS = ['#F5C842', '#F29BBE', '#C9A6E8', CREAM];

  const store = {
    get: function (k) { try { return localStorage.getItem('sock-laundry:' + k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('sock-laundry:' + k, v); } catch (e) {} }
  };
  const params = new URLSearchParams(location.search);
  const PICK = params.get('pick') === '3' ? 3 : 1;

  let progress = { tutorialDone: false, best: {} };
  try { progress = Object.assign(progress, JSON.parse(store.get('progress') || '{}')); } catch (e) {}
  if (!progress.best || typeof progress.best !== 'object') progress.best = {};
  function saveProgress() { store.set('progress', JSON.stringify(progress)); }

  // 화면 상태
  let screen = 'play'; // play | result | menu
  let game = null, customer = null;
  let reveal = { coins: false, combo: false, lost: false };
  let seen = {};
  let bubble = { text: '', queue: [], timer: null };
  let fx = [];
  let mood = 'smile';
  let moodTimer = null, fxTimer = null, resultTimer = null;
  const stage = document.getElementById('stage');

  // ---------- 그리기 도구 ----------
  const SOCK = 'M11 3 H29 V27 L38 35 Q42 43 34 47 Q26 49 20 43 L9 31 Q11 20 11 3 Z';

  function defs() {
    const p = function (id, w, h, body) {
      return '<pattern id="p-' + id + '" width="' + w + '" height="' + h + '" patternUnits="userSpaceOnUse">' + body + '</pattern>';
    };
    const f = 'fill="' + INK + '"';
    const s = 'stroke="' + INK + '" fill="none" stroke-width="1.7" stroke-linecap="round"';
    return '<defs>' +
      '<filter id="wob" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.5"/></filter>' +
      p('stripe', 40, 8, '<rect y="2" width="40" height="3" ' + f + '/>') +
      p('dot', 9, 9, '<circle cx="4.5" cy="4.5" r="1.9" ' + f + '/>') +
      p('heart', 12, 12, '<path d="M6 9.5 L2.5 6 A2.1 2.1 0 0 1 6 3.6 A2.1 2.1 0 0 1 9.5 6 Z" ' + f + '/>') +
      p('star', 12, 12, '<polygon points="6,2 7.4,5 10.5,5.3 8.2,7.4 8.9,10.5 6,8.8 3.1,10.5 3.8,7.4 1.5,5.3 4.6,5" ' + f + '/>') +
      p('check', 12, 12, '<rect width="6" height="6" ' + f + '/><rect x="6" y="6" width="6" height="6" ' + f + '/>') +
      p('zigzag', 12, 9, '<polyline points="0,7 3,2 6,7 9,2 12,7" ' + s + '/>') +
      p('cross', 10, 10, '<path d="M3 5H7M5 3V7" ' + s + '/>') +
      p('ring', 11, 11, '<circle cx="5.5" cy="5.5" r="2.6" ' + s + '/>') +
      p('diamond', 12, 12, '<polygon points="6,2 9.5,6 6,10 2.5,6" ' + f + '/>') +
      p('dash', 12, 7, '<rect x="1" y="2.5" width="6" height="2.2" rx="1" ' + f + '/>') +
      '</defs>';
  }

  function sockSvg(kind, x, y, w, h, opts) {
    opts = opts || {};
    const st = D.sockStyle(kind, customer.set);
    const sx = w / 40, sy = h / 52;
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + sx.toFixed(3) + ' ' + sy.toFixed(3) + ')"' + (opts.opacity ? ' opacity="' + opts.opacity + '"' : '') + '>' +
      '<path d="' + SOCK + '" fill="' + st.color + '"/>' +
      '<path d="' + SOCK + '" fill="url(#p-' + st.pattern + ')"/>' +
      '<path d="' + SOCK + '" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/></g>';
  }

  function text(x, y, size, str, cls, anchor) {
    const lines = String(str).split('\n');
    let out = '';
    for (let i = 0; i < lines.length; i++) {
      out += '<text class="t ' + (cls || '') + '" x="' + x + '" y="' + (y + i * size * 1.25) + '" font-size="' + size + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + '>' + esc(lines[i]) + '</text>';
    }
    return out;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function btn(act, x, y, w, h, fill, label, size) {
    return '<g data-act="' + act + '" role="button" tabindex="0" aria-label="' + esc(label) + '">' +
      '<g filter="url(#wob)"><rect class="btn" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="' + fill + '" stroke="' + INK + '" stroke-width="4"/></g>' +
      text(x + w / 2, y + h / 2 + size * 0.35, size, label, '', 'middle') + '</g>';
  }

  // ---------- 화면 ----------
  function render() {
    let s = '<svg viewBox="0 0 680 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="통순이 세탁소">' + defs();
    s += '<rect width="680" height="420" fill="' + ORANGE + '"/>';
    s += text(26, 44, 28, '통순이 세탁소', 'cream');
    if (customer) s += text(26, 60, 13, customer.name, 'cream');
    s += machine() + table() + lostBox() + bubbleSvg() + fxSvg();
    if (screen === 'result') s += resultSvg();
    if (screen === 'menu') s += menuSvg();
    s += '</svg>';
    stage.innerHTML = s;
  }

  function mouth() {
    if (mood === 'cheer') return '<path d="M122 190 Q151 224 180 190 Z" fill="' + INK + '"/>';
    if (mood === 'oops') return '<path d="M126 204 Q151 188 176 204" fill="none"/>';
    return '<path d="M124 192 Q151 214 178 192" fill="none"/>';
  }

  function machine() {
    let s = '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">';
    s += '<rect x="26" y="70" width="250" height="330" rx="14" fill="' + CREAM + '"/>';
    s += '<line x1="26" y1="108" x2="276" y2="108"/>';
    s += '<circle cx="151" cy="178" r="52" fill="' + BLUE + '"/><circle cx="151" cy="178" r="40" fill="' + CREAM + '" stroke-width="3"/>';
    s += '<circle cx="134" cy="170" r="5" fill="' + INK + '"/><circle cx="168" cy="170" r="5" fill="' + INK + '"/>';
    s += mouth() + '</g>';
    // 위 칸: 코인과 콤보 (처음에는 숨기고 하나씩 보여 준다)
    if (reveal.coins) s += text(40, 96, 17, '코인 ' + game.coins, '');
    if (reveal.combo) s += text(262, 96, 17, game.streak >= 2 ? '콤보 x' + game.streak : '콤보 -', '', 'end');
    // 드럼 줄
    s += '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="4"><rect x="40" y="244" width="222" height="76" rx="8" fill="' + BLUE + '"/></g>';
    s += text(46, 238, 13, '남은 양말 ' + (game ? game.drum.length : 0), '');
    for (let i = 0; i < 6; i++) {
      const x = 48 + i * 35;
      const sock = game && game.drum[i];
      if (!sock) continue;
      const clear = i < game.opts.visible;
      s += clear ? sockSvg(sock.kind, x, 252, 30, 39) : sockSvg(sock.kind, x, 252, 30, 39, { opacity: 0.35 });
      if (clear && i < game.opts.pick) {
        s += '<g data-act="take" data-idx="' + i + '" role="button" tabindex="0" aria-label="양말 꺼내기"><rect x="' + (x - 2) + '" y="248" width="34" height="46" fill="transparent"/></g>';
      }
    }
    s += '<path d="M60 304 L68 296 L76 304 Z" fill="' + INK + '"/>' + text(82, 308, 12, '맨 앞', '');
    // 버튼
    s += btn('take', 40, 336, 104, 46, '#F5C842', '꺼내기', 18);
    if (customer && customer.spins > 0) s += btn('spin', 156, 336, 106, 46, '#F29BBE', '돌리기 ' + game.spinsLeft, 18);
    s += '</g>';
    return s;
  }

  function table() {
    const gx = 306, gy = 70, cw = 113, ch = 110;
    let s = '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"><rect x="' + gx + '" y="' + gy + '" width="' + (cw * 3) + '" height="' + (ch * 2) + '" fill="' + BLUE + '"/>';
    s += '<line x1="' + (gx + cw) + '" y1="' + gy + '" x2="' + (gx + cw) + '" y2="' + (gy + ch * 2) + '"/><line x1="' + (gx + cw * 2) + '" y1="' + gy + '" x2="' + (gx + cw * 2) + '" y2="' + (gy + ch * 2) + '"/><line x1="' + gx + '" y1="' + (gy + ch) + '" x2="' + (gx + cw * 3) + '" y2="' + (gy + ch) + '"/></g>';
    for (let i = 0; i < 6; i++) {
      const sock = game && game.table[i];
      if (!sock) continue;
      const cx = gx + (i % 3) * cw + (cw - 54) / 2, cy = gy + Math.floor(i / 3) * ch + (ch - 70) / 2;
      s += sockSvg(sock.kind, cx, cy, 54, 70);
    }
    return s;
  }

  function lostBox() {
    if (!reveal.lost) return '';
    const lost = game.lost;
    let s = text(306, 322, 14, '외톨이 상자  ' + lost.length + '짝', 'cream');
    const shown = lost.slice(-5);
    for (let i = 0; i < shown.length; i++) {
      const x = 306 + i * 68, n = lost.length - shown.length + i + 1;
      s += '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"><rect x="' + x + '" y="330" width="60" height="76" rx="5" fill="' + CARD_COLORS[(n - 1) % 4] + '"/></g>';
      s += sockSvg(shown[i].kind, x + 14, 340, 32, 42);
      s += text(x + 6, 400, 10, 'NO.' + ('00' + n).slice(-3), '');
    }
    return s;
  }

  function bubbleSvg() {
    if (!bubble.text) return '';
    const click = bubble.queue.length ? ' data-act="next" style="cursor:pointer"' : '';
    return '<g' + click + '><g filter="url(#wob)" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round">' +
      '<path d="M292 14 H654 Q662 14 662 22 V58 Q662 66 654 66 H292 Q284 66 284 58 V22 Q284 14 292 14 Z" fill="' + CREAM + '"/>' +
      '<path d="M284 34 L272 40 L284 46 Z" fill="' + CREAM + '"/></g>' +
      text(298, 38, 16, bubble.text, '') + (bubble.queue.length ? text(648, 60, 11, '눌러서 다음', '', 'end') : '') + '</g>';
  }

  function fxSvg() {
    const now = Date.now();
    let s = '';
    fx.forEach(function (f) { if (f.until > now) s += text(f.x, f.y - (f.until - now) / 40 * 0 - (700 - (f.until - now)) / 25, 20, f.text, 'cream', 'middle'); });
    return s;
  }

  function resultSvg() {
    const g = game, folded = g.folded.length;
    let s = '<rect width="680" height="420" fill="' + INK + '" opacity="0.45"/>';
    s += '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"><rect x="150" y="50" width="380" height="320" rx="14" fill="' + CREAM + '"/></g>';
    s += text(340, 90, 24, customer.name + ' 끝', '', 'middle');
    s += text(340, 128, 30, '★'.repeat(g.stars) + '☆'.repeat(3 - g.stars), '', 'middle');
    s += text(340, 164, 16, '개어 낸 짝  ' + folded + ' / ' + g.totalPairs + '      외톨이 ' + g.lost.length, '', 'middle');
    s += text(340, 188, 16, '최대 콤보 ' + g.maxCombo + '      동전 ' + g.coins, '', 'middle');
    s += text(340, 222, 14, customer.after, '', 'middle');
    const hasNext = customer.id === 'first';
    s += btn('again', hasNext ? 176 : 196, 300, 150, 46, '#F5C842', '다시 하기', 18);
    s += btn(hasNext ? 'next-customer' : 'menu', hasNext ? 354 : 354, 300, 150, 46, '#F29BBE', hasNext ? '다음 손님' : '손님 고르기', 18);
    return s;
  }

  function menuSvg() {
    let s = '<rect width="680" height="420" fill="' + INK + '" opacity="0.45"/>';
    s += '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"><rect x="190" y="80" width="300" height="260" rx="14" fill="' + CREAM + '"/></g>';
    s += text(340, 122, 22, '오늘 손님', '', 'middle');
    s += btn('start-first', 220, 150, 240, 50, '#F5C842', '첫날 빨래 (연습)', 18);
    s += btn('start-student', 220, 214, 240, 50, '#F29BBE', '자취하는 대학생', 18);
    s += text(340, 300, 12, '5막 이야기는 아직 만드는 중이에요', '', 'middle');
    return s;
  }

  // ---------- 통순이 말풍선 ----------
  function say(lines) {
    clearTimeout(bubble.timer);
    bubble.queue = lines.slice(1);
    bubble.text = lines[0] || '';
    schedule();
  }
  function schedule() {
    clearTimeout(bubble.timer);
    if (!bubble.queue.length) return;
    bubble.timer = setTimeout(nextLine, 4800);
  }
  function nextLine() {
    if (!bubble.queue.length) return;
    bubble.text = bubble.queue.shift();
    schedule();
    render();
  }

  function setMood(m, ms) {
    mood = m; clearTimeout(moodTimer);
    moodTimer = setTimeout(function () { mood = 'smile'; render(); }, ms || 900);
  }
  function addFx(x, y, str) {
    fx.push({ x: x, y: y, text: str, until: Date.now() + 700 });
    clearInterval(fxTimer);
    fxTimer = setInterval(function () {
      const now = Date.now();
      fx = fx.filter(function (f) { return f.until > now; });
      render();
      if (!fx.length) clearInterval(fxTimer);
    }, 90);
  }

  // ---------- 게임 진행 ----------
  function startGame(id) {
    clearTimeout(resultTimer);
    customer = D.CUSTOMERS[id];
    const order = customer.order || E.makeOrder(customer.kinds, customer.pairs, Math.floor(Math.random() * 1e6));
    game = E.newGame({ order: order, spins: customer.spins, pick: customer.tutorial ? 1 : PICK, seed: Math.floor(Math.random() * 1e6) });
    reveal = { coins: !customer.tutorial, combo: !customer.tutorial, lost: !customer.tutorial };
    seen = {};
    fx = []; mood = 'smile';
    screen = 'play';
    say(customer.intro);
    render();
  }

  function onEvents(events) {
    events.forEach(function (e) {
      if (e.type === 'fold') {
        const cx = 306 + (e.slot % 3) * 113 + 56, cy = 70 + Math.floor(e.slot / 3) * 110 + 50;
        addFx(cx, cy, e.streak >= 2 ? '짝! 콤보 x' + e.streak : '짝! +' + e.gain);
        setMood('cheer');
        if (customer.tutorial) {
          if (!seen.fold) { seen.fold = 1; reveal.coins = true; say(['짝이 맞으면 바로 개져서\n동전이 나와!']); }
          else if (e.streak >= 2 && !seen.combo) { seen.combo = 1; reveal.combo = true; say(['연달아 개면 콤보야!\n동전이 더 나와.']); }
        }
      } else if (e.type === 'lost' && e.reason === 'overflow') {
        setMood('oops', 1400);
        if (customer.tutorial && !seen.lost) { seen.lost = 1; reveal.lost = true; say(['앗, 탁자가 꽉 차서 하나가 떨어졌네.\n그건... 내가 삼킨 게 아니야. 아마.']); }
      } else if (e.type === 'place' && customer.tutorial) {
        if (game.takes === 1 && !seen.first) { seen.first = 1; say(['좋아. 같은 무늬가 나오면 짝이야.']); }
        else if (game.takes === 5 && !seen.keep) { seen.keep = 1; say(['짝이 안 맞는 건 일단 놔 둬.\n곧 짝이 나올 거야.']); }
      } else if (e.type === 'end') {
        if (customer.tutorial) { reveal.lost = true; reveal.coins = true; reveal.combo = true; }
        endGame();
      }
    });
    render();
  }

  function endGame() {
    const key = customer.id;
    const prev = progress.best[key] || 0;
    if (game.stars > prev) progress.best[key] = game.stars;
    if (customer.tutorial) progress.tutorialDone = true;
    saveProgress();
    resultTimer = setTimeout(function () { screen = 'result'; render(); }, 900);
  }

  function doTake(idx) {
    if (screen !== 'play' || game.over) return;
    onEvents(E.take(game, idx || 0));
  }
  function doSpin() {
    if (screen !== 'play' || game.over || !customer.spins) return;
    if (E.spin(game)) { setMood('cheer', 600); say(['빙글빙글~']); render(); }
    else say([game.spinsLeft <= 0 ? '돌리기는 다 썼어.' : '돌릴 양말이 모자라.']);
  }

  function act(el) {
    const a = el.getAttribute('data-act');
    if (a === 'take') doTake(+el.getAttribute('data-idx') || 0);
    else if (a === 'spin') doSpin();
    else if (a === 'next') nextLine();
    else if (a === 'again') startGame(customer.id);
    else if (a === 'next-customer') startGame('student');
    else if (a === 'menu') { screen = 'menu'; render(); }
    else if (a === 'start-first') startGame('first');
    else if (a === 'start-student') startGame('student');
  }

  // 그림이 90ms마다 다시 그려져서 click 대신 pointerdown으로 받는다(누르는 사이에 그림이 바뀌면 click이 사라진다)
  stage.addEventListener('pointerdown', function (ev) {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const el = ev.target.closest('[data-act]');
    if (el) { ev.preventDefault(); act(el); }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === ' ' || ev.key === 'Enter') {
      const f = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-act]');
      if (f) { ev.preventDefault(); act(f); return; }
      if (screen === 'play') { ev.preventDefault(); doTake(0); }
    } else if (ev.key === 'r' || ev.key === 'R') { doSpin(); }
  });

  // 시작: 연습을 마쳤으면 손님 고르기, 아니면 바로 첫 빨래
  customer = D.CUSTOMERS.first;
  if (progress.tutorialDone) {
    game = E.newGame({ order: [0, 0], spins: 0 });
    screen = 'menu';
    render();
  } else {
    startGame('first');
  }
  window.__sock = { get game() { return game; }, take: doTake, spin: doSpin, start: startGame, get screen() { return screen; } };
})();
