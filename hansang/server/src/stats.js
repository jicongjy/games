// 익명 사용 기록: 어떤 기록을 받을지 정하고(허용 목록), 모아서 요약한다.
// Cloudflare 런타임에 의존하지 않아서 Node에서 테스트할 수 있다.
// 저장하지 않는 것: 이름, 방 코드 원문, 연락처, IP, 위치, 광고 ID. 이름 같은 자유 입력은 허용 목록에 없으면 버린다.

const S = (n) => ({ t: 's', n }); // 글자(최대 n자)
const N = { t: 'n' }; // 숫자
const B = { t: 'b' }; // 참/거짓
const E = (...v) => ({ t: 'e', v }); // 정해진 값 중 하나

// 화면(브라우저)이 보내는 기록
export const CLIENT_EVENTS = {
  session_start: { dev: E('m', 'd'), rot: N, ref: S(40), inv: B, ret: B }, // 접속 한 번
  tutorial_start: {},
  tutorial_end: { done: B, step: N },
  local_start: { courses: N, turn: N },
  local_over: {},
  lobby_view: {},
  invite_open: {}, // 초대 링크로 들어옴
  room_create_click: { courses: N, turn: N },
  room_join_click: {},
  link_copy: {},
  resume_click: {},
  sound_toggle: { on: B },
  ws_fail: { n: N }, // 서버 연결이 계속 실패
  js_error: { msg: S(120), src: S(60) },
};

// 서버가 직접 남기는 기록 (화면이 꺼져도 정확하다)
export const SERVER_EVENTS = {
  room_created: { courses: N, turn: N },
  game_started: { courses: N, turn: N, n: N },
  game_over: { reason: E('normal', 'forfeit'), dur: N, moves: N, skips: N, gap: N, bonus: N },
  turn_skipped: {},
  rematch: {},
  player_left: { phase: E('waiting', 'playing', 'over') },
  reconnect: {},
};

export const MAX_BATCH = 10;
export const MAX_BODY = 4096;
const ID_RE = /^[A-Za-z0-9-]{8,40}$/;

function cleanProps(spec, props) {
  const out = {};
  if (!props || typeof props !== 'object') return out;
  for (const [k, rule] of Object.entries(spec)) {
    const v = props[k];
    if (v === undefined || v === null) continue;
    if (rule.t === 's' && typeof v === 'string') out[k] = v.replace(/[\u0000-\u001f<>]/g, '').slice(0, rule.n);
    else if (rule.t === 'n' && typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(-1e9, Math.min(1e9, Math.round(v * 100) / 100));
    else if (rule.t === 'b' && typeof v === 'boolean') out[k] = v;
    else if (rule.t === 'e' && rule.v.includes(v)) out[k] = v;
  }
  return out;
}

export const validId = (s) => typeof s === 'string' && ID_RE.test(s);

// 화면이 보낸 본문(JSON 글자)을 검사해서 저장할 기록 목록으로 바꾼다. 잘못된 것은 null.
export function parseClientBatch(text, now = Date.now()) {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_BODY) return null;
  let body;
  try { body = JSON.parse(text); } catch { return null; }
  if (!body || typeof body !== 'object' || !Array.isArray(body.ev) || body.ev.length === 0) return null;
  const a = validId(body.a) ? body.a : null;
  const s = validId(body.s) ? body.s : null;
  const out = [];
  for (const e of body.ev.slice(0, MAX_BATCH)) {
    if (!e || typeof e.n !== 'string' || !Object.hasOwn(CLIENT_EVENTS, e.n)) continue;
    out.push({ t: now, n: e.n, a, s, r: null, p: cleanProps(CLIENT_EVENTS[e.n], e.p) });
  }
  return out.length ? out : null;
}

// 서버가 직접 남기는 기록 하나를 만든다. 허용 목록에 없으면 null.
export function serverRecord(name, props, { aid = null, room = null, now = Date.now() } = {}) {
  if (!Object.hasOwn(SERVER_EVENTS, name)) return null;
  return { t: now, n: name, a: validId(aid) ? aid : null, s: null, r: typeof room === 'string' ? room.slice(0, 16) : null, p: cleanProps(SERVER_EVENTS[name], props) };
}

const KST_MS = 9 * 60 * 60 * 1000;
export const kstDate = (t) => new Date(t + KST_MS).toISOString().slice(0, 10);

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const avg = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
const ratio = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : null);

