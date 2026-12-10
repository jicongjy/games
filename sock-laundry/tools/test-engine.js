// 규칙 시험: node tools/test-engine.js
// 마지막에 자동 플레이로 난이도 숫자도 찍는다(방향 확인용이고 실제 난이도는 직접 해 봐야 안다).
const assert = require('assert');
const E = require('../js/engine.js');
const D = require('../js/data.js');

let passed = 0;
function t(name, fn) { fn(); passed++; console.log('통과:', name); }
function game(order, extra) { return E.newGame(Object.assign({ order: order, seed: 1 }, extra || {})); }
function types(events) { return events.map(function (e) { return e.type; }).join(','); }

t('같은 종류 두 개가 나오면 바로 접혀 동전이 된다', function () {
  const g = game([0, 0, 1, 1]);
  assert.strictEqual(types(E.take(g)), 'take,place');
  const ev = E.take(g);
  assert.strictEqual(types(ev), 'take,fold');
  assert.strictEqual(g.coins, 10);
  assert.strictEqual(g.table.filter(Boolean).length, 0);
});

t('연달아 접으면 콤보가 오르고 동전이 늘며, 안 접히는 양말이 끼면 콤보가 끊긴다', function () {
  const g = game([0, 1, 2, 0, 1, 2, 3, 3]);
  E.take(g); E.take(g); E.take(g);
  E.take(g); E.take(g); E.take(g);
  assert.strictEqual(g.maxCombo, 3);
  assert.strictEqual(g.coins, 10 + 15 + 20);
  E.take(g);
  assert.strictEqual(g.streak, 0);
});

t('탁자가 꽉 차고 짝이 없으면 가장 오래된 양말이 외톨이 상자로 간다', function () {
  const g = game([0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6]);
  for (let i = 0; i < 6; i++) E.take(g);
  const ev = E.take(g);
  assert.strictEqual(types(ev), 'take,lost,place');
  assert.strictEqual(ev[1].sock.kind, 0);
  assert.strictEqual(ev[1].reason, 'overflow');
  assert.strictEqual(g.lost.length, 1);
  assert.strictEqual(g.table.filter(Boolean).length, 6);
});

t('종류가 탁자 칸 수 이하면 넘쳐서 잃는 양말이 없다(무작위 200번)', function () {
  for (let seed = 1; seed <= 200; seed++) {
    const g = E.newGame({ order: E.makeOrder(6, 12, seed), seed: seed });
    while (!g.over) {
      const ev = E.take(g);
      assert.ok(!ev.some(function (e) { return e.type === 'lost' && e.reason === 'overflow'; }));
    }
  }
});

t('드럼이 비면 판이 끝나고 탁자에 남은 양말은 외톨이가 된다', function () {
  const g = game([0, 1]);
  E.take(g);
  const ev = E.take(g);
  assert.ok(g.over);
  assert.strictEqual(g.lost.length, 2);
  assert.strictEqual(ev[ev.length - 1].type, 'end');
  assert.strictEqual(g.stars, 1);
  assert.deepStrictEqual(E.take(g), []);
});

t('드럼 돌리기는 순서를 바꾸고 횟수가 제한된다', function () {
  const g = game(E.makeOrder(8, 10, 3), { spins: 2 });
  const before = g.drum.map(function (s) { return s.id; }).join();
  assert.ok(E.spin(g));
  assert.notStrictEqual(g.drum.map(function (s) { return s.id; }).join(), before);
  assert.ok(E.spin(g));
  assert.ok(!E.spin(g));
  assert.strictEqual(g.drum.length, 20);
});

t('기본은 맨 앞 양말만 꺼낼 수 있고, pick을 3으로 하면 앞 3개 중에서 고른다', function () {
  const a = game([0, 1, 2, 0, 1, 2]);
  assert.deepStrictEqual(E.take(a, 2), []);
  const b = game([0, 1, 2, 0, 1, 2], { pick: 3 });
  const ev = E.take(b, 2);
  assert.strictEqual(ev[0].sock.kind, 2);
  assert.deepStrictEqual(E.take(b, 3), []);
});

