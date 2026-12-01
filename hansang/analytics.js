// 익명 사용 기록(화면 쪽). 서버의 허용 목록(server/src/stats.js)에 있는 기록만 보낸다.
// 보내지 않는 것: 이름, 방 코드, 연락처, 위치, 광고 ID. 이 기기에 임의로 만든 익명 번호만 쓴다.
// 사용자가 홈 화면의 "익명 사용 기록 안내"에서 끌 수 있고, 브라우저의 "추적 안 함"(DNT)이 켜져 있으면 처음부터 끈다.

const uuid = () => (crypto.randomUUID
  ? crypto.randomUUID()
  : 'x' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''));

export function createAnalytics({ store, endpoint }) {
  const sid = uuid(); // 이 접속(페이지를 연 한 번)의 번호
  let queue = [];
  let timer = null;

  const dnt = () => navigator.doNotTrack === '1' || window.doNotTrack === '1';
  function enabled() {
    if (!endpoint()) return false;
    const p = store.get('analytics');
    if (p === '1') return true;
    if (p === '0') return false;
    return !dnt();
  }
  // 방문자 번호: 켜져 있을 때만 만든다. 끄면 지운다.
  function aid() {
    if (!enabled()) return undefined;
    let a = store.get('aid');
    if (!a) { a = uuid(); store.set('aid', a); }
    return a;
  }

  function send(events, beacon) {
    const url = endpoint();
    if (!url || !events.length) return;
    const body = JSON.stringify({ a: aid(), s: sid, ev: events });
    try {
      if (beacon && navigator.sendBeacon) { navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' })); return; }
      fetch(url, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' }, mode: 'cors' }).catch(() => {});
    } catch (e) { /* 기록 실패는 게임에 영향을 주지 않는다 */ }
  }

  function flush(beacon = false) {
    clearTimeout(timer);
    timer = null;
    while (queue.length) send(queue.splice(0, 10), beacon);
  }

  function track(name, props) {
    if (!enabled()) return;
    queue.push({ n: name, p: props });
    if (queue.length >= 8) flush();
    else if (!timer) timer = setTimeout(flush, 4000);
  }

  function setEnabled(on) {
    store.set('analytics', on ? '1' : '0');
    if (!on) { queue = []; store.del('aid'); } // 끄면 쌓인 것과 번호를 지운다
  }

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
  window.addEventListener('pagehide', () => flush(true));

  return { track, enabled, aid, setEnabled, flush, sid };
}