// 기록 목록(오래된 것부터)을 지표로 요약한다. rows의 p는 이미 객체.
export function summarize(rows, { now = Date.now(), days = 14 } = {}) {
  const since = now - days * 24 * 60 * 60 * 1000;
  const r = rows.filter((x) => x.t >= since);
  const by = (n) => r.filter((x) => x.n === n);
  const sessionsOf = (n) => new Set(by(n).map((x) => x.s).filter(Boolean)).size;

  const sessions = new Set(r.filter((x) => x.n === 'session_start').map((x) => x.s).filter(Boolean));
  const visitors = new Set(r.map((x) => x.a).filter(Boolean));
  const datesByVisitor = new Map();
  for (const x of r) {
    if (!x.a) continue;
    if (!datesByVisitor.has(x.a)) datesByVisitor.set(x.a, new Set());
    datesByVisitor.get(x.a).add(kstDate(x.t));
  }
  const returning = [...datesByVisitor.values()].filter((d) => d.size >= 2).length;

  const perDayMap = new Map();
  const day = (t) => {
    const d = kstDate(t);
    if (!perDayMap.has(d)) perDayMap.set(d, { date: d, sessions: new Set(), visitors: new Set(), games_started: 0, games_completed: 0, forfeits: 0, turn_skips: 0 });
    return perDayMap.get(d);
  };
  for (const x of r) {
    const d = day(x.t);
    if (x.n === 'session_start' && x.s) d.sessions.add(x.s);
    if (x.a) d.visitors.add(x.a);
    if (x.n === 'game_started') d.games_started += 1;
    if (x.n === 'game_over') { d.games_completed += 1; if (x.p.reason === 'forfeit') d.forfeits += 1; }
    if (x.n === 'turn_skipped') d.turn_skips += 1;
  }
  const perDay = [...perDayMap.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((d) => ({ ...d, sessions: d.sessions.size, visitors: d.visitors.size }));

  const over = by('game_over');
  const normal = over.filter((x) => x.p.reason === 'normal');
  const forfeits = over.filter((x) => x.p.reason === 'forfeit');
  const durs = normal.map((x) => x.p.dur).filter((v) => typeof v === 'number');
  const started = by('game_started').length;

  const devices = {};
  const referrers = {};
  for (const x of by('session_start')) {
    const dv = x.p.dev ?? 'unknown';
    devices[dv] = (devices[dv] ?? 0) + 1;
    const ref = x.p.ref || '(직접)';
    referrers[ref] = (referrers[ref] ?? 0) + 1;
  }
  const topRef = Object.fromEntries(Object.entries(referrers).sort((a, b) => b[1] - a[1]).slice(0, 10));

  return {
    days,
    since: new Date(since).toISOString(),
    generatedAt: new Date(now).toISOString(),
    totals: { events: r.length, sessions: sessions.size, visitors: visitors.size, returning_visitors: returning },
    perDay,
    funnel: { // 화면 기록은 접속(세션) 수, 서버 기록은 방/판 수
      sessions: sessions.size,
      lobby_view: sessionsOf('lobby_view'),
      invite_open: sessionsOf('invite_open'),
      room_create_click: sessionsOf('room_create_click'),
      room_join_click: sessionsOf('room_join_click'),
      rooms_created: by('room_created').length,
      games_started: started,
      games_completed: normal.length,
      rematches: by('rematch').length,
    },
    online: {
      games_completed_normal: normal.length,
      forfeits: forfeits.length,
      forfeit_rate: ratio(forfeits.length, over.length),
      rematch_rate: ratio(by('rematch').length, over.length),
      turn_skips: by('turn_skipped').length,
      skips_per_game: ratio(by('turn_skipped').length, started),
      avg_duration_sec: avg(durs),
      median_duration_sec: median(durs),
      avg_moves: avg(normal.map((x) => x.p.moves).filter((v) => typeof v === 'number')),
      left_while_waiting: by('player_left').filter((x) => x.p.phase === 'waiting').length,
      left_while_playing: by('player_left').filter((x) => x.p.phase === 'playing').length,
      reconnects: by('reconnect').length,
    },
    tutorial: { started: sessionsOf('tutorial_start'), finished: by('tutorial_end').filter((x) => x.p.done === true).length },
    local: { started: by('local_start').length, finished: by('local_over').length },
    devices,
    referrers: topRef,
    errors: { js_error: by('js_error').length, ws_fail: by('ws_fail').length },
  };
}
