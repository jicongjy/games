// Cloudflare Worker: 목록 사이트의 "의견 남기기"가 보낸 글을 저장한다.
// POST /          의견 저장 (허용된 사이트 주소에서 온 요청만)
// GET  /list      저장된 의견 보기 (FEEDBACK_KEY 비밀값을 아는 사람만)
import { DurableObject } from 'cloudflare:workers';
import { parseFeedback, allowedOrigins, RateLimiter, sameKey, MAX_BODY } from './logic.js';

const KEEP_ROWS = 2000;

export class Box extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.limit = new RateLimiter();
    this.sql.exec('CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, game TEXT NOT NULL, text TEXT NOT NULL)');
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/add') {
      const { game, text, who } = await request.json();
      if (!this.limit.take(String(who || ''))) return new Response('slow down', { status: 429 });
      this.sql.exec('INSERT INTO feedback (t, game, text) VALUES (?, ?, ?)', Date.now(), game, text);
      this.sql.exec('DELETE FROM feedback WHERE id <= (SELECT MAX(id) FROM feedback) - ?', KEEP_ROWS);
      return new Response(null, { status: 204 });
    }
    if (request.method === 'GET' && url.pathname === '/list') {
      const rows = this.sql.exec('SELECT id, t, game, text FROM feedback ORDER BY id DESC LIMIT 200').toArray();
      return Response.json(rows.map((r) => ({ id: r.id, at: new Date(r.t).toISOString(), game: r.game, text: r.text })));
    }
    return new Response('not found', { status: 404 });
  }
}

const box = (env) => env.BOX.get(env.BOX.idFromName('main'));

async function handlePost(request, env, cors) {
  const len = request.headers.get('Content-Length'); // 길이를 밝히지 않은 요청은 읽기 전에 거절한다
  if (len === null || !(Number(len) <= MAX_BODY)) return new Response('too large', { status: 413, headers: cors });
  const fb = parseFeedback(await request.text());
  if (!fb) return new Response('bad request', { status: 400, headers: cors });
  const who = request.headers.get('CF-Connecting-IP') || '';
  const r = await box(env).fetch('https://box/add', { method: 'POST', body: JSON.stringify({ ...fb, who }) });
  return new Response(null, { status: r.status, headers: cors });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/list' && request.method === 'GET') {
      const key = request.headers.get('x-feedback-key'); // 주소에 키를 넣으면 기록에 남아서 헤더로만 받는다
      if (!env.FEEDBACK_KEY || !sameKey(key, env.FEEDBACK_KEY)) return new Response('not found', { status: 404 });
      return box(env).fetch('https://box/list');
    }
    const origin = request.headers.get('Origin');
    const ok = !!origin && allowedOrigins(env.ALLOWED_ORIGINS).includes(origin);
    const cors = ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
    if (request.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: cors });
    if (!ok) return new Response('forbidden', { status: 403 });
    if (request.method === 'POST' && url.pathname === '/') return handlePost(request, env, cors);
    return new Response('not found', { status: 404, headers: cors });
  },
};
