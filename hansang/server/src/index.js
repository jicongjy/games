// Cloudflare Worker: 방 코드 하나가 Durable Object 하나. 규칙 판정은 모두 서버에서 한다.
import { DurableObject } from 'cloudflare:workers';
import { createRoom, join, act, rematch, forfeit, setConnected, payload, timeout, GRACE_MS } from './room-logic.js';
import { scores, bonusPoints } from '../../engine/rules.js';
import { parseClientBatch, serverRecord, summarize, MAX_BODY } from './stats.js';

const CODE_RE = /^[A-Z2-9]{4,6}$/;
const MAX_MESSAGE = 2048;
const IDLE_MS = 6 * 60 * 60 * 1000; // 6시간 동안 아무 일 없으면 방 삭제

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get('room')) ?? createRoom();
    });
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('websocket only', { status: 426 });
    }
    // 익명 기록에는 방 코드 원문 대신 해시 값만 쓴다
    if (!this.room.rh) this.room.rh = await shortHash(new URL(request.url).pathname.split('/').pop().toUpperCase());
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    const att = ws.deserializeAttachment() || {};
    if (msg.t === 'join') {
      const before = { games: this.room.games, first: !!this.room.players[0], again: this.room.players.some((p) => p && p.token === msg.token) };
      const r = join(this.room, { token: msg.token, name: msg.name, courses: msg.courses, turnSeconds: msg.turnSeconds, aid: msg.aid });
      if (!r.ok) { this.send(ws, { t: 'error', fatal: true, error: r.error }); return; }
      ws.serializeAttachment({ seat: r.seat });
      await this.save();
      this.broadcast();
      const evs = [];
      if (!before.first && this.room.players[0]) evs.push(['room_created', { courses: this.room.settings.courses, turn: this.room.settings.turnSeconds }, true]);
      else if (before.again) evs.push(['reconnect', {}, true]);
      if (this.room.games > before.games) evs.push(['game_started', this.startProps(), false]);
      this.emit(evs, r.seat);
      return;
    }
    if (att.seat === undefined) { this.send(ws, { t: 'error', fatal: true, error: '먼저 입장해야 해요' }); return; }

    const evs = [];
    if (msg.t === 'act') {
      const wasPlaying = this.room.status === 'playing';
      const r = act(this.room, att.seat, msg.action);
      if (!r.ok) { this.send(ws, { t: 'error', error: r.error }); return; }
      if (wasPlaying && this.room.status === 'over') evs.push(['game_over', this.overProps('normal'), false]);
    } else if (msg.t === 'forfeit') {
      const r = forfeit(this.room, att.seat);
      if (!r.ok) { this.send(ws, { t: 'error', error: r.error }); return; }
      evs.push(['game_over', this.overProps('forfeit'), false]);
    } else if (msg.t === 'rematch') {
      const games = this.room.games;
      const r = rematch(this.room, att.seat);
      if (!r.ok) { this.send(ws, { t: 'error', error: r.error }); return; }
      if (this.room.games > games) evs.push(['rematch', {}, false], ['game_started', this.startProps(), false]);
    } else if (msg.t === 'ping') {
      this.send(ws, { t: 'pong' });
      return;
    } else {
      return;
    }
    await this.save();
    this.broadcast();
    this.emit(evs, att.seat);
  }

  async webSocketClose(ws) { await this.dropped(ws); }
  async webSocketError(ws) { await this.dropped(ws); }

  async dropped(ws) {
    const att = ws.deserializeAttachment();
    if (!att || att.seat === undefined) return;
    // 같은 자리로 새 소켓이 이미 붙었다면 연결 끊김으로 보지 않는다
    const stillThere = this.ctx.getWebSockets().some((s) => s !== ws && (s.deserializeAttachment() || {}).seat === att.seat);
    if (!stillThere) {
      setConnected(this.room, att.seat, false);
      await this.save();
      this.broadcast();
      this.emit([['player_left', { phase: this.room.status }, true]], att.seat);
    }
  }

  async alarm() {
    const now = Date.now();
    // 알람은 하나뿐이라 "차례 마감(차례만 넘김)"과 "방 정리"를 함께 쓴다
    if (this.room.status === 'playing' && this.room.deadline && timeout(this.room, now)) {
      await this.save(false); // 차례가 저절로 넘어간 것은 "활동"으로 치지 않아 방 정리 시각을 늘리지 않는다
      this.broadcast();
      this.emit([['turn_skipped', {}, false]]);
      return;
    }
    if (now < (this.room.idleAt ?? 0)) { await this.schedule(); return; }
    for (const ws of this.ctx.getWebSockets()) { try { ws.close(1000, 'room expired'); } catch { /* 이미 닫힘 */ } }
    await this.ctx.storage.deleteAll();
    this.room = createRoom();
  }

  async save(touch = true) {
    if (touch) this.room.idleAt = Date.now() + IDLE_MS;
    await this.ctx.storage.put('room', this.room);
    await this.schedule();
  }

  async schedule() {
    const r = this.room;
    const at = r.status === 'playing' && r.deadline ? Math.min(r.deadline + GRACE_MS, r.idleAt) : r.idleAt;
    await this.ctx.storage.setAlarm(at);
  }

  // 익명 사용 기록. withAid가 true인 것만 그 자리의 익명 번호를 붙인다(이름·방 코드 원문은 보내지 않는다).
  emit(list, seat) {
    if (!this.env.STATS || !list.length) return;
    const aid = seat === undefined || seat === null ? null : this.room.players[seat]?.aid ?? null;
    const recs = list.map(([n, p, withAid]) => serverRecord(n, p, { aid: withAid ? aid : null, room: this.room.rh })).filter(Boolean);
    if (!recs.length) return;
    const stub = this.env.STATS.get(this.env.STATS.idFromName('main'));
    this.ctx.waitUntil(stub.fetch('https://stats/add', { method: 'POST', body: JSON.stringify(recs) }).then(() => {}, () => {}));
  }

  startProps() {
    return { courses: this.room.settings.courses, turn: this.room.settings.turnSeconds, n: this.room.games };
  }

  overProps(reason) {
    const g = this.room.game;
    const sc = scores(g);
    const bp = bonusPoints(g);
    return { reason, dur: Math.round((Date.now() - (this.room.startedAt ?? Date.now())) / 1000), moves: this.room.moves ?? 0, skips: this.room.skipTotal ?? 0, gap: Math.abs(sc[0] - sc[1]), bonus: (bp[0] + bp[1]) / 10 };
  }

  send(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch { /* 끊긴 소켓 */ } }

  broadcast() {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment();
      if (att && att.seat !== undefined) this.send(ws, payload(this.room, att.seat));
    }
  }
}

