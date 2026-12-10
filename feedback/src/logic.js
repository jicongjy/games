// 의견 받기: 들어온 본문을 검사하고, 한 사람이 너무 자주 보내지 못하게 한다.
// Cloudflare 런타임에 의존하지 않아서 Node에서 테스트할 수 있다.
// 저장하는 것: 시각, 게임 이름, 의견 글. 저장하지 않는 것: IP, 이름, 연락처.

export const MAX_BODY = 4096;
export const MAX_TEXT = 1000;
export const MAX_GAME = 40;
export const PER_HOUR = 5;

const clean = (s, n) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, '').trim().slice(0, n);

// 본문(JSON 글자)을 검사해서 { game, text }로 바꾼다. 잘못된 것은 null.
export function parseFeedback(text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_BODY) return null;
  let body;
  try { body = JSON.parse(text); } catch { return null; }
  if (!body || typeof body !== 'object') return null;
  if (typeof body.text !== 'string') return null;
  const t = clean(body.text, MAX_TEXT);
  if (!t) return null;
  const game = typeof body.game === 'string' && clean(body.game, MAX_GAME) ? clean(body.game, MAX_GAME) : '전체';
  return { game, text: t };
}

export const allowedOrigins = (value) => (value || '').split(',').map((s) => s.trim()).filter(Boolean);

// 시간당 횟수 제한. 접속 주소(IP)는 메모리에만 잠깐 두고 저장하지 않는다.
export class RateLimiter {
  constructor(max = PER_HOUR, windowMs = 60 * 60 * 1000) {
    this.max = max; this.windowMs = windowMs; this.hits = new Map();
  }
  take(key, now = Date.now()) {
    const list = (this.hits.get(key) || []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.max) { this.hits.set(key, list); return false; }
    list.push(now); this.hits.set(key, list);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (!v.some((t) => now - t < this.windowMs)) this.hits.delete(k);
    return true;
  }
}

// 관리자 키 비교(길이가 같을 때 끝까지 비교)
export function sameKey(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
