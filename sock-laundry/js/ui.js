// 화면. 규칙은 engine.js, 데이터는 data.js에 있다.
(function () {
  'use strict';
  const E = window.SockEngine;
  const D = window.SockData;
  const INK = D.INK, CREAM = '#EFE9D8', BLUE = '#7F9EF5', ORANGE = '#FF4B0F', YELLOW = '#F5C842', PINK = '#F29BBE';
  const CARD_COLORS = [YELLOW, PINK, '#C9A6E8', CREAM];

  const store = {
    get: function (k) { try { return localStorage.getItem('sock-laundry:' + k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('sock-laundry:' + k, v); } catch (e) {} }
  };
  const params = new URLSearchParams(location.search);
  const PICK = params.get('pick') === '3' ? 3 : 1;

  let progress = { tutorialDone: false, best: {}, done: [], bestFolded: {}, lostBy: {}, lostSocks: {} };
  try { progress = Object.assign(progress, JSON.parse(store.get('progress') || '{}')); } catch (e) {}
  if (!progress.best || typeof progress.best !== 'object') progress.best = {};
  if (!Array.isArray(progress.done)) progress.done = [];
  if (!progress.bestFolded || typeof progress.bestFolded !== 'object') progress.bestFolded = {};
  if (!progress.lostBy || typeof progress.lostBy !== 'object') progress.lostBy = {};
  if (!progress.lostSocks || typeof progress.lostSocks !== 'object') progress.lostSocks = {};
  function returnedTotal() { return Object.keys(progress.bestFolded).reduce(function (a, k) { return a + progress.bestFolded[k]; }, 0); }
  function lostTotal() { return Object.keys(progress.lostBy).reduce(function (a, k) { return a + progress.lostBy[k]; }, 0); }
  function nextAct() { for (let i = 0; i < D.ACTS.length; i++) if (progress.done.indexOf(D.ACTS[i]) < 0) return D.ACTS[i]; return null; }
  // 외톨이 도감: NO.001은 첫날 외톨이 상자에 처음 들어간 크림색 줄무늬로 늘 정해져 있다. 나머지는 판마다 놓친 양말 모양이 모인다.
  function bookCards() {
    const K = D.KEY_SOCK, seenK = {}, list = [{ set: K.set, kind: K.kind, from: 'first' }];
    seenK[K.set + ':' + K.kind] = 1;
    D.ACTS.forEach(function (id) {
      if (D.CUSTOMERS[id].finale) return;
      (progress.lostSocks[id] || []).forEach(function (x) {
        const k = x.set + ':' + x.kind;
        if (!seenK[k]) { seenK[k] = 1; list.push({ set: x.set, kind: x.kind, from: id }); }
      });
    });
    return list;
  }
  function saveProgress() { store.set('progress', JSON.stringify(progress)); }

  // ---------- 상태 ----------
  let screen = 'menu'; // story | play | book | result | menu
  let bookPage = 0;
  let game = null, customer = D.CUSTOMERS.first;
  let story = { panels: [], i: 0, after: 'play' };
  let reveal = { coins: false, combo: false, lost: false };
  let seen = {};
  let guide = null; // front | table | lost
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
    const st = D.sockStyle(kind, opts.set || customer.set);
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (w / 40).toFixed(3) + ' ' + (h / 52).toFixed(3) + ')"' + (opts.opacity ? ' opacity="' + opts.opacity + '"' : '') + '>' +
      '<path d="' + SOCK + '" fill="' + st.color + '"/>' +
      '<path d="' + SOCK + '" fill="url(#p-' + st.pattern + ')"/>' +
      '<path d="' + SOCK + '" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      (!opts.set && game && game.opts.smelly.indexOf(kind) >= 0 ? stink() : '') + '</g>';
  }

  // 냄새 표시: 양말 위로 올라가는 초록 물결 세 줄
  function stink() {
    const l = function (x) { return '<path d="M' + x + ' 0 q-4 -4 0 -8 q4 -4 0 -8" fill="none" stroke="#3B9A55" stroke-width="2.6" stroke-linecap="round"/>'; };
    return l(14) + l(21) + l(28);
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // 여러 줄 글자. 줄 간격은 글자 크기의 1.3배로 고정한다.
  function text(x, y, size, str, cls, anchor) {
    const lines = String(str).split('\n');
    let out = '';
    for (let i = 0; i < lines.length; i++) {
      out += '<text class="t ' + (cls || '') + '" x="' + x + '" y="' + (y + i * size * 1.3) + '" font-size="' + size + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + '>' + esc(lines[i]) + '</text>';
    }
    return out;
  }

  function box(x, y, w, h, fill, r, sw) {
    return '<g filter="url(#wob)"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 8) + '" fill="' + fill + '" stroke="' + INK + '" stroke-width="' + (sw || 4) + '"/></g>';
  }

  function btn(act, x, y, w, h, fill, label, size) {
    return '<g data-act="' + act + '" role="button" tabindex="0" aria-label="' + esc(label) + '">' +
      box(x, y, w, h, fill, 8, 4) + text(x + w / 2, y + h / 2 + size * 0.34, size, label, '', 'middle') + '</g>';
  }

  // 통순이 얼굴. 둥근 창에 점 눈과 입. k는 크기 배율.
  function face(cx, cy, k, m) {
    const mo = m === 'cheer' ? '<path d="M' + (cx - 29 * k) + ' ' + (cy + 12 * k) + ' Q' + cx + ' ' + (cy + 46 * k) + ' ' + (cx + 29 * k) + ' ' + (cy + 12 * k) + ' Z" fill="' + INK + '"/>'
      : m === 'oops' ? '<path d="M' + (cx - 23 * k) + ' ' + (cy + 26 * k) + ' Q' + cx + ' ' + (cy + 8 * k) + ' ' + (cx + 25 * k) + ' ' + (cy + 26 * k) + '" fill="none"/>'
      : '<path d="M' + (cx - 27 * k) + ' ' + (cy + 14 * k) + ' Q' + cx + ' ' + (cy + 38 * k) + ' ' + (cx + 27 * k) + ' ' + (cy + 14 * k) + '" fill="none"/>';
    return '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (52 * k) + '" fill="' + BLUE + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + (40 * k) + '" fill="' + CREAM + '" stroke-width="3"/>' +
      '<circle cx="' + (cx - 17 * k) + '" cy="' + (cy - 8 * k) + '" r="' + (5 * k) + '" fill="' + INK + '"/><circle cx="' + (cx + 17 * k) + '" cy="' + (cy - 8 * k) + '" r="' + (5 * k) + '" fill="' + INK + '"/>' + mo + '</g>';
  }

  // 깜박이는 안내 테두리
  function ring(x, y, w, h) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="none" stroke="' + YELLOW + '" stroke-width="5" stroke-dasharray="10 6" pointer-events="none">' +
      '<animate attributeName="stroke-opacity" values="1;0.25;1" dur="1.1s" repeatCount="indefinite"/></rect>';
  }

  // ---------- 화면 배치 (viewBox 680x420) ----------
  // 머리글 0~76 | 세탁기 x26~276, y84~404 | 탁자 x306~645, y84~284 | 외톨이 상자 x306~650, y306~404
  function render() {
    let s = '<svg viewBox="0 0 680 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="통순이 세탁소">' + defs();
    s += '<rect width="680" height="420" fill="' + ORANGE + '"/>';
    if (screen === 'play' || screen === 'result' || screen === 'book') {
      s += text(26, 38, 26, '통순이 세탁소', 'cream');
      s += text(26, 62, 15, goalLine(), 'cream');
      s += machine() + table() + lostBox() + guideSvg() + bubbleSvg() + fxSvg();
    }
    if (screen === 'book') s += bookSvg();
    if (screen === 'story') s += storySvg();
    if (screen === 'result') s += resultSvg();
    if (screen === 'menu') s += menuSvg();
    s += '</svg>';
    stage.innerHTML = s;
  }

  function goalLine() {
    if (customer.finale) return customer.name + '   ' + (game.won ? '짝을 찾았어요' : game.open ? '문이 열렸어요! 도감을 뒤져요' : '문 열기까지 ' + game.folded.length + ' / ' + customer.goal);
    return customer.name + '   ' + (customer.unit || '짝') + ' ' + game.folded.length + ' / ' + game.totalPairs;
  }

  function machine() {
    let s = box(26, 84, 250, 320, CREAM, 14, 4);
    s += '<line x1="26" y1="122" x2="276" y2="122" stroke="' + INK + '" stroke-width="4"/>';
    if (reveal.coins) s += text(40, 109, 17, '코인 ' + game.coins, '');
    if (reveal.combo) s += text(262, 109, 17, game.streak >= 2 ? '콤보 x' + game.streak : '콤보 -', '', 'end');
    s += face(151, 188, 1, mood);
    s += text(40, 262, 14, '남은 양말 ' + game.drum.length, '');
    s += box(40, 270, 222, 66, BLUE, 8, 4);
    for (let i = 0; i < 6; i++) {
      const x = 48 + i * 35, sock = game.drum[i];
      if (!sock) continue;
      const clear = i < game.opts.visible;
      s += sockSvg(sock.kind, x, 276, 28, 36, clear ? null : { opacity: 0.35 });
      if (clear && i < game.opts.pick) {
        s += '<g data-act="take" data-idx="' + i + '" role="button" tabindex="0" aria-label="양말 꺼내기"><rect x="' + (x - 2) + '" y="272" width="33" height="44" fill="transparent"/></g>';
      }
    }
    s += '<path d="M56 324 L63 317 L70 324 Z" fill="' + INK + '"/>' + text(76, 328, 12, '맨 앞', '');
    if (customer.finale) {
      const can = game.open && !game.won && game.digsLeft > 0;
      s += btn('take', 40, 350, 68, 44, YELLOW, '꺼내기', 16) + btn('spin', 116, 350, 68, 44, PINK, '돌리기 ' + game.spinsLeft, 14);
      s += btn('book-open', 192, 350, 70, 44, can ? '#C9A6E8' : CREAM, '뒤지기 ' + game.digsLeft, 14);
      return s;
    }
    s += btn('take', 40, 350, 104, 44, YELLOW, '꺼내기', 18);
    if (customer.spins > 0) s += btn('spin', 156, 350, 106, 44, PINK, '돌리기 ' + game.spinsLeft, 18);
    return s;
  }

  function table() {
    const gx = 306, gy = 84, cw = 113, ch = 100;
    let s = '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"><rect x="' + gx + '" y="' + gy + '" width="' + (cw * 3) + '" height="' + (ch * 2) + '" fill="' + BLUE + '"/>';
    s += '<line x1="' + (gx + cw) + '" y1="' + gy + '" x2="' + (gx + cw) + '" y2="' + (gy + ch * 2) + '"/><line x1="' + (gx + cw * 2) + '" y1="' + gy + '" x2="' + (gx + cw * 2) + '" y2="' + (gy + ch * 2) + '"/><line x1="' + gx + '" y1="' + (gy + ch) + '" x2="' + (gx + cw * 3) + '" y2="' + (gy + ch) + '"/></g>';
    for (let i = 0; i < 6; i++) {
      const sock = game.table[i];
      if (!sock) continue;
      const cx = gx + (i % 3) * cw, cy = gy + Math.floor(i / 3) * ch;
      s += sockSvg(sock.kind, cx + (cw - 50) / 2, cy + (ch - 65) / 2 - (sock.fixed ? 6 : 0), 50, 65, sock.set ? { set: sock.set } : null);
      if (sock.fixed) s += '<rect x="' + (cx + 4) + '" y="' + (cy + 4) + '" width="' + (cw - 8) + '" height="' + (ch - 8) + '" rx="6" fill="none" stroke="' + YELLOW + '" stroke-width="4"/>' + text(cx + cw / 2, cy + ch - 9, 12, '할머니 양말', '', 'middle');
    }
    return s;
  }

  function lostBox() {
    if (!reveal.lost) return '';
    const lost = game.lost;
    let s = text(306, 322, 15, '외톨이 상자   ' + lost.length + '짝', 'cream');
    const shown = lost.slice(-5);
    for (let i = 0; i < shown.length; i++) {
      const x = 306 + i * 68, n = lost.length - shown.length + i + 1;
      s += box(x, 332, 60, 72, CARD_COLORS[(n - 1) % 4], 5, 3.5);
      s += sockSvg(shown[i].kind, x + 15, 338, 30, 39);
      s += text(x + 30, 396, 10, 'NO.' + ('00' + n).slice(-3), '', 'middle');
    }
    return s;
  }

  function guideSvg() {
    if (screen !== 'play' || !guide) return '';
    if (guide === 'front') return ring(36, 266, 52, 76) + ring(36, 346, 112, 52);
    if (guide === 'table') return ring(300, 78, 351, 212);
    if (guide === 'lost') return ring(300, 306, 354, 102);
    if (guide === 'dig') return ring(186, 344, 82, 56);
    return '';
  }

  function bubbleSvg() {
    if (!bubble.text || screen !== 'play') return '';
    const more = bubble.queue.length > 0;
    return '<g' + (more ? ' data-act="next" style="cursor:pointer"' : '') + '>' +
      '<g filter="url(#wob)" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round">' +
      '<path d="M292 8 H654 Q662 8 662 16 V62 Q662 70 654 70 H292 Q284 70 284 62 V16 Q284 8 292 8 Z" fill="' + CREAM + '"/>' +
      '<path d="M284 30 L271 38 L284 46 Z" fill="' + CREAM + '"/></g>' +
      text(300, 34, 16, bubble.text, '') + (more ? text(650, 62, 11, '눌러서 다음', '', 'end') : '') + '</g>';
  }

  function fxSvg() {
    const now = Date.now();
    let s = '';
    fx.forEach(function (f) {
      if (f.until > now) s += text(f.x, f.y - (700 - (f.until - now)) / 22, 20, f.text, 'cream stroke', 'middle');
    });
    return s;
  }

  // ---------- 이야기 장면 ----------
  function storySvg() {
    const p = story.panels[story.i], n = story.panels.length;
    let s = '<rect width="680" height="420" fill="' + INK + '" opacity="0.55"/>' + box(40, 40, 600, 340, CREAM, 16, 4);
    s += p.howto ? howtoSvg(p) : ((p.demo ? demoSvg(p.demo) : face(150, 190, 1.35, p.mood)) + text(268, 128, 24, p.title, '') + text(268, 176, 19, p.lines.join('\n'), ''));
    for (let i = 0; i < n; i++) s += '<circle cx="' + (340 + (i - (n - 1) / 2) * 18) + '" cy="354" r="5" fill="' + (i === story.i ? INK : BLUE) + '" stroke="' + INK + '" stroke-width="2"/>';
    s += btn('story-next', 500, 318, 120, 42, YELLOW, story.i === n - 1 ? (story.after === 'result' ? '결과 보기' : story.after === 'menu' ? '처음 화면' : '시작') : '다음', 18);
    if (story.i < n - 1) s += '<g data-act="story-skip" role="button" tabindex="0" aria-label="건너뛰기">' + text(60, 346, 14, '건너뛰기', '') + '</g>';
    return s;
  }

  function bookSvg() {
    const cards = bookCards(), per = 8, pages = Math.max(1, Math.ceil(cards.length / per));
    if (bookPage >= pages) bookPage = pages - 1;
    const K = D.KEY_SOCK;
    let s = '<rect width="680" height="420" fill="' + INK + '" opacity="0.55"/>' + box(36, 16, 608, 388, CREAM, 16, 4);
    s += text(340, 50, 22, '통순이 뱃속 도감', '', 'middle') + text(340, 72, 14, '할머니 양말과 같은 짝을 골라요', '', 'middle');
    s += sockSvg(K.kind, 56, 24, 22, 29, { set: K.set }) + text(48, 76, 12, '할머니 양말', '');
    for (let i = 0; i < per; i++) {
      const idx = bookPage * per + i, c = cards[idx];
      if (!c) break;
      const x = 66 + (i % 4) * 140, y = 88 + Math.floor(i / 4) * 122;
      const used = game.dug.indexOf(c.set + ':' + c.kind) >= 0;
      s += '<g' + (used ? ' opacity="0.35"' : ' data-act="dig" data-idx="' + idx + '" role="button" tabindex="0" aria-label="도감 ' + (idx + 1) + '번 고르기"') + '>' +
        box(x, y, 128, 112, CARD_COLORS[idx % 4], 6, 3.5) + sockSvg(c.kind, x + 46, y + 10, 36, 47, { set: c.set }) +
        text(x + 64, y + 78, 13, 'NO.' + ('00' + (idx + 1)).slice(-3), '', 'middle') + text(x + 64, y + 98, 11, D.CUSTOMERS[c.from].name, '', 'middle') + '</g>';
    }
    if (pages > 1) {
      s += btn('book-prev', 66, 340, 90, 44, YELLOW, '이전', 16) + btn('book-next', 166, 340, 90, 44, YELLOW, '다음', 16);
      s += text(300, 368, 14, (bookPage + 1) + ' / ' + pages, '');
    }
    s += btn('book-close', 500, 340, 114, 44, PINK, '닫기', 16);
    return s;
  }

  function demoSvg(kind) {
    let s = '';
    if (kind === 'door') {
      s += sockSvg(4, 100, 140, 46, 60, { set: 'color' }) + '<rect x="84" y="128" width="78" height="86" rx="6" fill="none" stroke="' + YELLOW + '" stroke-width="4"/>' + text(122, 240, 14, '탁자 한 칸을 차지해요', '', 'middle');
    } else if (kind === 'smelly') {
      s += sockSvg(0, 74, 150, 46, 60) + sockSvg(4, 140, 150, 46, 60) + text(130, 250, 14, '오른쪽이 냄새 양말', '', 'middle');
    } else {
      s += sockSvg(0, 62, 160, 40, 52) + sockSvg(0, 112, 160, 40, 52) + sockSvg(0, 162, 160, 40, 52);
      s += text(132, 250, 14, '세 짝 → 한 세트', '', 'middle');
    }
    return s;
  }

  function howtoSvg(p) {
    let s = text(340, 84, 22, p.title, '', 'middle');
    const rows = [
      { y: 108, lines: ['드럼 맨 앞 양말을 눌러', '탁자에 올려요'] },
      { y: 172, lines: ['같은 무늬 두 개가 모이면', '바로 개져서 동전이 돼요'] },
      { y: 236, lines: ['탁자는 6칸이에요. 꽉 차면', '오래된 양말은 외톨이 상자로'] }
    ];
    rows.forEach(function (r, i) {
      s += '<circle cx="68" cy="' + (r.y + 26) + '" r="12" fill="' + YELLOW + '" stroke="' + INK + '" stroke-width="3"/>' + text(68, r.y + 32, 15, String(i + 1), '', 'middle');
      s += text(270, r.y + 22, 17, r.lines.join('\n'), '');
    });
    s += box(92, 116, 96, 44, BLUE, 6, 3) + sockSvg(0, 98, 120, 22, 29) + sockSvg(1, 124, 120, 22, 29) + sockSvg(2, 150, 120, 22, 29);
    s += text(204, 144, 22, '→', '') + box(226, 116, 34, 44, BLUE, 4, 3) + sockSvg(0, 232, 121, 22, 29);
    s += sockSvg(0, 96, 180, 26, 34) + sockSvg(0, 130, 180, 26, 34) + text(168, 206, 22, '→', '');
    s += '<circle cx="222" cy="198" r="19" fill="' + YELLOW + '" stroke="' + INK + '" stroke-width="3"/>' + text(222, 204, 14, '+10', '', 'middle');
    for (let k = 0; k < 6; k++) s += '<rect x="' + (92 + (k % 3) * 24) + '" y="' + (244 + Math.floor(k / 3) * 22) + '" width="24" height="22" fill="' + BLUE + '" stroke="' + INK + '" stroke-width="2.5"/>';
    s += text(172, 270, 22, '→', '') + box(198, 244, 44, 46, PINK, 4, 3) + sockSvg(2, 209, 249, 22, 29);
    s += text(340, 312, 15, '짝을 많이 맞출수록 별이 올라가요', '', 'middle');
    return s;
  }

  function resultSvg() {
    const g = game;
    let s = '<rect width="680" height="420" fill="' + INK + '" opacity="0.55"/>' + box(150, 40, 380, 340, CREAM, 14, 4);
    s += text(340, 84, 24, customer.finale && !g.won ? '아직 못 찾았어요' : customer.name + ' 끝', '', 'middle');
    s += text(340, 128, 32, '★'.repeat(g.stars) + '☆'.repeat(3 - g.stars), '', 'middle');
    s += text(340, 166, 16, customer.finale ? '개어 낸 짝 ' + g.folded.length + ' / ' + customer.goal + '     뒤지기 ' + g.digsUsed + '번' : '개어 낸 ' + (customer.unit || '짝') + ' ' + g.folded.length + ' / ' + g.totalPairs + '     외톨이 ' + g.lost.length + '짝', '', 'middle');
    s += text(340, 190, 16, '최대 콤보 ' + g.maxCombo + '     동전 ' + g.coins, '', 'middle');
    s += text(340, 222, 15, (customer.finale && !g.won ? customer.failAfter : customer.after).join('\n'), '', 'middle');
    s += text(340, 300, 14, '지금까지 돌려준 양말 ' + returnedTotal() + '짝   외톨이 상자 ' + lostTotal() + '짝', '', 'middle');
    s += btn('again', 172, 318, 158, 44, YELLOW, '다시 하기', 18);
    s += customer.finale ? btn('menu', 350, 318, 158, 44, PINK, '처음 화면', 18) : btn('next-customer', 350, 318, 158, 44, PINK, '다음 이야기', 18);
    return s;
  }

  function menuSvg() {
    let s = box(190, 60, 300, 300, CREAM, 14, 4);
    s += face(340, 130, 0.8, 'smile');
    s += text(340, 218, 22, '오늘 손님', '', 'middle');
    const nx = nextAct();
    s += btn('continue', 220, 236, 240, 46, YELLOW, nx && nx !== 'first' ? '이어서 하기' : (nx ? '시작하기' : '마지막 손님 다시'), 18);
    s += btn('start-first', 220, 292, 240, 46, PINK, '처음부터', 18);
    s += text(340, 354, 13, '돌려준 양말 ' + returnedTotal() + '짝   외톨이 상자 ' + lostTotal() + '짝', '', 'middle');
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

  // ---------- 진행 ----------
  function newGameFor() {
    let order = customer.order || E.makeOrder(customer.kinds, customer.pairs, Math.floor(Math.random() * 1e6), customer.group);
    if (customer.kindMap) order = order.map(function (k) { return customer.kindMap[k]; });
    game = E.newGame({ order: order, spins: customer.spins, pick: customer.tutorial ? 1 : PICK, seed: Math.floor(Math.random() * 1e6), group: customer.group || 2, smelly: customer.smelly || [],
      goal: customer.goal || 0, digs: customer.digs || 0, fixed: customer.goal ? D.KEY_SOCK : null, set: customer.set });
    reveal = { coins: !customer.tutorial, combo: !customer.tutorial, lost: !customer.tutorial };
    seen = {}; fx = []; mood = 'smile'; guide = null;
  }

  // 손님을 고르면 먼저 이야기 장면, 끝나면 판을 시작한다.
  function openCustomer(id) {
    customer = D.CUSTOMERS[id];
    newGameFor();
    clearTimeout(resultTimer);
    bubble = { text: '', queue: [], timer: null };
    story = { panels: customer.story, i: 0, after: 'play' };
    screen = 'story';
    render();
  }

  function beginPlay() {
    screen = 'play';
    say(customer.start);
    if (customer.tutorial) guide = 'front';
    render();
  }

  function restart() {
    clearTimeout(resultTimer);
    newGameFor();
    beginPlay();
  }

  function onEvents(events) {
    events.forEach(function (e) {
      if (e.type === 'take') { if (guide === 'front') guide = null; }
      if (e.type === 'fold') {
        const cx = 306 + (e.slot % 3) * 113 + 56, cy = 84 + Math.floor(e.slot / 3) * 100 + 50;
        addFx(cx, cy, (e.streak >= 2 ? '짝! 콤보 x' + e.streak : '짝! +' + e.gain) + (e.smelly ? ' 냄새 -' + 5 * e.smelly : ''));
        if (e.smelly && !seen.smell) { seen.smell = 1; say(['으악, 냄새! 냄새 양말 옆에서\n개면 동전이 깎여. 자리를 잘 골라!']); }
        setMood('cheer');
        if (customer.tutorial) {
          if (!seen.fold) { seen.fold = 1; reveal.coins = true; say(['짝 완성! 같은 무늬 둘이\n모이면 개져서 동전이 돼.']); }
          else if (e.streak >= 2 && !seen.combo) { seen.combo = 1; reveal.combo = true; say(['연달아 개면 콤보야!\n동전이 더 나와.']); }
        }
      } else if (e.type === 'open') {
        guide = 'dig'; setMood('cheer', 1400);
        say(['배 속 문이 열렸어! 뒤지기를\n눌러서 도감을 뒤져 봐.']);
      } else if (e.type === 'dig') {
        guide = null;
        say(['아니야... 남은 기회는 ' + e.left + '번.']);
        setMood('oops', 1400);
      } else if (e.type === 'match') {
        setMood('cheer', 2000);
        say(['찾았다! 이 양말이야!']);
      } else if (e.type === 'lost' && e.reason === 'overflow') {
        setMood('oops', 1400);
        if (customer.tutorial && !seen.lost) {
          seen.lost = 1; reveal.lost = true; guide = 'lost';
          say(['탁자가 꽉 차서 제일 오래된\n양말이 외톨이 상자로 갔어.', '짝을 못 찾은 양말은 여기 모여.\n그건... 내가 삼킨 게 아니야. 아마.']);
        }
      } else if (e.type === 'place' && customer.tutorial) {
        if (game.takes === 1 && !seen.first) { seen.first = 1; guide = 'front'; say(['좋아! 이번엔 같은 무늬가\n나올 거야. 한 번 더 눌러 봐.']); }
        else if (game.takes === 4 && !seen.keep) { seen.keep = 1; guide = 'table'; say(['짝이 없는 양말은 탁자에\n놔 둬도 돼. 6칸까지야.']); }
        else if (game.takes === 5 && guide === 'table') { guide = null; }
      } else if (e.type === 'end') {
        if (customer.tutorial) { reveal.lost = true; reveal.coins = true; reveal.combo = true; }
        endGame();
      }
    });
    render();
  }

  function endGame() {
    if (customer.finale && !game.won) {
      guide = null;
      resultTimer = setTimeout(function () { screen = 'result'; render(); }, 900);
      return;
    }
    const prev = progress.best[customer.id] || 0;
    if (game.stars > prev) progress.best[customer.id] = game.stars;
    if (customer.tutorial) progress.tutorialDone = true;
    if (progress.done.indexOf(customer.id) < 0) progress.done.push(customer.id);
    const socksBack = game.folded.length * game.opts.group / 2; // 짝(두 짝=한 켤레) 단위로 센다
    if (socksBack >= (progress.bestFolded[customer.id] || 0)) { progress.bestFolded[customer.id] = socksBack; progress.lostBy[customer.id] = game.lost.length; }
    if (!customer.finale) progress.lostSocks[customer.id] = game.lost.map(function (x) { return { set: customer.set, kind: x.kind }; });
    saveProgress();
    guide = null;
    // 판이 끝나면 먼저 돌려주는 장면, 그다음 결과
    resultTimer = setTimeout(function () {
      story = { panels: customer.ending, i: 0, after: 'result' };
      screen = 'story'; render();
    }, 900);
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
  function doBookOpen() {
    if (screen !== 'play' || game.over || !customer.finale) return;
    if (!game.open) { say(['문은 짝을 ' + customer.goal + '번 개야 열려.']); render(); return; }
    if (game.won || game.digsLeft <= 0) return;
    bookPage = 0; guide = null; screen = 'book'; render();
  }
  function doDig(idx) {
    if (screen !== 'book') return;
    const c = bookCards()[idx];
    if (!c) return;
    screen = 'play';
    onEvents(E.dig(game, c));
  }
  function storyNext() {
    if (story.i < story.panels.length - 1) { story.i++; render(); }
    else if (story.after === 'result') { screen = 'result'; render(); }
    else if (story.after === 'menu') { screen = 'menu'; render(); }
    else beginPlay();
  }

  function act(el) {
    const a = el.getAttribute('data-act');
    if (a === 'take') doTake(+el.getAttribute('data-idx') || 0);
    else if (a === 'spin') doSpin();
    else if (a === 'book-open') doBookOpen();
    else if (a === 'dig') doDig(+el.getAttribute('data-idx'));
    else if (a === 'book-close') { screen = 'play'; render(); }
    else if (a === 'book-prev') { bookPage = Math.max(0, bookPage - 1); render(); }
    else if (a === 'book-next') { bookPage++; render(); }
    else if (a === 'next') nextLine();
    else if (a === 'story-next') storyNext();
    else if (a === 'story-skip') { story.i = story.panels.length - 1; storyNext(); }
    else if (a === 'again') restart();
    else if (a === 'next-customer') {
      if (D.CUSTOMERS[customer.next]) openCustomer(customer.next);
      else { const c = D.COMING[customer.next] || { lines: ['다음 이야기는 만드는 중이에요'] }; story = { panels: [{ mood: 'smile', title: '다음 손님 ' + (c.name || ''), lines: c.lines }], i: 0, after: 'menu' }; screen = 'story'; render(); }
    }
    else if (a === 'menu') { screen = 'menu'; render(); }
    else if (a === 'start-first') openCustomer('first');
    else if (a === 'continue') openCustomer(nextAct() || D.ACTS[D.ACTS.length - 1]);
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
      else if (screen === 'story') { ev.preventDefault(); storyNext(); }
    } else if (ev.key === 'Escape' && screen === 'book') { screen = 'play'; render(); }
    else if (ev.key === 'r' || ev.key === 'R') { doSpin(); }
  });

  // 글꼴이 늦게 와도 다시 그린다
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);

  // 시작: 연습을 마쳤으면 손님 고르기, 아니면 바로 첫 이야기
  if (progress.done.length) {
    game = E.newGame({ order: [0, 0], spins: 0 });
    screen = 'menu';
    render();
  } else {
    openCustomer('first');
  }
  window.__sock = { get game() { return game; }, take: doTake, spin: doSpin, bookOpen: doBookOpen, dig: doDig, cards: bookCards, open: openCustomer, begin: beginPlay, storyNext: storyNext, get screen() { return screen; } };
})();