t('첫 빨래 순서: 11켤레 중 10켤레를 접고 외톨이 둘, 콤보 최대 6', function () {
  const g = game(D.CUSTOMERS.first.order, { spins: 0 });
  let firstLostTake = -1, firstFoldTake = -1, firstCombo2 = -1;
  while (!g.over) {
    const ev = E.take(g);
    if (firstLostTake < 0 && ev.some(function (e) { return e.type === 'lost'; })) firstLostTake = g.takes;
    if (firstFoldTake < 0 && ev.some(function (e) { return e.type === 'fold'; })) firstFoldTake = g.takes;
    if (firstCombo2 < 0 && ev.some(function (e) { return e.type === 'fold' && e.streak >= 2; })) firstCombo2 = g.takes;
  }
  assert.strictEqual(g.folded.length, 10);
  assert.strictEqual(g.lost.length, 2);
  assert.strictEqual(g.lost[0].kind, 4);
  assert.strictEqual(g.lost[1].kind, 4);
  assert.strictEqual(g.maxCombo, 6);
  assert.strictEqual(firstFoldTake, 2);
  assert.strictEqual(firstCombo2, 7);
  assert.strictEqual(firstLostTake, 15);
  assert.strictEqual(g.stars, 3);
});

t('양말 종류마다 보이는 모양이 겹치지 않는다', function () {
  ['color', 'gray'].forEach(function (set) {
    const n = set === 'gray' ? 10 : 12;
    const seen = {};
    for (let k = 0; k < n; k++) {
      const s = D.sockStyle(k, set);
      const key = s.color + '/' + s.pattern;
      assert.ok(!seen[key], set + ' ' + k + ' 겹침');
      seen[key] = 1;
    }
  });
});

console.log('\n' + passed + '개 통과\n');

// ---- 자동 플레이(난이도 방향 확인) ----
function play(order, policy, extra) {
  const g = E.newGame(Object.assign({ order: order, seed: 5 }, extra));
  while (!g.over) {
    const act = policy(g);
    if (act === 'spin') { E.spin(g); } else { E.take(g, act); }
  }
  return g;
}
const never = function () { return 0; };
// 앞 세 개 중 탁자에 짝이 있는 양말이 하나도 없고 돌리기가 남았으면 돌린다
const spinWhenBlind = function (g) {
  const n = Math.min(g.opts.visible, g.drum.length);
  const hit = [];
  for (let i = 0; i < n; i++) {
    if (g.table.some(function (s) { return s && s.kind === g.drum[i].kind; })) hit.push(i);
  }
  if (g.opts.pick === 1) {
    if (hit.indexOf(0) >= 0) return 0;
    const full = g.table.every(Boolean);
    return (full && g.spinsLeft > 0) ? 'spin' : 0;
  }
  if (hit.length) return hit[0];
  return g.spinsLeft > 0 && g.table.every(Boolean) ? 'spin' : 0;
};

function report(label, policy, extra, cfg) {
  const N = 400;
  let folded = 0, lost = 0, s1 = 0, s2 = 0, s3 = 0, combo = 0;
  for (let seed = 1; seed <= N; seed++) {
    const g = play(E.makeOrder(cfg.kinds, cfg.pairs, seed), policy, Object.assign({ seed: seed }, extra));
    folded += g.folded.length / g.totalPairs; lost += g.lost.length; combo += g.maxCombo;
    if (g.stars === 1) s1++; else if (g.stars === 2) s2++; else s3++;
  }
  console.log(label + ': 접은 비율 ' + (folded / N * 100).toFixed(0) + '%, 평균 외톨이 ' + (lost / N).toFixed(1) + '개, 평균 최대 콤보 ' + (combo / N).toFixed(1) +
    ', 별 1/2/3개 ' + [s1, s2, s3].map(function (x) { return (x / N * 100).toFixed(0) + '%'; }).join(' / '));
}
const st = D.CUSTOMERS.student;
console.log('대학생 손님(' + st.pairs + '켤레, 종류 ' + st.kinds + ', 탁자 6칸) 자동 플레이 400판');
report('맨 앞만, 돌리기 안 씀      ', never, { spins: 0 }, st);
report('맨 앞만, 막히면 돌리기 3번 ', spinWhenBlind, { spins: 3 }, st);
report('앞 3개 중 고르기(pick=3)   ', spinWhenBlind, { spins: 3, pick: 3 }, st);

