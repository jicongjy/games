// 게임 규칙만 담은 파일. 화면과 상관없이 node로도 시험할 수 있다.
(function (root) {
  'use strict';

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, r) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // 켤레 수만큼 짝을 만들고 섞는다. 켤레 i는 종류 i % kinds를 쓴다.
  function makeOrder(kinds, pairs, seed) {
    const list = [];
    for (let i = 0; i < pairs; i++) { list.push(i % kinds, i % kinds); }
    return shuffle(list, rng(seed));
  }

  // opts: order(양말 종류 배열), tableSize=6, spins=3, pick=1, visible=3, seed
  function newGame(opts) {
    const o = Object.assign({ tableSize: 6, spins: 3, pick: 1, visible: 3, seed: 1 }, opts);
    let id = 0;
    return {
      opts: o,
      drum: o.order.map(function (k) { return { id: id++, kind: k, t: -1 }; }),
      table: new Array(o.tableSize).fill(null),
      lost: [],
      folded: [],
      coins: 0,
      streak: 0,
      maxCombo: 0,
      lastFolded: false,
      spinsLeft: o.spins,
      spinsUsed: 0,
      takes: 0,
      over: false,
      stars: 0,
      totalPairs: Math.floor(o.order.length / 2)
    };
  }

  function finish(state, events) {
    for (let i = 0; i < state.table.length; i++) {
      if (state.table[i]) {
        state.lost.push(state.table[i]);
        events.push({ type: 'lost', sock: state.table[i], slot: i, reason: 'end' });
        state.table[i] = null;
      }
    }
    const ratio = state.folded.length / state.totalPairs;
    state.stars = ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1;
    state.over = true;
    events.push({ type: 'end', stars: state.stars });
  }

  // 드럼 앞쪽 idx번째 양말을 탁자에 올린다. 기본은 맨 앞(0)만 가능하다.
  function take(state, idx) {
    idx = idx || 0;
    const events = [];
    if (state.over) return events;
    if (idx < 0 || idx >= Math.min(state.opts.pick, state.drum.length)) return events;

    const sock = state.drum.splice(idx, 1)[0];
    sock.t = state.takes++;
    events.push({ type: 'take', sock: sock, idx: idx });

    const m = state.table.findIndex(function (s) { return s && s.kind === sock.kind; });
    if (m >= 0) {
      const partner = state.table[m];
      state.table[m] = null;
      state.folded.push([partner, sock]);
      state.streak = state.lastFolded ? state.streak + 1 : 1;
      state.lastFolded = true;
      if (state.streak > state.maxCombo) state.maxCombo = state.streak;
      const gain = 10 + 5 * (state.streak - 1);
      state.coins += gain;
      events.push({ type: 'fold', kind: sock.kind, slot: m, streak: state.streak, gain: gain });
    } else {
      state.streak = 0;
      state.lastFolded = false;
      let slot = state.table.indexOf(null);
      if (slot < 0) {
        let oldest = 0;
        for (let i = 1; i < state.table.length; i++) {
          if (state.table[i].t < state.table[oldest].t) oldest = i;
        }
        const out = state.table[oldest];
        state.lost.push(out);
        events.push({ type: 'lost', sock: out, slot: oldest, reason: 'overflow' });
        slot = oldest;
      }
      state.table[slot] = sock;
      events.push({ type: 'place', slot: slot, sock: sock });
    }

    if (state.drum.length === 0) finish(state, events);
    return events;
  }

  // 드럼 안 순서를 섞는다. 횟수가 제한되어 있다.
  function spin(state) {
    if (state.over || state.spinsLeft <= 0 || state.drum.length < 2) return false;
    const before = state.drum.map(function (s) { return s.id; }).join(',');
    let next = state.drum;
    for (let tries = 0; tries < 6; tries++) {
      const r = rng(state.opts.seed * 7919 + state.spinsUsed * 101 + state.takes * 13 + tries);
      next = shuffle(state.drum, r);
      if (next.map(function (s) { return s.id; }).join(',') !== before) break;
    }
    state.drum = next;
    state.spinsLeft--;
    state.spinsUsed++;
    return true;
  }

  const api = { rng: rng, shuffle: shuffle, makeOrder: makeOrder, newGame: newGame, take: take, spin: spin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SockEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
