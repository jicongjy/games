import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeedback, RateLimiter, sameKey, allowedOrigins, MAX_TEXT } from './logic.js';

test('정상 의견은 게임 이름과 글로 바뀐다', () => {
  assert.deepEqual(parseFeedback(JSON.stringify({ game: '차려내라! 한 상', text: ' 재미있어요 ' })), { game: '차려내라! 한 상', text: '재미있어요' });
});
test('게임 이름이 없으면 전체', () => {
  assert.equal(parseFeedback(JSON.stringify({ text: 'a' })).game, '전체');
});
test('빈 글, 깨진 JSON, 글자가 아닌 값은 거절', () => {
  assert.equal(parseFeedback(JSON.stringify({ text: '   ' })), null);
  assert.equal(parseFeedback('{'), null);
  assert.equal(parseFeedback(JSON.stringify({ text: 5 })), null);
  assert.equal(parseFeedback(''), null);
});
test('너무 긴 글은 자르고, 본문이 너무 크면 거절', () => {
  assert.equal(parseFeedback(JSON.stringify({ text: 'a'.repeat(3000) })).text.length, MAX_TEXT);
  assert.equal(parseFeedback('x'.repeat(5000)), null);
});
test('꺾쇠와 제어 문자는 지운다', () => {
  assert.equal(parseFeedback(JSON.stringify({ text: '<b>안녕</b>\u0001' })).text, 'b안녕/b');
});
test('시간당 횟수 제한', () => {
  const l = new RateLimiter(2, 1000);
  assert.ok(l.take('a', 0)); assert.ok(l.take('a', 1)); assert.ok(!l.take('a', 2));
  assert.ok(l.take('b', 2)); assert.ok(l.take('a', 1500));
});
test('관리자 키 비교와 허용 주소 목록', () => {
  assert.ok(sameKey('abc', 'abc')); assert.ok(!sameKey('abc', 'abd')); assert.ok(!sameKey(null, 'abc'));
  assert.deepEqual(allowedOrigins(' https://a.io, http://l:1 ,'), ['https://a.io', 'http://l:1']);
});