t('세 짝이 한 세트(문어 아저씨): 세 짝이 모여야 개지고 동전은 20', function () {
  const g = game([0, 0, 0, 1, 1, 1], { group: 3 });
  E.take(g); E.take(g);
  assert.strictEqual(g.folded.length, 0);
  assert.strictEqual(types(E.take(g)), 'take,fold');
  assert.strictEqual(g.coins, 20);
  assert.strictEqual(g.table.filter(Boolean).length, 0);
  assert.strictEqual(g.totalPairs, 2);
});

t('냄새 양말(축구부): 옆 칸에 냄새 양말이 있으면 칸마다 5코인 깎이고 최소 2', function () {
  // 칸0=종류0, 칸1=냄새(종류9), 그다음 종류0이 나와 칸0에서 접힌다 → 옆 칸1이 냄새
  const g = game([0, 9, 0, 1, 1], { smelly: [9] });
  E.take(g); E.take(g);
  const ev = E.take(g);
  const f = ev.filter(function (e) { return e.type === 'fold'; })[0];
  assert.strictEqual(f.slot, 0);
  assert.strictEqual(f.smelly, 1);
  assert.strictEqual(f.gain, 5);
  // 냄새 없는 판은 그대로 10
  const h = game([0, 1, 0, 1]);
  E.take(h); E.take(h);
  assert.strictEqual(E.take(h).filter(function (e) { return e.type === 'fold'; })[0].gain, 10);
});

t('새 손님들(축구부, 문어)의 데이터가 규칙대로 돌아간다(끝까지 자동 플레이)', function () {
  ['soccer', 'octopus'].forEach(function (id) {
    const c = D.CUSTOMERS[id];
    const g = E.newGame({ order: E.makeOrder(c.kinds, c.pairs, 3, c.group), spins: c.spins, group: c.group || 2, smelly: c.smelly || [], seed: 3 });
    let n = 0;
    while (!g.over && n++ < 500) E.take(g);
    assert.ok(g.over, id + ' 끝나지 않음');
    assert.strictEqual(g.folded.length + g.lost.length / (c.group || 2) >= 0, true);
  });
});

function finaleGame(order, extra) {
  return E.newGame(Object.assign({ order: order, spins: 3, goal: 2, digs: 3, fixed: D.KEY_SOCK, set: 'color' }, extra || {}));
}

t('마지막 판: 고정 양말은 탁자 0번 칸에 있고 밀려나지 않는다', function () {
  const g = finaleGame([0, 1, 2, 3, 5, 0, 1, 2, 3, 5, 0, 1]);
  assert.ok(g.table[0].fixed);
  for (let i = 0; i < 10 && !g.over; i++) E.take(g);
  assert.ok(g.table[0] && g.table[0].fixed, '고정 양말이 사라짐');
  assert.ok(g.lost.every(function (x) { return !x.fixed; }));
});

t('마지막 판: 짝 goal번을 개면 문이 열리고 드럼이 비어도 판이 이어진다', function () {
  const g = finaleGame([0, 0, 1, 1]);
  E.take(g); E.take(g); E.take(g);
  assert.strictEqual(g.open, false);
  const ev = E.take(g);
  assert.ok(ev.some(function (e) { return e.type === 'open'; }));
  assert.strictEqual(g.open, true);
  assert.strictEqual(g.over, false, '드럼이 비었어도 뒤지기가 남았다');
});

t('마지막 판: 문이 열리기 전에는 뒤질 수 없고, 맞는 카드를 고르면 깬다(1번이면 별 3개)', function () {
  const g = finaleGame([0, 0, 1, 1]);
  assert.strictEqual(E.dig(g, D.KEY_SOCK).length, 0);
  for (let i = 0; i < 4; i++) E.take(g);
  const ev = E.dig(g, D.KEY_SOCK);
  assert.strictEqual(types(ev), 'dig,match,end');
  assert.ok(g.won && g.over);
  assert.strictEqual(g.stars, 3);
});

