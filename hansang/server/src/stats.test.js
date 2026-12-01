import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClientBatch, serverRecord, summarize, kstDate, MAX_BATCH, MAX_BODY } from './stats.js';

const AID = 'aaaaaaaa-1111-2222-3333-444444444444';
const SID = 'ssssssss-1111-2222-3333-444444444444';
const NOW = Date.parse('2026-12-02T03:00:00Z'); // KST 12:00

test('화면 기록: 허용된 이벤트만 받고 속성은 허용 목록으로 거른다', () => {
  const body = JSON.stringify({
    a: AID, s: SID,
    ev: [
      { n: 'session_start', p: { dev: 'm', rot: 1, ref: 'instagram.com', inv: false, name: '홍길동', email: 'a@b.c' } },
      { n: 'hack_event', p: { x: 1 } },
      { n: 'sound_toggle', p: { on: 'yes' } },
    ],
  });
  const r = parseClientBatch(body, NOW);
  assert.equal(r.length, 2); // 모르는 이벤트는 버린다
  assert.deepEqual(r[0].p, { dev: 'm', rot: 1, ref: 'instagram.com', inv: false }); // 이름·이메일은 버린다
  assert.deepEqual(r[1].p, {}); // 타입이 틀린 값은 버린다
  assert.equal(r[0].a, AID);
  assert.equal(r[0].s, SID);
  assert.equal(r[0].t, NOW);
});

test('화면 기록: 잘못된 본문, 너무 큰 본문, 잘못된 번호는 거절하거나 비운다', () => {
  assert.equal(parseClientBatch('not json'), null);
  assert.equal(parseClientBatch(''), null);
  assert.equal(parseClientBatch(JSON.stringify({ ev: [] })), null);
  assert.equal(parseClientBatch('x'.repeat(MAX_BODY + 1)), null);
  const r = parseClientBatch(JSON.stringify({ a: '<script>', s: 'short', ev: [{ n: 'lobby_view' }] }));
  assert.equal(r[0].a, null); // 형식이 틀린 번호는 저장하지 않는다
  assert.equal(r[0].s, null);
});

test('화면 기록: 한 번에 받는 개수와 글자 길이를 제한한다', () => {
  const ev = Array.from({ length: 30 }, () => ({ n: 'lobby_view' }));
  assert.equal(parseClientBatch(JSON.stringify({ ev })).length, MAX_BATCH);
  const long = parseClientBatch(JSON.stringify({ ev: [{ n: 'js_error', p: { msg: 'x'.repeat(500), src: '<b>' + 'y'.repeat(200) } }] }));
  assert.equal(long[0].p.msg.length, 120);
  assert.equal(long[0].p.src.includes('<'), false);
});

test('서버 기록: 허용된 이벤트만, 방은 해시 값만', () => {
  assert.equal(serverRecord('nope', {}), null);
  const r = serverRecord('game_over', { reason: 'forfeit', dur: 61.234, moves: 20, skips: 1, gap: 12, bonus: 2, name: '민수' }, { aid: AID, room: 'a1b2c3d4e5', now: NOW });
  assert.deepEqual(r.p, { reason: 'forfeit', dur: 61.23, moves: 20, skips: 1, gap: 12, bonus: 2 });
  assert.equal(r.r, 'a1b2c3d4e5');
  assert.equal(r.a, AID);
  assert.equal(serverRecord('rematch', {}, { aid: 'bad id!' }).a, null);
});

test('요약: 날짜는 한국 시간 기준', () => {
  assert.equal(kstDate(Date.parse('2026-12-01T15:30:00Z')), '2026-12-02'); // UTC 15:30 = KST 다음 날 00:30
  assert.equal(kstDate(Date.parse('2026-12-01T14:30:00Z')), '2026-12-01');
});