async function shortHash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`hansang:${text}`));
  return [...new Uint8Array(d)].slice(0, 5).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const KEEP_MS = 180 * 24 * 60 * 60 * 1000; // 익명 기록은 180일만 보관
const PER_AID_PER_HOUR = 300; // 한 사람이 한 시간에 보낼 수 있는 기록 수(도배 방지)

// 익명 사용 기록 저장소: 방과 별개인 Durable Object 하나가 SQLite에 쌓고, /stats로 요약해서 돌려준다.
export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS ev (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, n TEXT NOT NULL, a TEXT, s TEXT, r TEXT, p TEXT)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS ev_t ON ev(t)');
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/add') {
      const recs = await request.json();
      this.add(Array.isArray(recs) ? recs.slice(0, 50) : []);
      return new Response(null, { status: 204 });
    }
    if (request.method === 'GET' && url.pathname === '/summary') {
      const days = Math.max(1, Math.min(180, Number(url.searchParams.get('days')) || 14));
      const now = Date.now();
      const rows = this.sql.exec('SELECT t, n, a, s, r, p FROM ev WHERE t >= ? ORDER BY t LIMIT 100000', now - days * 24 * 60 * 60 * 1000)
        .toArray().map((x) => ({ ...x, p: JSON.parse(x.p || '{}') }));
      const out = summarize(rows, { now, days });
      if (url.searchParams.get('raw') === '1') out.raw = rows.slice(-100); // 확인용: 최근 100건 원본
      return Response.json(out);
    }
    return new Response('not found', { status: 404 });
  }

  add(recs) {
    const now = Date.now();
    for (const r of recs) {
      if (!r || typeof r.n !== 'string') continue;
      if (r.a) {
        const c = this.sql.exec('SELECT COUNT(*) AS c FROM ev WHERE a = ? AND t > ?', r.a, now - 60 * 60 * 1000).toArray()[0].c;
        if (c >= PER_AID_PER_HOUR) continue;
      }
      this.sql.exec('INSERT INTO ev (t, n, a, s, r, p) VALUES (?, ?, ?, ?, ?, ?)', now, r.n, r.a ?? null, r.s ?? null, r.r ?? null, JSON.stringify(r.p ?? {}));
    }
    if (Math.random() < 0.02) this.sql.exec('DELETE FROM ev WHERE t < ?', now - KEEP_MS);
  }
}

const allowedOrigins = (env) => (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

// 브라우저가 보내는 익명 사용 기록. 허용된 주소에서 온 것만 받고, 본문은 허용 목록으로 걸러 저장한다.
async function handleEvent(request, env) {
  const origin = request.headers.get('Origin');
  const ok = !!origin && allowedOrigins(env).includes(origin);
  const cors = ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: cors });
  if (request.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!ok) return new Response('forbidden origin', { status: 403 });
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return new Response('too large', { status: 413, headers: cors });
  const recs = parseClientBatch(await request.text());
  if (!recs) return new Response('bad request', { status: 400, headers: cors });
  if (env.STATS) {
    const stub = env.STATS.get(env.STATS.idFromName('main'));
    await stub.fetch('https://stats/add', { method: 'POST', body: JSON.stringify(recs) });
  }
  return new Response(null, { status: 204, headers: cors });
}

const sameKey = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

// 요약 보기(관리자용): STATS_KEY 비밀값을 아는 사람만. 값은 코드나 저장소에 넣지 않는다.
async function handleStats(request, env, url) {
  if (!env.STATS_KEY || !env.STATS) return new Response('not found', { status: 404 });
  const key = request.headers.get('x-stats-key') ?? url.searchParams.get('key');
  if (!sameKey(key, env.STATS_KEY)) return new Response('not found', { status: 404 });
  const q = new URLSearchParams();
  for (const k of ['days', 'raw']) if (url.searchParams.get(k)) q.set(k, url.searchParams.get(k));
  return env.STATS.get(env.STATS.idFromName('main')).fetch(`https://stats/summary?${q}`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/e') return handleEvent(request, env);
    if (url.pathname === '/stats') return handleStats(request, env, url);
    const m = url.pathname.match(/^\/ws\/([A-Za-z0-9]+)$/);
    if (!m) return new Response('hansang server', { status: 200 });

    const origin = request.headers.get('Origin');
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (origin && !allowed.includes(origin)) return new Response('forbidden origin', { status: 403 });

    const code = m[1].toUpperCase();
    if (!CODE_RE.test(code)) return new Response('bad room code', { status: 400 });
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    return stub.fetch(request);
  },
};