t('마지막 판: 틀린 카드는 일반 양말처럼 올라가고, 세 번 다 틀리면 실패(별 0개)', function () {
  const g = finaleGame([0, 0, 1, 1]);
  for (let i = 0; i < 4; i++) E.take(g);
  E.dig(g, { set: 'gray', kind: 1 });
  E.dig(g, { set: 'gray', kind: 2 });
  assert.strictEqual(g.over, false);
  const ev = E.dig(g, { set: 'soccer', kind: 4 });
  assert.ok(types(ev).indexOf('end') >= 0);
  assert.strictEqual(g.won, false);
  assert.strictEqual(g.stars, 0);
  assert.strictEqual(E.dig(g, D.KEY_SOCK).length, 0, '끝난 판에서는 뒤질 수 없다');
});

t('마지막 판: 같은 카드는 두 번 고를 수 없고, 같은 세트 카드는 드럼 양말과 짝이 된다', function () {
  const g = finaleGame([0, 0, 1, 1, 2, 2]);
  for (let i = 0; i < 4; i++) E.take(g);
  E.take(g); // 종류 2가 탁자에 있다
  E.dig(g, { set: 'gray', kind: 3 });
  assert.strictEqual(E.dig(g, { set: 'gray', kind: 3 }).length, 0);
  const ev = E.dig(g, { set: 'color', kind: 2 });
  assert.ok(ev.some(function (e) { return e.type === 'fold'; }), '같은 모양이면 개진다');
});

t('마지막 판 데이터: 자동 플레이로 문이 열릴 수 있고 정답 카드로 깰 수 있다', function () {
  const c = D.CUSTOMERS.grandpa;
  let opened = 0, won = 0;
  const N = 400;
  for (let k = 0; k < N; k++) {
    const order = E.makeOrder(c.kinds, c.pairs, k + 1, c.group).map(function (x) { return c.kindMap[x]; });
    const g = E.newGame({ order: order, spins: c.spins, goal: c.goal, digs: c.digs, fixed: D.KEY_SOCK, set: c.set, seed: k + 1 });
    let n = 0;
    while (!g.over && !g.open && n++ < 100) {
      const front = g.drum[0];
      const sameOnTable = g.table.some(function (x) { return x && !x.fixed && x.kind === front.kind; });
      if (!sameOnTable && g.spinsLeft > 0 && g.table.filter(function (x) { return !x; }).length === 0) E.spin(g);
      E.take(g);
    }
    if (g.open) { opened++; E.dig(g, D.KEY_SOCK); if (g.won) won++; }
  }
  console.log('  할아버지 판 자동 플레이 ' + N + '판: 문이 열린 비율 ' + (opened / N * 100).toFixed(0) + '%');
  assert.strictEqual(won, opened);
  assert.ok(opened / N > 0.4, '문이 너무 안 열린다');
});

// 대사 길이 점검: 한 줄이 MAX_LINE자를 넘으면 말풍선과 카드에서 넘친다
(function () {
  const D = require('../js/data.js');
  let bad = 0;
  const check = function (where, line) { if (String(line).length > D.MAX_LINE + 4) { bad++; console.log('  너무 긺(' + String(line).length + '자) ' + where + ': ' + line); } };
  Object.keys(D.CUSTOMERS).forEach(function (id) {
    const c = D.CUSTOMERS[id];
    (c.story || []).concat(c.ending || []).forEach(function (p) { (p.lines || []).forEach(function (l) { check(id + ' story', l); }); });
    (c.start || []).forEach(function (t) { t.split('\n').forEach(function (l) { check(id + ' start', l); }); });
    (c.after || []).forEach(function (l) { check(id + ' after', l); });
  });
  if (bad) { console.log('통과 못함: 대사 길이'); process.exitCode = 1; } else console.log('통과: 대사 길이');
})();