function rows() {
  const t = (iso) => Date.parse(iso);
  const mk = (n, iso, extra = {}) => ({ t: t(iso), n, a: null, s: null, r: null, p: {}, ...extra });
  return [
    mk('session_start', '2026-12-01T01:00:00Z', { a: 'A1', s: 'S1', p: { dev: 'm', ref: 'instagram.com' } }),
    mk('session_start', '2026-12-01T02:00:00Z', { a: 'A2', s: 'S2', p: { dev: 'd' } }),
    mk('session_start', '2026-12-02T01:00:00Z', { a: 'A1', s: 'S3', p: { dev: 'm', ref: 'instagram.com' } }), // A1 재방문
    mk('lobby_view', '2026-12-01T01:01:00Z', { a: 'A1', s: 'S1' }),
    mk('room_create_click', '2026-12-01T01:02:00Z', { a: 'A1', s: 'S1' }),
    mk('invite_open', '2026-12-01T02:00:30Z', { a: 'A2', s: 'S2' }),
    mk('room_created', '2026-12-01T01:02:01Z', { r: 'r1' }),
    mk('game_started', '2026-12-01T01:03:00Z', { r: 'r1' }),
    mk('turn_skipped', '2026-12-01T01:05:00Z', { r: 'r1' }),
    mk('game_over', '2026-12-01T01:10:00Z', { r: 'r1', p: { reason: 'normal', dur: 420, moves: 50 } }),
    mk('rematch', '2026-12-01T01:10:30Z', { r: 'r1' }),
    mk('game_started', '2026-12-01T01:10:31Z', { r: 'r1' }),
    mk('game_over', '2026-12-01T01:12:00Z', { r: 'r1', p: { reason: 'forfeit', dur: 90, moves: 10 } }),
    mk('player_left', '2026-12-01T05:00:00Z', { r: 'r2', p: { phase: 'waiting' } }),
    mk('tutorial_start', '2026-12-01T01:00:10Z', { a: 'A1', s: 'S1' }),
    mk('tutorial_end', '2026-12-01T01:00:50Z', { a: 'A1', s: 'S1', p: { done: true } }),
    mk('js_error', '2026-12-01T01:00:00Z', { s: 'S1', p: { msg: 'x' } }),
    mk('game_over', '2026-10-01T00:00:00Z', { p: { reason: 'normal', dur: 1 } }), // 기간 밖
  ];
}

test('요약: 접속, 방문자, 재방문, 판 지표', () => {
  const s = summarize(rows(), { now: NOW, days: 14 });
  assert.equal(s.totals.sessions, 3);
  assert.equal(s.totals.visitors, 2);
  assert.equal(s.totals.returning_visitors, 1); // A1은 이틀에 걸쳐 방문
  assert.equal(s.funnel.lobby_view, 1);
  assert.equal(s.funnel.room_create_click, 1);
  assert.equal(s.funnel.invite_open, 1);
  assert.equal(s.funnel.rooms_created, 1);
  assert.equal(s.funnel.games_started, 2);
  assert.equal(s.funnel.games_completed, 1); // 정상 종료만
  assert.equal(s.online.forfeits, 1);
  assert.equal(s.online.forfeit_rate, 0.5);
  assert.equal(s.online.rematch_rate, 0.5);
  assert.equal(s.online.turn_skips, 1);
  assert.equal(s.online.skips_per_game, 0.5);
  assert.equal(s.online.avg_duration_sec, 420); // 포기한 판은 길이 평균에서 뺀다
  assert.equal(s.online.left_while_waiting, 1);
  assert.deepEqual(s.devices, { m: 2, d: 1 });
  assert.deepEqual(s.referrers, { 'instagram.com': 2, '(직접)': 1 });
  assert.equal(s.tutorial.started, 1);
  assert.equal(s.tutorial.finished, 1);
  assert.equal(s.errors.js_error, 1);
});

test('요약: 기간 밖 기록은 빼고, 날짜별로 센다', () => {
  const s = summarize(rows(), { now: NOW, days: 14 });
  assert.equal(s.perDay.length, 2); // 12-01, 12-02(한국 시간)
  const d1 = s.perDay.find((d) => d.date === '2026-12-01');
  assert.equal(d1.games_started, 2);
  assert.equal(d1.games_completed, 2); // 정상 1 + 포기 1
  assert.equal(d1.forfeits, 1);
  const none = summarize([], { now: NOW });
  assert.equal(none.totals.events, 0);
  assert.equal(none.online.avg_duration_sec, null); // 데이터가 없으면 null
});
