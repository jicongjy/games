// 플레이 기록(기기 안에만 저장). 이름, 연락처, 접속 정보는 남기지 않고, 어디로도 보내지 않는다.
// 지인에게 해 보게 한 뒤 지도 아래 "기록 복사"로 내용을 받아 본다. 사람 수 집계용이 아니라 관찰 보조용이다.
// 남기는 것: 접속 횟수, 판(시도)마다 의뢰, 걸린 시간, 누른 단추 횟수, 되돌리기 횟수, 결과(별 개수 또는 그만둠), 튜토리얼 완주 여부.
(function () {
  var ST = window.ST;
  // 주소 끝에 ?slot=이름 을 붙이면 다른 저장 칸을 쓴다(시험용). 저장 키는 게임 저장과 같은 규칙을 따른다.
  var slot = (location.search.match(/[?&]slot=([a-z0-9]+)/) || [])[1];
  var KEY = 'small-town:log' + (slot ? '-' + slot : '');
  var MAX_ATTEMPTS = 300, MAX_EVENTS = 200;
  // 같은 뜻의 단추는 한 이름으로 센다
  var ALIAS = { wundo: 'undo', undo: 'undo', wcell: 'cell', cell: 'cell', dcell: 'cell', wend: 'end_day', drest: 'end_day',
    restart: 'restart', werase: 'erase', redraw: 'redraw', wpiece: 'pick', card: 'pick', wbuy: 'buy', werrand: 'errand', wsell: 'sell' };
  var SKIP = { noop: 1, tip: 1, pinfo: 1, detailclose: 1, dexsel: 1, wnote: 1, wshop: 1, wpop: 1, dkopen: 1, tnext: 1 };

  var data = read();
  var cur = null;       // 지금 하는 판(시도)
  var t0 = Date.now();

  function now() { return new Date().toISOString().slice(0, 19); }
  function read() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.v === 1) return d;
    } catch (e) {}
    return { v: 1, first: now(), sessions: 0, attempts: [], events: [] };
  }
  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 저장이 막혀도 게임에는 영향이 없다 */ }
  }
  function event(name, extra) {
    var e = { t: now(), n: name };
    if (extra) for (var k in extra) e[k] = extra[k];
    data.events.push(e);
    if (data.events.length > MAX_EVENTS) data.events.shift();
    write();
  }
  function attemptStart(quest, tutorial, rule) {
    if (cur) attemptEnd('abandon');   // 끝내지 않고 다시 시작했거나 다른 화면으로 나간 판
    cur = { quest: quest, rule: rule, tut: !!tutorial, start: now(), at: Date.now(), acts: {}, undo: 0 };
  }
  function attemptEnd(outcome, res) {
    if (!cur) return;
    var a = cur; cur = null;
    var rec = { quest: a.quest, rule: a.rule, tut: a.tut, start: a.start, sec: Math.round((Date.now() - a.at) / 1000), out: outcome, acts: a.acts };
    if (res) { rec.base = !!res.base; rec.stars = res.stars; }
    data.attempts.push(rec);
    if (data.attempts.length > MAX_ATTEMPTS) data.attempts.shift();
    write();
  }
  // 눌린 단추를 지금 판에 센다. 판이 아닌 화면의 단추는 세지 않는다.
  function act(name) {
    if (!cur || SKIP[name]) return;
    var k = ALIAS[name] || name;
    cur.acts[k] = (cur.acts[k] || 0) + 1;
  }
  function exportText() {
    if (cur) {   // 진행 중인 판도 같이 보이게 한다(저장하지는 않는다)
      var live = { quest: cur.quest, rule: cur.rule, tut: cur.tut, start: cur.start, sec: Math.round((Date.now() - cur.at) / 1000), out: 'playing', acts: cur.acts };
      return JSON.stringify({ v: 1, first: data.first, sessions: data.sessions, device: device(), attempts: data.attempts.concat([live]), events: data.events }, null, 1);
    }
    return JSON.stringify({ v: 1, first: data.first, sessions: data.sessions, device: device(), attempts: data.attempts, events: data.events }, null, 1);
  }
  function device() { return window.matchMedia && window.matchMedia('(pointer:coarse)').matches ? 'touch' : 'mouse'; }
  function clear() { data = { v: 1, first: now(), sessions: 1, attempts: [], events: [] }; cur = null; write(); }

  // 페이지를 닫거나 새로고침하면 지금 판은 사라지므로 "나감"으로 닫는다
  window.addEventListener('pagehide', function () { if (cur) attemptEnd('left'); });

  data.sessions++;
  write();

  ST.log = { event: event, attemptStart: attemptStart, attemptEnd: attemptEnd, act: act, exportText: exportText, clear: clear, count: function () { return data.attempts.length; } };
})();
