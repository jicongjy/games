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
  function makeOrder(kinds, pairs, seed, group) {
    const list = [];
    group = group || 2;
    for (let i = 0; i < pairs; i++) { for (let g = 0; g < group; g++) list.push(i % kinds); }
    return shuffle(list, rng(seed));
  }

  // opts: order(양말 종류 배열), tableSize=6, spins=3, pick=1, visible=3, seed,
  // group=한 세트를 이루는 양말 수(기본 2), smelly=냄새나는 종류 번호들(옆 칸 양말의 동전을 깎는다)
  // 마지막 판용: goal=문이 열리는 접은 짝 수, fixed={set,kind}=탁자 0번 칸에 고정되는 양말, digs=뒤지기 횟수, set=드럼 양말의 세트 이름
  function newGame(opts) {
    const o = Object.assign({ tableSize: 6, spins: 3, pick: 1, visible: 3, seed: 1, group: 2, smelly: [], goal: 0, digs: 0, fixed: null, set: 'color' }, opts);
    let id = 0;
    const table = new Array(o.tableSize).fill(null);
    if (o.goal && o.fixed) table[0] = { id: -1, kind: o.fixed.kind, set: o.fixed.set, fixed: true, t: -1 };
    return {
      opts: o,
      drum: o.order.map(function (k) { return { id: id++, kind: k, t: -1 }; }),
      table: table,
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
      open: false,
      won: false,
      digsLeft: o.digs,
      digsUsed: 0,
      dug: [],
      stars: 0,
      totalPairs: Math.floor(o.order.length / o.group)
    };
  }

  function finish(state, events) {
    for (let i = 0; i < state.table.length; i++) {
      if (state.table[i] && !state.table[i].fixed) {
        state.lost.push(state.table[i]);
        events.push({ type: 'lost', sock: state.table[i], slot: i, reason: 'end' });
        state.table[i] = null;
      }
    }
    const ratio = state.folded.length / state.totalPairs;
    if (state.opts.goal) state.stars = state.won ? (state.digsUsed <= 1 ? 3 : state.digsUsed === 2 ? 2 : 1) : 0;
    else state.stars = ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1;
    state.over = true;
    events.push({ type: 'end', stars: state.stars });
  }

  function key(s) { return s.key !== undefined ? s.key : s.kind; }

  // 양말 하나를 탁자에 올린다. 같은 양말이 모여 있으면 개고, 아니면 빈 칸이나 가장 오래된 칸에 놓는다.
  function put(state, sock, events) {
    const g = state.opts.group;
    const same = [];
    state.table.forEach(function (s, i) { if (s && !s.fixed && key(s) === key(sock)) same.push(i); });
    if (same.length >= g - 1) {
      const m = same[0];
      const set = [sock];
      same.slice(0, g - 1).forEach(function (i) { set.push(state.table[i]); state.table[i] = null; });
      state.folded.push(set);
      state.streak = state.lastFolded ? state.streak + 1 : 1;
      state.lastFolded = true;
      if (state.streak > state.maxCombo) state.maxCombo = state.streak;
      // 냄새나는 양말이 옆 칸(위아래 좌우)에 있으면 칸마다 5코인씩 깎인다(최소 2)
      const w = 3, row = Math.floor(m / w), col = m % w;
      const nb = [];
      if (col > 0) nb.push(m - 1);
      if (col < w - 1) nb.push(m + 1);
      if (row > 0) nb.push(m - w);
      if (m + w < state.table.length) nb.push(m + w);
      const smelly = nb.filter(function (i) { return state.table[i] && state.opts.smelly.indexOf(state.table[i].kind) >= 0; }).length;
      const base = 10 * (g - 1) + 5 * (state.streak - 1);
      const gain = Math.max(2, base - 5 * smelly);
      state.coins += gain;
      events.push({ type: 'fold', kind: sock.kind, slot: m, streak: state.streak, gain: gain, smelly: smelly });
      if (state.opts.goal && !state.open && state.folded.length >= state.opts.goal) {
        state.open = true;
        events.push({ type: 'open' });
      }
    } else {
      state.streak = 0;
      state.lastFolded = false;
      let slot = state.table.indexOf(null);
      if (slot < 0) {
        let oldest = -1;
        for (let i = 0; i < state.table.length; i++) {
          if (state.table[i].fixed) continue;
          if (oldest < 0 || state.table[i].t < state.table[oldest].t) oldest = i;
        }
        const out = state.table[oldest];
        state.lost.push(out);
        events.push({ type: 'lost', sock: out, slot: oldest, reason: 'overflow' });
        slot = oldest;
      }
      state.table[slot] = sock;
      events.push({ type: 'place', slot: slot, sock: sock });
    }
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
    put(state, sock, events);

    // 문이 열린 뒤에는 드럼이 비어도 뒤지기가 남아 있으면 판이 이어진다
    if (state.drum.length === 0 && !(state.open && state.digsLeft > 0 && !state.won)) finish(state, events);
    return events;
  }

  // 마지막 판: 문이 열리면 외톨이 도감 카드(card={set,kind}) 하나를 골라 탁자에 올린다.
  // 고정된 양말과 같은 카드면 판을 깬다. 아니면 일반 양말처럼 올라가고, 횟수를 다 쓰면 끝난다.
  function dig(state, card) {
    const events = [];
    if (state.over || !state.open || state.won || state.digsLeft <= 0) return events;
    const dkey = card.set + ':' + card.kind;
    if (state.dug.indexOf(dkey) >= 0) return events;
    state.dug.push(dkey);
    state.digsLeft--;
    state.digsUsed++;
    events.push({ type: 'dig', card: card, left: state.digsLeft });
    const f = state.opts.fixed;
    if (f && card.set === f.set && card.kind === f.kind) {
      state.won = true;
      events.push({ type: 'match', card: card });
      finish(state, events);
      return events;
    }
    const sock = { id: 1000 + state.digsUsed, kind: card.kind, set: card.set, key: card.set === state.opts.set ? card.kind : dkey, t: state.takes++ };
    put(state, sock, events);
    if (state.digsLeft <= 0) finish(state, events);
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

  const api = { rng: rng, shuffle: shuffle, makeOrder: makeOrder, newGame: newGame, take: take, dig: dig, spin: spin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SockEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
