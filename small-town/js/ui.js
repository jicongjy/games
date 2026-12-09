// 화면. 누를 때마다 화면 전체를 다시 그리는 단순한 방식이다.
(function () {
  var ST = window.ST;
  var app = document.getElementById('app');
  // 주소 끝에 ?slot=이름 을 붙이면 다른 저장 칸을 쓴다(시험용).
  var slot = (location.search.match(/[?&]slot=([a-z0-9]+)/) || [])[1];
  var KEY = 'small-town:save' + (slot ? '-' + slot : '');

  var save = load();
  var V = { name: 'title' };
  var Q = null;        // 지금 하는 의뢰
  var G = null;        // 지금 판의 상태
  var hist = [];       // 되돌리기용 기록
  var sel = null;      // 고른 손패 번호
  var fx = null;       // 방금 놓은 결과(움직임 표시용)
  var draft = null;    // 짐 싸는 중인 내용
  var result = null;   // 평가 결과
  var tut = null;      // 튜토리얼 진행 상태

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.coll) {
        // 튜토리얼이 따로 생기기 전의 저장: 튜토리얼은 한 것으로 치고, 튜토리얼 선물을 넣어 준다
        if (s.tut === undefined) {
          s.tut = true;
          ST.TUTOR.quest.rewards.forEach(function (rw) { if (rw.p) s.coll[rw.p] = (s.coll[rw.p] || 0) + 1; });
          try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
        }
        return s;
      }
    } catch (e) {}
    return null;
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {}
  }
  function fresh(name) {
    var coll = {};
    for (var k in ST.START) coll[k] = ST.START[k];
    return { name: name, coll: coll, relics: [], stars: {}, picks: {}, eq: [], bags: {}, ended: false, tut: false };
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function img(name, ground, size, cls) {
    return '<img class="px ' + (cls || '') + '" alt="" src="' + ST.url(name, ground, size) + '">';
  }
  function starsHtml(n, big) {
    var h = '<span class="stars' + (big ? ' big' : '') + '">';
    for (var i = 0; i < 3; i++) h += img(i < n ? 'star' : 'star_off');
    return h + '</span>';
  }
  function quest(id) {
    for (var i = 0; i < ST.QUESTS.length; i++) if (ST.QUESTS[i].id === id) return ST.QUESTS[i];
    return null;
  }
  function unlocked(i) { return i === 0 || (save.stars[ST.QUESTS[i - 1].id] || 0) > 0; }
  function portrait(q) {
    var h = '<span class="portrait' + (q.portraits.length > 1 ? ' two' : '') + '">';
    q.portraits.forEach(function (p) { h += img(p); });
    return h + '</span>';
  }
  function gainText(g) {
    var out = [];
    ST.RES_ORDER.forEach(function (r) { if (g[r]) out.push(ST.RES[r].name + '+' + g[r]); });
    return out;
  }
  function goalLine(g, s, star) {
    var done = s ? ST.meets(s, g) : false;
    var extra = '';
    if (s && g.t === 'balance') extra = ' (왼쪽 ' + s.pL + ' : 오른쪽 ' + s.pR + ')';
    return '<div class="goal' + (done ? ' done' : '') + '"><span class="box"></span>' +
      (star ? img('star', null, null, 'gs') : '') + '<span>' + esc(ST.goalText(g)) + extra + '</span></div>';
  }
  // 의뢰 조건을 그림 카드로 크게 보여 준다(의뢰 조건 화면용). 기본 조건과 별이 붙는 추가 목표를 나눈다
  // 의뢰 조건 화면용. 꼭 할 일은 큰 그림 카드로, 별을 더 받는 일은 작은 딱지로 보여 준다
  function goalTile(g) {
    var h = '<div class="gt">';
    if (g.r) h += img(ST.RES[g.r].icon, null, null, 'gi') + '<span class="num">' + g.n + '<small>' + ST.RES[g.r].unit + '</small></span><span class="lbl">' + ST.RES[g.r].name + '</span>';
    else h += '<span class="pair">' + img('i_people') + '<b>=</b>' + img('i_people') + '</span><span class="lbl">양쪽 주민<br>똑같이</span>';
    return h + '</div>';
  }
  function bonusChip(g) {
    return '<span class="bchip">' + img('star') + (g.r ? img(ST.RES[g.r].icon, null, null, 'bi') + ST.RES[g.r].name + ' ' + g.n + ST.RES[g.r].unit : esc(ST.goalText(g))) + '</span>';
  }
  function goalTiles(q) {
    if (q.work) {
      var hw = '<div class="todo"><div class="todo-h">해야 할 일 <small>닷새마다 장날, 장날마다 빵을 내요</small></div><div class="gts n' + q.work.quota.length + '">';
      q.work.quota.forEach(function (n, i) {
        hw += '<div class="gt"><span class="mk">' + (i + 1) + '번째 장날</span>' + img('i_bread', null, null, 'gi') + '<span class="num">' + n + '<small>개</small></span></div>';
      });
      hw += '</div></div><div class="more"><div class="todo-h">여유가 되면 <small>하나 할 때마다 별 1개 더!</small></div><div class="bchips">';
      q.work.bonus.forEach(function (g) { hw += '<span class="bchip">' + img('star') + esc(ST.workGoalText(g)) + '</span>'; });
      return hw + '</div></div>';
    }
    if (q.days) {
      var hd = '<div class="todo"><div class="todo-h">해야 할 일 <small>닷새마다 장날, 장날마다 빵을 내요</small></div><div class="gts n' + q.days.quota.length + '">';
      q.days.quota.forEach(function (n, i) {
        hd += '<div class="gt"><span class="mk">' + (i + 1) + '번째 장날</span>' + img('i_bread', null, null, 'gi') + '<span class="num">' + n + '<small>개</small></span></div>';
      });
      hd += '</div></div><div class="more"><div class="todo-h">여유가 되면 <small>하나 할 때마다 별 1개 더!</small></div><div class="bchips">';
      q.days.bonus.forEach(function (g) { hd += '<span class="bchip">' + img('star') + esc(ST.daysGoalText(g)) + '</span>'; });
      return hd + '</div></div>';
    }
    var h = '<div class="todo"><div class="todo-h">해야 할 일</div><div class="gts n' + q.goals.length + '">';
    q.goals.forEach(function (g) { h += goalTile(g); });
    h += '</div></div><div class="more"><div class="todo-h">여유가 되면 <small>하나 할 때마다 별 1개 더!</small></div><div class="bchips">';
    q.bonus.forEach(function (g) { h += bonusChip(g); });
    return h + '</div></div>';
  }
  function goalsHtml(q, s) {
    var h = '';
    if (q.work) {
      h += '<div class="goal' + (s && s.won ? ' done' : '') + '"><span class="box"></span><span>장날 ' + q.work.quota.length + '번 넘기기</span></div>';
      q.work.bonus.forEach(function (g) {
        h += '<div class="goal' + (s && s.won && ST.work.meets(s, g) ? ' done' : '') + '"><span class="box"></span>' + img('star', null, null, 'gs') + '<span>' + esc(ST.workGoalText(g)) + '</span></div>';
      });
      return h;
    }
    if (q.days) {
      h += '<div class="goal' + (s && s.won ? ' done' : '') + '"><span class="box"></span><span>장날 ' + q.days.quota.length + '번 넘기기</span></div>';
      q.days.bonus.forEach(function (g) {
        h += '<div class="goal' + (s && s.won && ST.days.meets(s, g) ? ' done' : '') + '"><span class="box"></span>' + img('star', null, null, 'gs') + '<span>' + esc(ST.daysGoalText(g)) + '</span></div>';
      });
      return h;
    }
    q.goals.forEach(function (g) { h += goalLine(g, s, false); });
    q.bonus.forEach(function (g) { h += goalLine(g, s, true); });
    return h;
  }

  // ───── 화면들 ─────

  // 이야기 한 컷. 그림, 글, 넘기는 단추로 이루어진다.
  function cutArt(c) {
    var h = '<div class="art">';
    (c.imgs || []).forEach(function (n) { h += img(n, null, null, 'scn'); });
    (c.pieces || []).forEach(function (n) { h += img(n, null, 16, 'scnp'); });
    return h + '</div>';
  }
  function cutNav(i, total, back, next, nextLabel) {
    return '<div class="row"><button data-a="' + back + '"' + (i ? '' : ' disabled') + '>이전</button>' +
      '<span class="light" style="font-size:12px">' + (i + 1) + ' / ' + total + '</span>' +
      '<button class="primary" style="flex:1" data-a="' + next + '">' + nextLabel + '</button></div>';
  }

  // 첫 화면. 제목과 마을 그림, 시작 단추만 있다. 이야기는 "시작하기"를 눌러야 나온다.
  function vTitle() {
    var T = ST.TITLE, n = T.rows.length, h = '';
    h += '<div class="t-logo"><div class="t-sub">' + esc(T.tagline) + '</div><h1>할머니의<br>마을 노트</h1></div>';
    h += '<div class="t-wrap"><div class="t-scene" style="background-image:url(' + ST.ground('day', 3) + ')">';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      var sp = T.key[T.rows[r].charAt(c)];
      if (sp) h += '<span class="vt" style="left:' + (c * 100 / n) + '%;top:' + (r * 100 / n) + '%;width:' + (100 / n) + '%;height:' + (100 / n) + '%">' + img(sp, 'day', 16) + '</span>';
    }
    h += '<span class="t-walk" style="top:' + ((T.walk[0] + 0.15) * 100 / n) + '%;width:' + (190 / n) + '%;--a:' + (T.walk[1] * 100 / n) + '%;--b:' + (T.walk[2] * 100 / n) + '%">' +
      img('donkey') + img('hero') + '</span>';
    h += '</div></div>';
    h += '<div class="t-btns">' + (save
      ? '<button class="primary wide big" data-a="map">이어 하기</button>' +
        '<div class="light t-save">' + esc(save.name) + '의 노트 · 의뢰 ' + ST.QUESTS.filter(function (q) { return save.stars[q.id]; }).length + ' / ' + ST.QUESTS.length + '</div>' +
        '<button class="ghost small" data-a="reset">처음부터 다시</button>'
      : '<button class="primary wide big" data-a="newgame">시작하기</button>' +
        '<div class="light t-save">설치 없이 바로 시작해요. 진행은 이 기기에 저장돼요.</div>') + '</div>';
    return h;
  }

  function vStart() {
    var cuts = ST.TEXT.prologue, i = V.i, c = cuts[i];
    var h = '<div class="row between"><h1 class="light">' + ST.TEXT.title + '</h1>' +
      (c.name ? '' : '<button class="ghost small" data-a="proskip">건너뛰기</button>') + '</div><div class="gap"></div>';
    if (c.letter) {
      h += '<div class="desk"><div class="sticky"><span class="pin"></span><p>' + esc(c.text) + '</p><div class="from">' + esc(c.from) + '</div></div>' +
        '<div class="deskitems">' + img('note', null, null, 'di') + img('r_pencil', null, null, 'di') + '</div></div>';
    } else {
      h += '<div class="panel scene">' + cutArt(c) + '<p>' + esc(c.text) + '</p></div>';
    }
    if (c.name) {
      h += '<div class="panel"><p>노트 표지에 내 이름을 적자.</p>' +
        '<input type="text" id="nm" maxlength="8" placeholder="손주" autocomplete="off">' +
        '<div class="gap"></div><div class="row"><button data-a="proback">이전</button>' +
        '<button class="primary" style="flex:1" data-a="begin">노트를 편다</button></div></div>';
    } else {
      h += cutNav(i, cuts.length, 'proback', 'pronext', '다음');
    }
    return h;
  }

  // 지도. 골짜기 마을 그림 한 장이다. 의뢰를 끝내면 그 구역에 건물이 서고, 별을 모을수록 건물이 늘고, 의뢰인이 돌아다닌다.
  // 배치는 data.js의 ST.VALLEY에 있다.
  var BASE_SPRITE = { T: 'tree', p: 'pine', r: 'rock', '=': 'path', '~': 'water', '#': 'bridge' };
  function at(r, c, w, h) {
    var VL = ST.VALLEY;
    return 'left:' + (c * 100 / VL.cols) + '%;top:' + (r * 100 / VL.rows) + '%;width:' + ((w || 1) * 100 / VL.cols) + '%;height:' + ((h || 1) * 100 / VL.rows) + '%';
  }
  function vMap() {
    var VL = ST.VALLEY, total = 0, cleared = 0, now = -1;
    ST.QUESTS.forEach(function (q, i) {
      var st = save.stars[q.id] || 0;
      total += st; if (st) cleared++;
      if (now < 0 && !st) now = i;
    });
    if (now < 0) now = ST.QUESTS.length - 1;
    var h = '<div class="row between"><div><h1 class="light">' + ST.TEXT.title + '</h1>' +
      '<div class="light" style="font-size:12px;opacity:.8">' + esc(save.name) + '의 첫 번째 골짜기</div></div>' +
      '<span class="row" style="gap:6px"><button class="small" data-a="bag">짐</button><button class="small" data-a="dex">도감</button></span></div>';
    h += '<div class="light mapstat"><span>의뢰 ' + cleared + ' / ' + ST.QUESTS.length + ' · 별을 모을수록 마을이 커져요</span><span class="row" style="gap:4px">' + img('star', null, null, 'gs') + total + ' / ' + ST.QUESTS.length * 3 + '</span></div>';

    h += '<div class="vwrap"><div class="valley" style="background-image:url(' + ST.ground('day', 5) + ')">';
    var r, c;
    for (r = 0; r < VL.rows; r++) for (c = 0; c < VL.cols; c++) {
      var sp = BASE_SPRITE[VL.base[r].charAt(c)];
      if (sp) h += '<span class="vt" style="' + at(r, c) + '">' + img(sp, 'day', 16) + '</span>';
    }
    ST.QUESTS.forEach(function (q, i) {
      var A = VL.areas[q.id], st = save.stars[q.id] || 0, open = unlocked(i), state = st ? 'done' : (open ? 'open' : 'lock');
      var fresh = V.fresh === q.id, k = 0;
      A.always.forEach(function (t) { h += '<span class="vt' + (state === 'lock' ? ' far' : '') + '" style="' + at(t[0], t[1]) + '">' + img(t[2], 'day', 16) + '</span>'; });
      var signed = false;
      A.build.forEach(function (t) {
        if (t[3] <= st) {
          h += '<span class="vt' + (fresh ? ' rise' : '') + '" style="' + at(t[0], t[1]) + (fresh ? ';animation-delay:' + (0.25 * k++) + 's' : '') + '">' + img(t[2], 'day', 16) + '</span>';
        } else if (state === 'open' && !signed) {
          signed = true;
          h += '<span class="vt sign" style="' + at(t[0], t[1]) + '">' + img('sign', 'day', 16) + '</span>';
        } else {
          h += '<span class="vt lot' + (state === 'lock' ? ' far' : '') + '" style="' + at(t[0], t[1]) + '">' + (st ? img('star_off') : '') + '</span>';
        }
      });
      if (st) A.walk.forEach(function (w, n) {
        h += '<span class="walker" style="' + at(w[1] + 0.42, 0, 0.55, 0.55) + ';--a:' + (w[2] * 100 / VL.cols) + '%;--b:' + ((w[3] - 0.55) * 100 / VL.cols) + '%;animation-duration:' + (3 + (w[3] - w[2]) * 2.2 + n) + 's">' + img(w[0]) + '</span>';
      });
      var act = open ? 'data-a="intro" data-q="' + q.id + '"' : 'disabled';
      h += '<button class="area ' + state + '" style="' + at(A.box[0], A.box[1], A.box[3] - A.box[1] + 1, A.box[2] - A.box[0] + 1) + '" ' + act +
        ' aria-label="' + (i + 1) + '번째 의뢰 ' + (open ? esc(q.who) + ' ' + esc(q.title) : '앞의 의뢰를 먼저 끝내야 해요') + '"></button>';
      h += '<button class="plate ' + state + '" style="left:' + ((A.label[1] + 0.5) * 100 / VL.cols) + '%;top:' + ((A.label[0] + 0.5) * 100 / VL.rows) + '%" ' + act + ' tabindex="-1" aria-hidden="true">' +
        '<span><b>' + (i + 1) + '</b> ' + (open ? esc(q.who) : '? ? ?') + '</span>' + (st ? starsHtml(st) : (open ? '<em>새 의뢰</em>' : '')) + '</button>';
      if (i === now) h += '<span class="me" style="' + at(A.me, 4) + '">' + img('hero') + img('donkey') + '</span>';
    });
    h += '</div></div>';
    h += '<div class="center">' + (save.ended ? '<button class="ghost small" data-a="ending">노트 맨 뒷장</button>' : '') +
      '<button class="ghost small" data-a="tutorial">튜토리얼 다시</button>' +
      '<button class="ghost small" data-a="reset">처음부터 다시</button></div>' +
      '<div class="center"><button class="ghost small" data-a="logcopy">기록 복사 (' + ST.log.count() + '판)</button>' +
      '<button class="ghost small" data-a="logclear">기록 지우기</button></div>';
    return h;
  }

  // 마지막 의뢰를 끝내면 나오는 노트 맨 뒷장
  function vEnding() {
    var h = '<div class="panel scene"><div class="tag">노트 맨 뒷장</div>' + cutArt({ imgs: ['note'] });
    ST.TEXT.ending.forEach(function (l) { h += '<p style="margin-bottom:8px">' + esc(l) + '</p>'; });
    return h + '</div><button class="primary wide" data-a="map">지도로</button>';
  }

  function lendHtml(q) {
    if (!q.lend.length) return '';
    var cnt = {};
    q.lend.forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; });
    var parts = [];
    for (var id in cnt) parts.push(ST.PIECES[id].name + ' ' + cnt[id] + '개');
    return '<p class="muted">의뢰인이 내놓은 조각: ' + parts.join(', ') + (q.work ? ' (처음부터 가지고 시작해요)' : ' (짐 개수에 안 들어가요)') + '</p>';
  }

  // 의뢰 소개를 한 컷씩으로 나눈다: 길 위에서, 등장 카드, 의뢰인의 말
  function introCuts(q) {
    var cuts = [];
    (q.road || []).forEach(function (l) { cuts.push({ kind: 'road', text: l }); });
    if (q.arrive) cuts.push({ kind: 'arrive', text: q.arrive });
    cuts.push({ kind: 'card' });
    q.intro.forEach(function (l) { cuts.push({ kind: 'say', text: l }); });
    return cuts;
  }
  function isTut() { return Q === ST.TUTOR.quest; }
  function lesson(q, at) {
    if (!q.lesson || q.lesson.at !== at || (save.stars[q.id] || 0) > 0) return '';
    return noteMemo('할머니의 훈수', q.lesson.text);
  }
  function noteMemo(title, text) {
    return '<div class="memo coach"><div class="row" style="gap:8px;align-items:flex-start">' + img('grandma', null, null, 'roadc') +
      '<div>' + (title ? '<b>' + esc(title) + '</b>' : '') + esc(text) + '</div></div></div>';
  }

  function vIntro() {
    var q = Q, cuts = introCuts(q), i = V.i, h = '';
    if (i < cuts.length) {
      var c = cuts[i];
      h += '<div class="row between"><div class="light">' + (ST.QUESTS.indexOf(q) + 1) + '번째 의뢰</div>' +
        '<button class="ghost small" data-a="introskip">건너뛰기</button></div><div class="gap"></div>';
      if (c.kind === 'road') {
        h += '<div class="panel scene"><div class="tag">길 위에서</div>' + cutArt({ imgs: ['hero', 'donkey'] }) + '<p>' + esc(c.text) + '</p></div>';
      } else if (c.kind === 'arrive') {
        // 길과 의뢰인 사이를 잇는 장면: 마을에 도착해서 의뢰인을 처음 본다
        h += '<div class="panel scene"><div class="tag">마을에 도착했다</div><div class="art">' +
          (q.arriveArt || []).map(function (a) { return img(a, q.ground, 16, 'scnp'); }).join('') + '</div>' +
          '<div class="art small">' + img('hero', null, null, 'scn') + img('donkey', null, null, 'scn') + '</div><p>' + esc(c.text) + '</p></div>';
      } else if (c.kind === 'card') {
        // 의뢰인 등장. 길 위의 이야기와 달리 "의뢰가 시작된다"는 것이 보이도록 따로 꾸민다
        var qn = ST.QUESTS.indexOf(q) + 1;
        h += '<div class="qcard"><div class="qc-no">의뢰 ' + qn + ' / ' + ST.QUESTS.length + '</div>' +
          '<h1 class="qc-title">' + esc(q.title) + '</h1>' +
          '<div class="qc-stage" style="background-image:url(' + ST.ground(q.ground, q.id.charCodeAt(1)) + ')">' +
          '<span class="qc-ray"></span><span class="qc-who' + (q.portraits.length > 1 ? ' two' : '') + '">' + q.portraits.map(function (pt) { return img(pt); }).join('') + '</span></div>' +
          '<div class="qc-name"><small>의뢰인</small>' + esc(q.who) + '</div>' +
          '<p class="qc-bio">' + esc(q.bio) + '</p>' +
          '<div class="qc-note">' + img('grandma', null, null, 'gm') + '<p>' + esc(q.note) + '</p><span class="sig">할미가</span></div></div>';
      } else {
        h += '<div class="panel scene"><div class="tag">' + esc(q.who) + '</div><div class="art">' + portrait(q) + '</div><p>' + esc(c.text) + '</p></div>';
      }
      h += cutNav(i, cuts.length, 'introback', 'intronext', i === cuts.length - 1 ? '의뢰 조건 보기' : (c.kind === 'card' ? '의뢰 듣기' : '다음'));
      return h;
    }
    h += '<div class="panel cond"><div class="ask"><div class="who">' + portrait(q) + '<span>' + esc(q.who) + '</span></div>' +
      '<p class="bubble">' + esc(q.ask) + '</p></div>' + goalTiles(q) +
      (q.ruleText ? '<div class="rule"><b>이 땅의 규칙</b>' + esc(q.ruleText) + '</div>' : '') + lendHtml(q) + '</div>';
    if (q.work && save.relics.length) h += relicPick(q);
    h += '<div class="row"><button data-a="map">지도로</button><button data-a="story">이야기 다시 보기</button>' +
      (q.work ? '<button class="primary" style="flex:1" data-a="wstart">출발</button></div>' : '<button class="primary" style="flex:1" data-a="pack">짐 싸기</button></div>');
    return h;
  }

  // 일꾼 규칙: 두부 안장 주머니에 넣을 유물을 고른다(두 개까지). 고른 것은 저장해서 다음 의뢰에도 이어진다.
  function relicPick(q) {
    var eq = eqRelics(), h = lesson(q, 'relic') + '<div class="panel relics"><div class="row between"><h2>안장 주머니 (유물)</h2><span>' + eq.length + ' / 2</span></div><div class="rchips">';
    ST.RELIC_ORDER.forEach(function (id) {
      if (save.relics.indexOf(id) < 0) return;
      var on = eq.indexOf(id) >= 0, r = ST.RELICS[id];
      h += '<button class="small rchip' + (on ? ' on' : '') + '" data-a="wrelic" data-id="' + id + '"' + (!on && eq.length >= 2 ? ' disabled' : '') + ' aria-pressed="' + on + '">' + img(r.sprite) + r.name + '</button>';
    });
    h += '</div>';
    eq.forEach(function (id) { h += '<p class="muted" style="margin:4px 0 0"><b>' + esc(ST.RELICS[id].name) + '</b> ' + esc(ST.RELICS[id].desc) + '</p>'; });
    if (!eq.length) h += '<p class="muted" style="margin:4px 0 0">가진 유물을 눌러 넣어요. 안 넣어도 돼요.</p>';
    return h + '</div>';
  }
  function eqRelics() { return (save.eq || []).filter(function (r) { return save.relics.indexOf(r) >= 0; }).slice(0, 2); }
  function owned() {
    var n = 0;
    for (var k in save.coll) n += save.coll[k];
    return n;
  }
  function draftCount() {
    var n = 0;
    for (var k in draft.bag) n += draft.bag[k];
    return n;
  }
  function limit() {
    var l = (V.manage ? 8 : Q.limit) + (draft.relics.indexOf('carrot') >= 0 ? 1 : 0);
    return Math.min(l, owned());
  }
  // 짐은 하나만 저장한다. 지도 메뉴에서 고치든 의뢰에 들어가며 고치든 같은 짐이다.
  function makeDraft() {
    draft = { bag: {}, relics: (save.eq || []).filter(function (r) { return save.relics.indexOf(r) >= 0; }).slice(0, 2) };
    var prev = save.lastBag, lim = limit(), n = 0;
    if (prev) {
      ST.PIECE_ORDER.forEach(function (id) {
        var c = Math.min(prev[id] || 0, save.coll[id] || 0);
        if (c > 0) draft.bag[id] = c;
      });
      return;
    }
    // 처음 싸는 짐은 가진 것에서 골고루 채워 둔다
    var guard = 0;
    while (n < lim && guard++ < 50) {
      for (var i = 0; i < ST.PIECE_ORDER.length && n < lim; i++) {
        var id = ST.PIECE_ORDER[i];
        if ((draft.bag[id] || 0) < (save.coll[id] || 0)) { draft.bag[id] = (draft.bag[id] || 0) + 1; n++; }
      }
    }
    keepDraft();
  }
  function keepDraft() {
    save.lastBag = JSON.parse(JSON.stringify(draft.bag));
    save.eq = draft.relics.slice();
    persist();
  }

  // 짐 싸기. 위는 두부 등의 칸(인벤토리), 아래는 가진 조각 전부. 아래에서 누르면 칸에 들어가고, 칸을 누르면 빠진다.
  function vPack() {
    var q = V.manage ? null : Q, lim = limit(), n = draftCount();
    var info = V.info, io = info ? (ST.PIECES[info] || ST.RELICS[info]) : null;
    var h = q ? lesson(q, 'pack') + (save.relics.length ? lesson(q, 'relic') : '') : '';
    h += '<div class="panel pk"><div class="row between"><h2>' + (q ? '짐 확인하기' : '두부의 짐') + '</h2><span class="' + (n > lim ? 'over' : '') + '">' + n + ' / ' + lim + '</span></div>' +
      '<p class="pinfo">' + (io ? '<b>' + io.name + '</b> ' + esc(io.desc) : '아래에서 조각을 누르면 두부 등에 실려요. 실은 조각을 누르면 내려놓아요.' + (q && q.rule === 'six' ? ' 이장님 의뢰는 6개만!' : '')) + '</p>';

    // 두부 등의 칸
    var packed = [];
    ST.PIECE_ORDER.forEach(function (id) { for (var k = 0; k < (draft.bag[id] || 0); k++) packed.push(id); });
    h += '<div class="slots">';
    for (var i = 0; i < Math.max(lim, n); i++) {
      var id = packed[i];
      h += id
        ? '<button class="slot full' + (i >= lim ? ' over' : '') + '" data-a="less" data-id="' + id + '" aria-label="' + ST.PIECES[id].name + ' 내려놓기">' + img(id, null, 16) + '<span>' + ST.PIECES[id].name + '</span></button>'
        : '<span class="slot">빈 칸</span>';
    }
    if (q) q.lend.forEach(function (id) { h += '<span class="slot full lend">' + img(id, null, 16) + '<span>' + ST.PIECES[id].name + '</span><em>의뢰인</em></span>'; });
    h += '</div>';
    if (q && q.lend.length) h += '<p class="muted">"의뢰인" 표시는 의뢰인이 내놓은 조각이에요. 칸을 차지하지 않아요.</p>';

    if (save.relics.length) {
      h += '<div class="row between" style="margin-top:8px"><h2>안장 주머니 (유물)</h2><span>' + draft.relics.length + ' / 2</span></div><div class="rchips">';
      ST.RELIC_ORDER.forEach(function (id) {
        if (save.relics.indexOf(id) < 0) return;
        var on = draft.relics.indexOf(id) >= 0, r = ST.RELICS[id];
        h += '<button class="small rchip' + (on ? ' on' : '') + '" data-a="relic" data-id="' + id + '"' + (!on && draft.relics.length >= 2 ? ' disabled' : '') +
          ' aria-pressed="' + on + '">' + img(r.sprite) + r.name + '</button>';
      });
      h += '</div>';
    }

    // 가진 조각 전부
    h += '<h2 style="margin-top:10px">가진 조각 <small class="muted">' + owned() + '개</small></h2><div class="owned">';
    ST.PIECE_ORDER.forEach(function (id) {
      var have = save.coll[id] || 0, c = draft.bag[id] || 0;
      for (var k = 0; k < have; k++) {
        var inBag = k < c;
        h += '<button class="own' + (inBag ? ' in' : '') + '" data-a="' + (inBag ? 'less' : 'more') + '" data-id="' + id + '" aria-label="' + ST.PIECES[id].name + (inBag ? ' 내려놓기' : ' 싣기') + '">' +
          img(id, null, 16) + '<span>' + ST.PIECES[id].name + '</span>' + (inBag ? '<em>실음</em>' : '') + '</button>';
      }
    });
    h += '</div></div>';
    if (q) {
      h += '<div class="row"><button data-a="intro" data-skip="1" data-q="' + q.id + '">돌아가기</button>' +
        '<button class="primary" style="flex:1" data-a="go"' + (n === lim ? '' : ' disabled') + '>' +
        (n === lim ? '이 짐으로 출발' : (n < lim ? (lim - n) + '개 더 싣기' : (n - lim) + '개 내려놓기')) + '</button></div>';
    } else {
      h += '<button class="primary wide" data-a="map">마을로 돌아가기</button>';
    }
    return h;
  }

  function terrainSprite(t, i) {
    if (t === 'water') return 'water';
    if (t === 'wall') return 'wall';
    if (t === 'rock') return 'rock';
    if (t === 'pine') return 'pine';
    return i % 2 ? 'pine' : 'tree';
  }

  // 튜토리얼. 지금 판의 상태를 보고 몇 번째 단계인지 정한다(되돌리기를 눌러도 맞게 따라간다).
  // need는 지금 집어야 하는 조각, cells는 놓을 수 있는 칸, wait는 "다음"을 눌러야 넘어가는 단계.
  function tutStep() {
    if (!tut || !isTut() || Q.work) return null;
    var T = ST.TUTOR, s = G, i, k;
    if (tut.pre < T.pre.length) return { wait: true, text: T.pre[tut.pre].text, focus: T.pre[tut.pre].focus || 'none' };
    if (s.n === 0) return { need: 'field', cells: [T.cells.field1], text: T.field1 };
    if (s.n === 1) return { need: 'field', cells: [T.cells.field2], text: T.field2 };
    if (s.n === 2) return { need: 'bakery', cells: [T.cells.bakery], text: T.bakery };
    if (s.n === 3 && !tut.ack) return { wait: true, text: T.why };
    var empty = [], near = [];
    for (i = 0; i < 25; i++) {
      if (s.board[i]) continue;
      empty.push(i);
      var ns = [i - 5, i + 5, i % 5 ? i - 1 : -1, i % 5 < 4 ? i + 1 : -1];
      for (k = 0; k < 4; k++) if (ns[k] >= 0 && ns[k] < 25 && s.board[ns[k]] && s.board[ns[k]].id === 'house') { near.push(i); break; }
    }
    if (s.n === 3) return { need: 'house', cells: empty, text: T.house1 };
    if (s.n === 4) return { need: 'house', cells: near, text: T.house2 };
    return { free: true, text: T.free };
  }
  function coach(ts) {
    if (!ts) return '';
    return '<div class="memo coach"><div class="row" style="gap:8px;align-items:flex-start">' + img('grandma', null, null, 'roadc') +
      '<div style="flex:1">' + esc(ts.text) +
      (ts.wait ? '<div style="text-align:right;margin-top:6px"><button class="small primary" data-a="tnext">다음</button></div>' : '') +
      '</div></div></div>';
  }

  // 짓기 화면. 스크롤 없이 한 화면에 들어오도록, 남는 높이만큼 땅 크기를 맞춘다(style.css의 .v-build).
  function vBuild() {
    var q = Q, s = G, h = '';
    var stuck = !s.over && !ST.canMove(s);
    var done = s.over || stuck;
    var ts = tutStep();
    var lock = ts && !ts.free;          // 튜토리얼이 순서를 정해 주는 동안
    function foc(part) { return ts && ts.focus ? (ts.focus === part ? ' focus' : ' dimmed') : ''; }

    h += '<div class="row between"><div class="light bt">' + esc(q.who) + ' · ' + esc(q.title) + '</div>' +
      '<span class="row" style="gap:6px">' + (ts ? '' : '<button class="small" data-a="tip">메모</button>') +
      (isTut() && !save.tut ? '<button class="small" data-a="tutskip">튜토리얼 건너뛰기</button>' : '<button class="small" data-a="quit">그만두기</button>') + '</span></div>';

    h += coach(ts);
    if (!ts && V.tip) h += '<div class="memo"><b>할머니의 메모</b>' + esc(q.tip) + '</div>';

    // 자원
    var target = {};
    q.goals.forEach(function (g) { if (g.r) target[g.r] = g.n; });
    h += '<div class="res' + foc('res') + '">';
    ST.RES_ORDER.forEach(function (r) {
      var t = target[r], met = t && s.res[r] >= t;
      h += '<div><span class="lb">' + ST.RES[r].name + '</span><span class="vl">' + img(ST.RES[r].icon) +
        '<span class="' + (met ? 'met' : '') + '">' + s.res[r] + '</span>' + (t ? '<small>/ ' + t + ST.RES[r].unit + '</small>' : '') + '</span></div>';
    });
    h += '</div>';

    // 의뢰 조건
    h += '<div class="gl' + (ts && ts.focus ? ' dimmed' : '') + '">' + goalsHtml(q, s) + '</div>';
    if (q.ruleText) h += '<div class="rule">' + esc(q.ruleText) + '</div>';

    // 땅
    h += '<div class="bwrap"><div class="board' + foc('board') + '" style="background-image:url(' + ST.ground(q.ground, q.id.charCodeAt(1)) + ')">';
    for (var i = 0; i < 25; i++) {
      var c = s.board[i], cls = 'cell', inner = '';
      if (c && c.k === 't') inner = img(terrainSprite(c.t, i), q.ground, 16);
      else if (c) { inner = img(c.id, q.ground, 16); if (fx && fx.cell === i) cls += ' pop'; }
      else {
        cls += ' empty';
        if (sel !== null && !done) {
          var g = ST.preview(s, sel, i);
          if (lock && (!ts.cells || ts.cells.indexOf(i) < 0)) g = null, cls += ' off';
          if (g) {
            if (lock) cls += ' pulse';
            var gt = gainText(g);
            cls += ' can';
            inner = '<span class="pv">' + (gt.length ? gt.join('<br>') : '0') + '</span>';
          } else if (!lock) cls += ' cannot';
        }
      }
      h += '<button class="' + cls + '" data-a="cell" data-i="' + i + '" aria-label="' + (Math.floor(i / 5) + 1) + '번째 줄 ' + (i % 5 + 1) + '번째 칸">' + inner + '</button>';
    }
    h += '</div></div>';

    // 손패
    var rel = '';
    s.relics.forEach(function (id) { rel += '<span class="rl" title="' + esc(ST.RELICS[id].desc) + '">' + img(ST.RELICS[id].sprite) + ST.RELICS[id].name + '</span>'; });
    if (!done) {
      h += '<div class="row between light hint"><span>' + (sel === null ? '조각을 골라 보세요' : '놓을 칸을 눌러요') + '</span>' +
        '<span class="row" style="gap:8px">' + rel + '<span>남은 짐 ' + s.bag.length + '개</span></span></div>';
      h += '<div class="hand' + (s.hand.length > 3 ? ' four' : '') + foc('hand') + '">';
      var want = lock && ts.need ? s.hand.indexOf(ts.need) : -1;
      s.hand.forEach(function (id, k) {
        var p = ST.PIECES[id];
        var off = lock && (ts.wait || id !== ts.need);
        h += '<button class="card' + (sel === k ? ' sel' : '') + (off ? ' dim' : '') + (sel === null && k === want ? ' pulse' : '') + '" data-a="card" data-k="' + k + '"' + (off ? ' disabled' : '') + '>' + img(id, null, 16) +
          '<span class="nm">' + p.name + '</span><span class="cat">' + esc(p.desc) + '</span></button>';
      });
      h += '</div>';
    } else {
      h += '<div class="panel center fin"><p>' + (stuck ? '더 놓을 칸이 없어요.' : '조각을 다 놓았어요!') + '</p>' +
        '<button class="primary wide" data-a="judge">' + (isTut() ? '튜토리얼 끝내기' : '의뢰인에게 보여 주기') + '</button></div>';
    }

    h += '<div class="row acts"><button class="small" data-a="undo"' + (hist.length ? '' : ' disabled') + '>되돌리기</button>' +
      '<button class="small" data-a="restart">다시 하기</button>' +
      (s.relics.indexOf('pencil') >= 0 && !done ? '<button class="small" data-a="redraw"' + (s.pencilUsed || !s.bag.length ? ' disabled' : '') + '>' + (s.pencilUsed ? '연필 씀' : '다시 뽑기') + '</button>' : '') +
      (!done ? '<button class="small" style="margin-left:auto" data-a="finish"' + (s.n && !lock ? '' : ' disabled') + '>여기까지 짓기</button>' : '') + '</div>';
    return h;
  }

  // ───── 날짜 규칙의 짓기 화면 ─────
  function deltaText(g) {
    var out = [];
    ST.RES_ORDER.forEach(function (r) { if (g[r]) out.push('<span class="dv">' + img(ST.RES[r].icon) + (g[r] > 0 ? '+' : '') + g[r] + '</span>'); });
    return out;
  }
  function daysTip(s) {
    if (save.stars[Q.id] || s.week > 0) return '';
    var t;
    if (s.day === 1 && sel === null) t = '이 마을에서는 하루에 조각을 하나씩 놓는단다. 손에 든 셋 중 하나를 골라 봐. 뭐 하는 조각인지 모르겠으면 꾹 눌러 봐라. 설명이 나온다.';
    else if (s.day === 1) t = '칸에 뜬 숫자가 "밤마다 얼마나 더 버는지"야. 건물은 한 번 지으면 매일 밤 일한다. 숫자 큰 칸에 놓아 봐.';
    else if (s.day === 2) t = '밤사이 건물들이 일했지? 위에 "+" 숫자가 매일 밤 들어오는 양이다. 어제 안 고른 조각은 며칠 뒤에 다시 돌아온다.';
    else if (s.day === 3) t = '닷새째가 장날이야. 밀순이가 빵을 가져간다. 빵이 모자라면 곡식 2개나 금화 3개가 빵 1개로 쳐진다.';
    else return '';
    return noteMemo('', t);
  }
  // 카드 겉면의 한 줄 요약: 조건(작은 글) + 아이콘과 숫자
  function tagHtml(id) {
    var t = ST.PIECES[id].tag;
    if (!t) return '';
    return '<span class="tag2">' + (t.when ? '<small>' + esc(t.when) + '</small>' : '') +
      '<b>' + (t.res ? img(ST.RES[t.res].icon) + t.n : esc(t.text)) + '</b></span>';
  }
  // 꾹 눌렀을 때 뜨는 자세한 설명
  function detailHtml(id) {
    var p = ST.PIECES[id];
    return '<div class="sheet" data-a="detailclose"><div class="sheet-in"><div class="row" style="gap:12px;align-items:flex-start">' +
      '<span class="portrait">' + img(id, null, 16) + '</span><div><h2>' + p.name + ' <small class="muted">' + p.cat + '</small></h2>' + (Q && Q.work ? wtag(id) : tagHtml(id)) + '</div></div>' +
      '<p class="full">' + esc(Q && Q.work && p.work ? p.work.desc : (Q && Q.days ? p.daily : p.desc)) + '</p>' +
      '<div class="memo" style="margin:0"><b>할머니의 메모</b>' + esc(p.memo) + '</div>' +
      '<button class="primary wide" data-a="detailclose">닫기</button></div></div>';
  }
  function vDays() {
    var q = Q, s = G, D = ST.days, h = '', i;
    if (s.phase === 'over') {
      return '<div class="panel center"><p>' + (s.won ? '마지막 장날까지 넘겼어요!' : '장날에 빵이 ' + s.market.short + '개 모자랐어요.') + '</p>' +
        '<button class="primary wide" data-a="judge">' + esc(q.who) + '에게 가기</button></div>';
    }
    var wk = s.week, dw = (s.day - 1) % s.perWeek, need = s.quota[Math.min(wk, s.quota.length - 1)];

    if (s.phase === 'event') {
      var e = ST.EVENTS[s.event];
      h += '<div class="light center lead">' + (wk + 1) + '주차 · ' + (dw + 1) + '일째 아침</div>';
      h += '<div class="panel scene ev"><div class="tag">무슨 일이 생겼다</div><div class="art">' +
        e.art.map(function (a) { return e.piece ? img(a, 'day', 16, 'scnp') : img(a, null, null, 'scn'); }).join('') + '</div>' +
        '<h2>' + esc(e.title) + '</h2><p>' + esc(e.text) + '</p></div>';
      e.choices.forEach(function (ch, n) {
        h += '<button class="choice" data-a="evchoose" data-i="' + n + '"' + (D.canChoose(s, ch) ? '' : ' disabled') + '><b>' + esc(ch.label) + '</b><span>' + esc(ch.note || '') + '</span></button>';
      });
      return h;
    }
    if (s.phase === 'market') {
      var m = s.market;
      h += '<div class="banner"><div class="light sm">' + (m.week + 1) + '번째 장날</div><h1 class="light">장날이다!</h1></div>';
      h += '<div class="talk"><div class="who">' + portrait(q) + '<span>' + esc(q.who) + '</span></div><div class="bubbles"><p class="bubble">빵 ' + m.need + '개, 잘 받아 가요!</p></div></div>';
      h += '<div class="panel mk-pay"><h2>이렇게 냈어요</h2><div class="payrow">' +
        (m.pay.bread ? '<span>' + img('i_bread') + '빵 ' + m.pay.bread + '개</span>' : '') +
        (m.pay.grain ? '<span>' + img('i_grain') + '곡식 ' + m.pay.grain + '개 <small>→ 빵 ' + (m.pay.grain / D.GRAIN_PER_BREAD) + '개</small></span>' : '') +
        (m.pay.gold ? '<span>' + img('i_gold') + '금화 ' + m.pay.gold + '개 <small>→ 빵 ' + (m.pay.gold / D.GOLD_PER_BREAD) + '개</small></span>' : '') + '</div>' +
        '<p class="muted">다음 장날에는 빵 ' + s.quota[wk] + '개가 필요해요.</p></div>';
      h += '<button class="primary wide" data-a="tomarket" style="margin-top:auto">할머니가 보낸 조각 보기</button>';
      return h;
    }
    if (s.phase === 'reward') {
      h += '<div class="light center lead">장날 선물: 조각 하나를 덱에 넣어요</div>';
      h += '<div class="panel giftbox"><div class="gb-top"><p>이번 의뢰 동안 쓸 수 있어요. 꾹 누르면 설명이 나와요.</p></div><div class="gifts">';
      s.offer.forEach(function (id, n) {
        var p = ST.PIECES[id];
        h += '<button class="gift pick" data-a="rwtake" data-i="' + n + '" data-hold="' + id + '"><span class="kind">조각</span><span class="pic">' + img(id, null, 16) + '</span><span class="nm">' + p.name + '</span>' + tagHtml(id) + '</button>';
      });
      h += '</div></div>';
      var canRe = s.rerolls < D.REROLL_MAX && s.res.gold >= D.REROLL_COST;
      h += '<div class="row" style="margin-top:auto"><button data-a="rwtake" data-i="-1">안 받기</button>' +
        '<button style="flex:1" data-a="rwreroll"' + (canRe ? '' : ' disabled') + '>다시 뽑기 · 금화 ' + D.REROLL_COST + '개 <small>(' + (D.REROLL_MAX - s.rerolls) + '번 남음, 가진 금화 ' + s.res.gold + ')</small></button></div>';
      return h;
    }

    // 평소: 하루에 하나 놓기
    var P = D.produce(s), worth = D.worth(s.res), left = D.daysLeft(s);
    h += '<div class="row between"><div class="light bt">' + esc(q.who) + ' · ' + (wk + 1) + '주차</div>' +
      '<span class="row" style="gap:6px"><button class="small" data-a="dkopen">덱 ' + s.deck.length + ' · 버림 ' + s.discard.length + '</button><button class="small" data-a="quit">그만두기</button></span></div>';
    h += daysTip(s);
    h += '<div class="daybar">';
    for (i = 0; i < s.perWeek; i++) {
      h += '<span class="dp' + (i < dw ? ' past' : (i === dw ? ' now' : '')) + (i === s.perWeek - 1 ? ' mkt' : '') + '">' + (i === s.perWeek - 1 ? '장날' : (i + 1) + '일') + '</span>';
    }
    h += '</div>';
    var pct = Math.min(100, Math.round(worth / need * 100));
    h += '<div class="quota"><div class="qtxt"><span>장날에 낼 빵 <b>' + need + '개</b></span><span class="' + (worth >= need ? 'ok' : '') + '">지금 ' + worth + '개어치 · 밤 ' + left + '번 남음</span></div>' +
      '<div class="qbar"><i style="width:' + pct + '%"></i></div></div>';
    var inc = { grain: P.grain, bread: P.bread, gold: P.gold, people: 0 };
    var have = { grain: s.res.grain, bread: s.res.bread, gold: s.res.gold, people: P.people };
    h += '<div class="res">';
    ST.RES_ORDER.forEach(function (r) {
      h += '<div><span class="lb">' + ST.RES[r].name + '</span><span class="vl">' + img(ST.RES[r].icon) + '<span>' + have[r] + '</span>' +
        (inc[r] ? '<small class="inc">+' + inc[r] + '</small>' : '') + '</span></div>';
    });
    h += '</div>';

    if (V.deck) {
      var cnt = function (arr) {
        var c = {};
        arr.forEach(function (id) { c[id] = (c[id] || 0) + 1; });
        return ST.PIECE_ORDER.filter(function (id) { return c[id]; }).map(function (id) {
          return '<span class="dk">' + img(id, null, 16) + ST.PIECES[id].name + ' ' + c[id] + '</span>';
        }).join('') || '<span class="muted">없음</span>';
      };
      h += '<div class="panel dkpanel"><div class="row between"><h2>내 조각</h2><button class="small" data-a="dkopen">닫기</button></div>' +
        '<p class="muted">곧 나올 조각 (덱)</p><div class="dkrow">' + cnt(s.deck) + '</div>' +
        '<p class="muted">쓴 조각 (버림 더미). 덱이 비면 섞여서 다시 나와요.</p><div class="dkrow">' + cnt(s.discard) + '</div></div>';
    }

    h += '<div class="bwrap"><div class="board" style="background-image:url(' + ST.ground(q.ground, q.id.charCodeAt(1)) + ')">';
    for (i = 0; i < 25; i++) {
      var c = s.board[i], cls = 'cell', inner = '';
      if (c && c.k === 't') inner = img(terrainSprite(c.t, i), q.ground, 16);
      else {
        if (c) { inner = img(c.id, q.ground, 16); if (fx && fx.cell === i) cls += ' pop'; }
        else cls += ' empty';
        if (sel !== null) {
          var pv = D.preview(s, sel, i);
          if (pv) {
            var dt = deltaText(pv);
            cls += (c ? ' swap' : ' can') + (pv.rate > 0 ? ' good' : (pv.rate < 0 ? ' bad' : ''));
            inner += '<span class="pv">' + (dt.length ? dt.join('') : (c ? '바꾸기' : '')) + '</span>';
          } else cls += ' cannot';
        }
      }
      h += '<button class="' + cls + '" data-a="dcell" data-i="' + i + '" aria-label="' + (Math.floor(i / 5) + 1) + '번째 줄 ' + (i % 5 + 1) + '번째 칸">' + inner + '</button>';
    }
    h += '</div></div>';

    h += '<div class="row between light hint"><span>' + (sel === null ? '조각을 하나 골라요 · 꾹 누르면 설명' : '놓을 칸을 눌러요. 숫자는 밤마다 더 버는 양') + '</span><span>' + (dw + 1) + '일째</span></div>';
    h += '<div class="hand' + (s.hand.length > 3 ? ' four' : '') + '">';
    s.hand.forEach(function (id, n) {
      var p = ST.PIECES[id];
      h += '<button class="card' + (sel === n ? ' sel' : '') + '" data-a="card" data-k="' + n + '" data-hold="' + id + '">' + img(id, null, 16) + '<span class="nm">' + p.name + '</span>' + tagHtml(id) + '</button>';
    });
    h += '</div>';
    h += '<div class="row acts"><button class="small" data-a="restart">처음부터</button>' +
      '<span class="light" style="font-size:11px;flex:1;text-align:center">곡식 2개 = 빵 1개 · 금화 3개 = 빵 1개</span>' +
      '<button class="small" data-a="drest">오늘은 쉬기</button></div>';
    return h;
  }

  // ───── 일꾼 규칙의 짓기 화면 ─────
  var WHO = { hero: 'hero', donkey: 'donkey', res: 'i_people', guest: 'i_people' };
  function knownPages() { return save.pages || (save.pages = []); }
  function todoOf(q, id) {
    for (var k = 0; k < q.work.todo.length; k++) if (q.work.todo[k].id === id) return q.work.todo[k];
    return null;
  }
  // 방금 한 일에서 새로 채운 노트 쪽과 끝낸 할 일을 화면에 띄울 준비를 한다
  function absorb() {
    var s = G, kp = knownPages();
    s.news.forEach(function (id) {
      if (kp.indexOf(id) >= 0) return;
      kp.push(id); persist();
      V.pop = (V.pop || []).concat([id]);
    });
    if (s.todoNew.length) {
      var t = todoOf(Q, s.todoNew[s.todoNew.length - 1]);
      V.msg = '해냈다! ' + t.text + ' · 금화 ' + t.gold + '개 받음'; V.good = true;
    }
  }
  // 이미 아는 조합이 그 칸에서 생기면 그 이름을 돌려준다
  function comboAt(id, cell) {
    var kp = knownPages(), out = null;
    ST.PAGE_ORDER.forEach(function (pid) {
      var p = ST.PAGES[pid];
      if (kp.indexOf(pid) < 0) return;
      if ((p.a === id && ST.work.adj(G, cell, p.b)) || (p.b === id && ST.work.adj(G, cell, p.a))) out = p.name;
    });
    return out;
  }
  // 조각을 들었을 때 그 칸이 좋은 자리인지: 밭과 빵집은 서로 붙어야 하고, 우물은 밭 옆, 방앗간은 빵집 옆이다
  function spotAt(id, cell) {
    var W = ST.work, n;
    if (id === 'field') return G.rule === 'winter' ? (W.adj(G, cell, 'well') ? '우물 옆' : null) : (W.adj(G, cell, 'bakery') ? '빵집 옆' : null);
    if (id === 'bakery') { n = W.adj(G, cell, 'field'); return n ? '밭 ' + n + '곳' : null; }
    if (id === 'well') return W.adj(G, cell, 'field') ? '밭 옆' : null;
    if (id === 'brewery') return W.adj(G, cell, 'orchard') && W.dwellAdj(G, cell) ? '과수원 ' + W.adj(G, cell, 'orchard') + '곳' : null;
    if (id === 'orchard') return W.adj(G, cell, 'brewery') ? '양조장 옆' : null;
    if (id === 'house') return W.adj(G, cell, 'brewery') ? '양조장 옆' : null;
    if (id === 'mill') return W.adj(G, cell, 'bakery') ? '빵집 옆' : null;
    if (id === 'fishing') return W.water(G, cell) ? '물가 옆' : null;
    if (id === 'inn') return W.adj(G, cell, 'fishing') ? '낚시터 옆' : null;
    return null;
  }
  // 튜토리얼 단계(일꾼 규칙). 지금 판의 상태를 보고 다음에 할 일을 정한다.
  // piece+cells 그 조각을 그 칸에 놓기, work 그 칸에 일꾼 보내기, end 하루 마치기, wait "다음"을 눌러야 넘어감, free 마음대로
  function wtStep() {
    if (!tut || !isTut() || !Q.work || G.phase !== 'play') return null;
    var T = ST.TUTOR, C = T.cells, s = G, W = ST.work;
    function at(c, id) { return s.board[c] && s.board[c].k === 'b' && s.board[c].id === id; }
    if (tut.pre < T.pre.length) return { wait: true, text: T.pre[tut.pre] };
    if (s.day === 1) {
      if (!at(C.field1, 'field')) return { piece: 'field', cells: [C.field1], text: T.field1 };
      if (!at(C.bakery, 'bakery')) return { piece: 'bakery', cells: [C.bakery], text: T.bakery };
      if (!s.stat.grain) return { work: [C.field1], text: T.work1 };
      if (!s.stat.baked) return { work: [C.bakery], text: T.bake1 };
      if (!tut.ack) return { wait: true, text: T.why };
      // 금화 쓰는 법: 용돈을 알려 주고, 상인에게서 밭 꾸러미를 사게 한다
      if (!tut.gack) return { wait: true, gold: true, text: T.gold };
      if (!s.stat.bought) return V.shop ? { buy: true, text: T.buy } : { shop: true, text: T.shop };
      if (V.shop) return { sheet: true, text: T.bought };
      return { end: true, text: T.end1 };
    }
    if (s.day === 2) {
      if (!at(C.field2, 'field')) return { piece: 'field', cells: [C.field2], text: T.field2 };
      if (!at(C.well, 'well')) return { piece: 'well', cells: [C.well], text: T.well };
      if (s.found.indexOf('wet') < 0) return { work: [C.field1], text: T.work2 };
      if (W.idle(s)) return { work: [C.field2], text: T.work3 };
      return { end: true, text: T.end2 };
    }
    if (!s.stat.dayBread && W.idle(s) && W.bakeOut(s, C.bakery)) return { work: [C.bakery], text: T.bake2 };
    // 금화 버는 법: 남은 일꾼을 상인 심부름에 보내 본다(일꾼이 남아 있을 때만)
    if (!s.stat.errand && W.idle(s)) return V.shop ? { errand: true, text: T.errand2 } : { shop: true, text: T.errand };
    if (V.shop && s.stat.errand && !tut.errClosed) return { sheet: true, text: T.errandDone };
    return { free: true, end: true, text: T.free };
  }
  function wtag(id) {
    var t = ST.PIECES[id].work;
    if (!t) return '';
    // 노트에서 이미 찾은 조합이면 정확한 효과를 보여 준다
    if (t.page && t.known && knownPages().indexOf(t.page) >= 0) t = t.known;
    return '<span class="tag2">' + (t.when ? '<small>' + esc(t.when) + '</small>' : '') +
      '<b>' + (t.res ? img(ST.RES[t.res].icon) + t.n : esc(t.text)) + '</b></span>';
  }
  function pageHtml(pid, known) {
    var p = ST.PAGES[pid];
    if (!known) return '<div class="pg lock"><div class="pg-h"><span class="q">?</span><b>아직 안 채운 쪽</b></div><p>' + esc(p.hint) + '</p></div>';
    return '<div class="pg"><div class="pg-h">' + img(p.a, null, 16) + '<i>+</i>' + img(p.b, null, 16) + '<b>' + esc(p.name) + '</b></div>' +
      '<p>' + esc(p.text) + '</p><p class="gm">' + esc(p.memo) + '</p></div>';
  }
  function packHtml(p) {
    var h = '<span class="pk-in">';
    p.sure.forEach(function (id) { h += img(id, null, 16); });
    h += '<i>+</i><span class="or">' + p.or.map(function (id) { return img(id, null, 16); }).join('<em>나</em>') + '</span></span>';
    return h;
  }
  // 일꾼 규칙에서 장날에 실패한 까닭
  function failText(m) {
    if (m.uneven) return '담 양쪽 주민이 왼쪽 ' + m.L + '명, 오른쪽 ' + m.R + '명이라 차이가 1명을 넘었어요.';
    if (m.grain) return '밭에 쌓인 곡식이 ' + m.stock + '개뿐이에요. 마지막 장날에는 ' + Q.work.needGrain + '개가 남아 있어야 해요.';
    if (m.poor) return '금화가 ' + m.gold + '개뿐이에요. 마지막 장날에는 ' + Q.work.needGold + '개가 있어야 해요.';
    if (m.few) return '주민이 ' + m.people + '명뿐이에요. 마지막 장날에는 ' + Q.work.people + '명이 있어야 해요.';
    return '장날에 빵이 ' + m.short + '개 모자랐어요.';
  }
  function vWork() {
    var q = Q, s = G, W = ST.work, h = '', i;
    if (s.phase === 'over') {
      return '<div class="panel center"><p>' + (s.won ? (isTut() ? '장날에 빵 ' + s.market.need + '개를 냈어요! 금화 ' + s.market.pay + '개도 받았어요.' : '마지막 장날까지 넘겼어요!') : failText(s.market)) + '</p>' +
        '<button class="primary wide" data-a="judge">' + (isTut() ? '할머니에게 보여 주기' : esc(q.who) + '에게 가기') + '</button></div>';
    }
    var wk = s.week, dw = (s.day - 1) % s.perWeek, need = s.quota[wk];
    if (s.phase === 'event') {
      var e = ST.WEVENTS[s.event];
      h += '<div class="light center lead">' + (wk + 1) + '주차 · ' + (dw + 1) + '일째 아침</div>';
      h += '<div class="panel scene ev"><div class="tag">무슨 일이 생겼다</div><div class="art">' +
        e.art.map(function (a) { return e.piece ? img(a, 'day', 16, 'scnp') : img(a, null, null, 'scn'); }).join('') + '</div>' +
        '<h2>' + esc(e.title) + '</h2><p>' + esc(e.text) + '</p></div>';
      h += '<div class="payrow" style="justify-content:center"><span>' + img('i_bread') + '빵 ' + s.bread + '개</span><span>' + img('i_gold') + '금화 ' + s.gold + '개</span></div>';
      e.choices.forEach(function (ch, n) {
        h += '<button class="choice" data-a="wchoose" data-i="' + n + '"' + (W.canChoose(s, ch) ? '' : ' disabled') + '><b>' + esc(ch.label) + '</b><span>' + esc(ch.note || '') + '</span></button>';
      });
      return h;
    }
    if (s.phase === 'market') {
      var m = s.market;
      h += '<div class="banner"><div class="light sm">' + (m.week + 1) + '번째 장날</div><h1 class="light">장날이다!</h1></div>';
      h += '<div class="talk"><div class="who">' + portrait(q) + '<span>' + esc(q.who) + '</span></div><div class="bubbles"><p class="bubble">빵 ' + m.need + '개, 잘 받아 가요!</p></div></div>';
      h += '<div class="panel mk-pay"><h2>빵 ' + m.need + '개를 냈어요</h2><p style="margin:2px 0 6px">' + esc(q.who.split(' ').pop()) + '이 빵 값으로 금화 ' + m.pay + '개를 줬어요.</p><div class="payrow"><span>' + img('i_bread') + '남은 빵 ' + s.bread + '개</span><span>' + img('i_gold') + '금화 ' + s.gold + '개</span></div>' +
        '<p class="muted">다음 장날에는 빵 ' + need + '개가 필요해요.</p></div>';
      h += '<button class="primary wide" data-a="wnext" style="margin-top:auto">다음 주로</button>';
      return h;
    }

    var kp = knownPages(), idle = W.idle(s), left = W.daysLeft(s);
    var rel = '';
    s.relics.forEach(function (id) { rel += '<span class="rl" title="' + esc(ST.RELICS[id].desc) + '">' + img(ST.RELICS[id].sprite) + ST.RELICS[id].name + '</span>'; });
    h += '<div class="row between"><div class="light bt">' + (isTut() ? esc(q.title) : esc(q.who) + ' · ' + (wk + 1) + '주차') + '</div>' +
      '<span class="row" style="gap:6px"><button class="small" data-a="wnote">노트 ' + kp.length + '/' + ST.PAGE_ORDER.length + '</button>' +
      (isTut() && !save.tut ? '<button class="small" data-a="tutskip">건너뛰기</button>' : '<button class="small" data-a="quit">그만두기</button>') + '</span></div>';
    var ts = wtStep();
    h += '<div class="daybar">';
    for (i = 0; i < s.perWeek; i++) {
      h += '<span class="dp' + (i < dw ? ' past' : (i === dw ? ' now' : '')) + (i === s.perWeek - 1 ? ' mkt' : '') + '">' + (i === s.perWeek - 1 ? '장날' : (i + 1) + '일') + '</span>';
    }
    h += '</div>';
    var pct = Math.min(100, Math.round(s.bread / need * 100));
    h += '<div class="quota"><div class="qtxt"><span>장날에 낼 빵 <b>' + need + '개</b></span><span class="' + (s.bread >= need ? 'ok' : '') + '">지금 ' + s.bread + '개 · ' + (left === 1 ? '오늘이 장날' : '장날까지 ' + left + '일') + '</span></div>' +
      '<div class="qbar"><i style="width:' + pct + '%"></i></div></div>';

    h += '<div class="wstat"><span class="wchip">' + img('i_bread') + s.bread + '</span><span class="wchip' + (ts && ts.gold ? ' pulse' : '') + '">' + img('i_gold') + s.gold + '</span><span class="crew"><span class="lb">일꾼</span>';
    s.workers.forEach(function (w) {
      h += '<span class="wm' + (w.used ? ' used' : '') + (w.hungry ? ' hungry' : '') + (w.fresh ? ' fresh' : '') + '">' + img(WHO[w.t]) + '</span>';
    });
    h += '<span class="cnt">' + idle + '명 남음</span></span></div>';

    if (s.limit) {
      h += '<div class="wtodo"><span><b>지은 조각</b> ' + s.placed + ' / ' + s.limit + '개</span><span class="rw">' + (s.placed >= s.limit ? '더는 못 지어요' : '조각 ' + (s.limit - s.placed) + '개 남음') + '</span></div>';
    }
    if (s.rule === 'wall') {
      var sd = W.sides(s), bad = W.uneven(s);
      h += '<div class="wtodo"><span><b>담 양쪽 주민</b> 왼쪽 ' + sd.L + ' : 오른쪽 ' + sd.R + '</span><span class="rw">' + (bad ? '차이가 커요' : '좋아요') + '</span></div>';
    }
    if (rel) h += '<div class="relrow">' + rel + '</div>';
    var cur = null, doneN = 0;
    q.work.todo.forEach(function (t) { if (s.todo[t.id]) doneN++; else if (!cur) cur = t; });
    if (q.work.todo.length) h += '<div class="wtodo"><span><b>해 볼 일</b> ' + (cur ? esc(cur.text) : '다 해 봤어요. 이제 마음대로 지어요.') + '</span>' +
      (cur ? '<span class="rw">' + img('i_gold') + '+' + cur.gold + '</span>' : '') + '</div>';

    var msg = V.msg, good = V.good;
    if (!msg && V.erase) msg = '지울 건물을 눌러요. 그 조각은 돌려받고, 밭에 쌓인 곡식은 사라지고, 집이면 주민도 떠나요. 판마다 한 번만 쓸 수 있어요.';
    if (!msg && s.day === 1 && !s.stat.grain && !(save.stars[q.id] > 0)) msg = sel === null && !s.board.some(function (x) { return x && x.k === 'b'; })
      ? '아래에서 조각을 고르고, 땅의 빈칸을 눌러 지어요.' : '';
    if (!msg && !s.stat.baked && s.stat.grain && idle && !(save.stars[q.id] > 0)) {
      msg = s.board.some(function (x, n) { return x && x.k === 'b' && x.id === 'bakery' && W.bakeOut(s, n); })
        ? '밭에 곡식이 쌓였어요. 지금 바로 빵집을 눌러 구울 수 있어요.' : '';
    }
    if (!msg && s.night && dw > 0 && idle === s.workers.length - s.workers.filter(function (w) { return w.used; }).length && !Object.keys(s.at).length) {
      var nt = [];
      if (s.night.ate) nt.push('주민이 빵 ' + s.night.ate + '개를 먹었어요');
      if (s.night.snack) nt.push('주민 ' + s.night.snack + '명은 과일로 때웠어요');
      if (s.night.hungry) nt.push('빵이 없어서 ' + s.night.hungry + '명이 오늘 쉬어요');
      if (nt.length) msg = '어제 저녁: ' + nt.join(', ') + '.';
    }
    if (ts) h += coach(ts);
    else h += '<div class="wmsg' + (good ? ' good' : '') + '">' + esc(msg || (sel !== null ? (sel === 'field' && !s.board.some(function (x) { return x && x.k === 'b' && x.id === 'bakery'; }) ? '지을 빈칸을 눌러요. 밭은 빵집과 붙어 있어야 쓸모가 있어요.' : '지을 빈칸을 눌러요. 밝은 칸이 좋은 자리예요.') : (idle ? '건물을 눌러 일꾼을 보내요. 꾹 누르면 설명이 나와요.' : '일꾼이 다 일했어요. 하루를 마쳐요.'))) + '</div>';

    h += '<div class="bwrap"><div class="board" style="background-image:url(' + ST.ground(q.ground, q.id.charCodeAt(1)) + ')">';
    for (i = 0; i < 25; i++) {
      var c = s.board[i], cls = 'cell', inner = '', hold = '';
      if (c && c.k === 't') inner = img(terrainSprite(c.t, i), q.ground, 16);
      else if (c) {
        inner = img(c.id, q.ground, 16);
        hold = ' data-hold="' + c.id + '"';
        if (fx && fx.cell === i) cls += ' pop';
        if (c.id === 'field') {
          // 밭에 쌓인 곡식: 네 칸짜리 자루 줄. 찬 만큼 곡식 그림이 들어온다
          inner += '<span class="wst' + (c.w >= W.CAP ? ' full' : '') + (c.w ? '' : ' none') + '">';
          for (var k = 0; k < W.CAP; k++) inner += '<i' + (k < c.w ? ' class="on"' : '') + '>' + (k < c.w ? img('i_grain') : '') + '</i>';
          inner += '</span>';
          if (W.frozen(s, i)) inner += '<span class="nst">우물 없음</span>';
          else if (!W.adj(s, i, 'bakery')) inner += '<span class="nst">빵집 없음</span>';
        } else if (c.id === 'bakery') {
          // 지금 일꾼을 보내면 나오는 빵
          var bo = W.bakeOut(s, i);
          inner += '<span class="bst' + (bo ? ' on' : '') + '">' + img('i_bread') + (bo ? '+' + bo : '0') + '</span>';
        } else if (c.id === 'brewery') {
          var bon = W.adj(s, i, 'orchard'), bok = bon && W.dwellAdj(s, i);
          inner += '<span class="hst' + (bok ? ' on' : '') + '">' + (!bon ? '과수원 없음' : (!bok ? '사람 없음' : img('i_gold') + '+' + W.brewOut(s, i))) + '</span>';
        } else if (c.id === 'fishing' && !W.water(s, i)) {
          inner += '<span class="nst">물가 없음</span>';
        } else if (c.id === 'well' || c.id === 'mill') {
          inner += '<span class="hst' + (W.helping(s, i) ? ' on' : '') + '">' + (W.helping(s, i) ? '돕는 중' : '쉬는 중') + '</span>';
        }
        if (s.at[i]) inner += '<span class="wk">' + img(WHO[s.at[i]]) + '</span>';
        else if (ts && ts.work) { if (ts.work.indexOf(i) >= 0) cls += ' canwork pulse'; }
        else if (sel === null && idle && W.WORKABLE[c.id] && !W.canWork(s, i) && !(ts && !ts.free)) cls += ' canwork';
      } else {
        cls += ' empty';
        if (ts && ts.piece) { if (sel === ts.piece && ts.cells.indexOf(i) >= 0) cls += ' can pulse'; }
        else if (sel !== null) {
          var cb = comboAt(sel, i), sp = spotAt(sel, i);
          cls += ' can' + (cb || sp ? ' good' : '');
          if (cb) inner += '<span class="pv">' + img('star') + esc(cb) + '</span>';
          else if (sp) inner += '<span class="pv">' + esc(sp) + '</span>';
        }
      }
      h += '<button class="' + cls + '" data-a="wcell" data-i="' + i + '"' + hold + ' aria-label="' + (Math.floor(i / 5) + 1) + '번째 줄 ' + (i % 5 + 1) + '번째 칸">' + inner + '</button>';
    }
    h += '</div></div>';

    var have = ST.PIECE_ORDER.filter(function (id) { return s.inv[id] > 0; });
    h += '<div class="winv">';
    if (!have.length) h += '<span class="none">놓을 조각이 없어요. 상인에게서 꾸러미를 사요.</span>';
    have.forEach(function (id) {
      h += '<button class="card' + (sel === id ? ' sel' : '') + (ts && ts.piece === id && sel !== id ? ' pulse' : '') + (ts && !ts.free && ts.piece !== id ? ' dim' : '') + '" data-a="wpiece" data-id="' + id + '" data-hold="' + id + '">' + img(id, null, 16) +
        '<span class="nm">' + ST.PIECES[id].name + (s.inv[id] > 1 ? ' ×' + s.inv[id] : '') + '</span>' + wtag(id) + '</button>';
    });
    h += '</div>';
    h += '<div class="row acts">' + (isTut() ? '<button class="small' + (ts && ts.shop ? ' pulse' : '') + '" data-a="wshop"' + (ts && (ts.shop || ts.free) ? '' : ' disabled') + '>상인</button>' : '<button class="small" data-a="wshop">상인</button>') + (W.has(s, 'pencil') ? '<button class="small' + (V.erase ? ' on' : '') + '" data-a="werase"' + (W.canErase(s) ? '' : ' disabled') + '>' + (s.erased ? '지우개 씀' : (V.erase ? '지우개 취소' : '지우개')) + '</button>' : '') +
      '<button class="small" data-a="wundo"' + (hist.length && (!ts || ts.free) ? '' : ' disabled') + '>되돌리기</button>' +
      '<button class="primary' + ((ts ? ts.end && !ts.free : !idle) ? ' pulse' : '') + '" style="flex:1" data-a="wend"' + (ts && !ts.end ? ' disabled' : '') + '>' + (left === 1 ? '하루 마치고 장날 가기' : '하루 마치기') + '</button></div>';

    if (V.shop) {
      h += '<div class="sheet" data-a="wshop"><div class="sheet-in" data-a="noop"><div class="row between"><h2>떠돌이 상인</h2><span class="wchip">' + img('i_gold') + s.gold + '</span></div>';
      // 튜토리얼에서는 단계가 정해 준 것만 누를 수 있다
      var tb = !isTut() || (ts && (ts.buy || ts.free)), te = !isTut() || (ts && (ts.errand || ts.free)), tsell = !isTut() || (ts && ts.free);
      if (isTut() && ts) h += coach(ts);
      if (V.got) h += '<div class="got"><span>나왔다!</span>' + V.got.map(function (id) { return '<span class="g1">' + img(id, null, 16) + ST.PIECES[id].name + '</span>'; }).join('') + '</div>';
      ST.packsFor(q).forEach(function (p, n) {
        h += '<button class="choice pk" data-a="wbuy" data-i="' + n + '"' + (s.gold >= W.cost(s, p) && tb ? '' : ' disabled') + '><span class="pk-l"><b>' + esc(p.name) + '</b>' + packHtml(p) + '</span><span class="pk-c">' + img('i_gold') + W.cost(s, p) + (W.cost(s, p) < p.cost ? '<small> (돋보기)</small>' : '') + '</span></button>';
      });
      h += '<p class="muted" style="margin:0">꾸러미에는 앞의 조각 하나와, 뒤의 둘 중 하나가 들어 있어요. 둘 중 하나는 번갈아 나와요.</p>';
      h += '<div class="earn"><b>금화 버는 법</b>' +
        '<button class="choice" data-a="werrand"' + (idle && te ? '' : ' disabled') + '><b>심부름 보내기</b><span>일꾼 1명 → ' + img('i_gold') + W.ERRAND + ' <small>(쉬는 일꾼 ' + idle + '명)</small></span></button>' +
        '<button class="choice" data-a="wsell"' + (s.bread && tsell ? '' : ' disabled') + '><b>빵 팔기</b><span>' + img('i_bread') + '1 → ' + img('i_gold') + W.SELL + ' <small>(가진 빵 ' + s.bread + '개)</small></span></button>' +
        '<p class="muted" style="margin:0">장날에 빵을 내면 1개마다 금화 ' + W.PAY + '개를 받아요. 과수원에 일꾼을 보내도 금화가 나와요.</p></div>';
      h += '<button class="primary' + (ts && ts.sheet ? ' pulse' : '') + ' wide" data-a="wshop">닫기</button></div></div>';
    }
    if (V.note) {
      h += '<div class="sheet" data-a="wnote"><div class="sheet-in" data-a="noop"><div class="row between"><h2>할머니의 노트</h2><span class="muted">' + kp.length + ' / ' + ST.PAGE_ORDER.length + ' 쪽</span></div>' +
        '<p class="muted" style="margin:0">조각을 서로 붙여 지으면 쪽이 채워져요. 한 번 채운 쪽은 다음 판에도 남아요.</p><div class="pgs">';
      ST.PAGE_ORDER.forEach(function (pid) { h += pageHtml(pid, kp.indexOf(pid) >= 0); });
      h += '</div><button class="primary wide" data-a="wnote">닫기</button></div></div>';
    }
    if (V.pop && V.pop.length) {
      h += '<div class="sheet" data-a="wpop"><div class="sheet-in newpg"><div class="np-h">' + img('note') + '<span>노트에 한 쪽이 채워졌다!</span></div>' +
        pageHtml(V.pop[0], true) + '<button class="primary wide" data-a="wpop">좋았어</button></div></div>';
    }
    return h;
  }

  // 보상 카드 한 장. state: pick 고를 수 있다, sel 골랐다, new 방금 받았다, had 전에 받았다, wait 별이 더 필요하다
  function rewardCard(q, i, state) {
    var rw = q.rewards[i], isP = !!rw.p, d = isP ? ST.PIECES[rw.p] : ST.RELICS[rw.r];
    var can = state === 'pick' || state === 'sel';
    var tag = { sel: '골랐어요', new: '받았어요', had: '전에 받음', wait: '별이 더 필요해요', pick: '' }[state];
    return '<' + (can ? 'button data-a="take" data-i="' + i + '" aria-pressed="' + (state === 'sel') + '"' : 'div') + ' class="gift ' + state + '">' +
      '<span class="kind">' + (isP ? '조각' : '유물') + '</span>' +
      '<span class="pic">' + (isP ? img(rw.p, null, 16) : img(d.sprite)) + '</span>' +
      '<span class="nm">' + d.name + '</span><span class="ds">' + esc(d.desc) + '</span>' +
      (tag ? '<span class="tagline">' + tag + '</span>' : '') + '</' + (can ? 'button' : 'div') + '>';
  }
  // 결과. 한 쪽에 하나씩 보여 준다: 의뢰 완료 → 온천에서 온 엽서 → 노트에 드러난 글 → 딸려 온 상자
  function vResult() {
    var q = Q, r = result, h = '', n = ST.QUESTS.indexOf(q) + 1;
    if (r.tutres) {
      // 튜토리얼을 끝낸 뒤: 별이나 엽서 없이, 할머니의 한마디와 선물만
      h += '<div class="banner"><div class="light sm">할머니 집 마당</div><h1 class="light">튜토리얼 끝</h1></div>';
      h += '<div class="panel tight">' + goalsHtml(q, G) + '</div>';
      h += noteMemo('', r.first ? ST.TUTOR.end : '몇 번을 다시 해도 괜찮아. 선물은 한 번만 준다만.');
      if (r.first) {
        h += '<div class="panel giftbox"><div class="gb-top"><p>튜토리얼을 끝내서 받았어요.</p></div><div class="gifts one">';
        q.rewards.forEach(function (_, i) { h += rewardCard(q, i, 'new'); });
        h += '</div></div>';
      }
      h += '<div class="row" style="margin-top:auto"><button data-a="restart">다시 해 보기</button>' +
        '<button class="primary" style="flex:1" data-a="tutout">' + (r.first ? '첫 의뢰로' : '마을로 돌아가기') + '</button></div>';
      return h;
    }
    if (!r.ev.base) {
      h += '<div class="panel"><div class="row" style="gap:12px">' + portrait(q) + '<div><div class="muted">' + esc(q.who) + '</div><p>' + esc(q.fail) + '</p></div></div>' +
        '<div class="gap"></div>' + goalsHtml(q, G) + '</div>';
      h += '<div class="memo"><b>할머니의 메모</b>' + esc(q.work ? q.workTip : q.tip) + '</div>';
      h += '<div class="row"><button data-a="map">지도로</button>' + (q.work ? '' : '<button data-a="pack">짐 다시 싸기</button>') + '<button class="primary" style="flex:1" data-a="restart">다시 짓기</button></div>';
      return h;
    }
    var pages = ['win'];
    if (r.first) pages.push('card', 'note');
    if (r.gift) pages.push('gift');
    var pi = Math.min(V.pg || 0, pages.length - 1), pg = pages[pi], last = pi === pages.length - 1;
    var dots = '<div class="dots">' + pages.map(function (_, k) { return '<i' + (k === pi ? ' class="on"' : '') + '></i>'; }).join('') + '</div>';

    if (pg === 'win') {
      h += '<div class="banner"><div class="light sm">' + n + '번째 의뢰 · ' + esc(q.title) + '</div><h1 class="light">의뢰 완료</h1>' +
        '<div class="bigstars">' + [0, 1, 2].map(function (k) { return '<span style="animation-delay:' + (0.15 + k * 0.25) + 's">' + img(k < r.ev.stars ? 'star' : 'star_off') + '</span>'; }).join('') + '</div></div>';
      h += '<div class="talk"><div class="who">' + portrait(q) + '<span>' + esc(q.who) + '</span></div><div class="bubbles">';
      q.win.forEach(function (l) { h += '<p class="bubble">' + esc(l) + '</p>'; });
      h += '</div></div>';
      h += '<div class="panel tight">' + goalsHtml(q, G) + '</div>';
    } else if (pg === 'card') {
      h += '<div class="light center lead">온천에서 엽서가 왔어요</div>';
      h += '<div class="pcard"><div class="pc-pic">' + img('steam', null, null, 'st') + '<span class="tub">' + img('grandma') + '</span></div>' +
        '<div class="pc-body"><div class="pc-text"><p>' + esc(q.card) + '</p><div class="from">온천에서, 할머니가</div></div>' +
        '<div class="pc-side"><span class="stamp">' + img('donkey') + '</span><span class="mark">온천<br>우체국</span><span class="to">' + esc(save.name) + '에게</span></div></div></div>';
    } else if (pg === 'note') {
      h += '<div class="light center lead">노트에 글씨가 드러났어요</div>';
      h += '<div class="notebook"><div class="nb-head"><span>할머니의 노트</span><span>' + n + ' / ' + ST.QUESTS.length + ' 장</span></div>' +
        '<div class="nb-who">' + portrait(q) + '<div><b>' + esc(q.who) + '</b><span>' + esc(q.note) + '</span></div></div>' +
        '<div class="nb-new"><em>새로 드러난 글</em><p>' + esc(q.reveal) + '</p></div></div>';
    } else {
      var had = r.before, choosing = r.toPick > 0;
      h += '<div class="light center lead">엽서에 상자가 딸려 왔어요</div>';
      h += '<div class="panel giftbox"><div class="gb-top"><span class="stars big">' + [0, 1, 2].map(function (k) { return img(k < r.ev.stars ? 'star' : 'star_off'); }).join('') + '</span>' +
        '<p>' + (choosing
          ? '별을 받은 만큼 골라 가져요. 이번에는 <b>선물 ' + r.toPick + '개</b>를 고를 수 있어요.'
          : (r.left.length ? '잘 받았어요. 별을 더 모으면 남은 것도 받을 수 있어요.' : '별 셋을 다 모아서 셋 다 받았어요!')) + '</p></div><div class="gifts">';
      q.rewards.forEach(function (_, i) {
        var state = had.indexOf(i) >= 0 ? 'had' : r.got.indexOf(i) >= 0 ? 'new' : choosing ? (r.sel.indexOf(i) >= 0 ? 'sel' : 'pick') : 'wait';
        h += rewardCard(q, i, state);
      });
      h += '</div></div>';
      if (choosing) return h + dots + '<button class="primary wide" data-a="confirm"' + (r.sel.length === r.toPick ? '' : ' disabled') + '>' +
        (r.sel.length === r.toPick ? '고른 것 받기' : '고르기 ' + r.sel.length + ' / ' + r.toPick) + '</button>';
    }
    h += dots;
    if (!last) return h + '<button class="primary wide" data-a="rnext">다음</button>';
    h += '<div class="row"><button data-a="restart">다시 짓기</button>' + (q.id === 'q5' && r.first
      ? '<button class="primary" style="flex:1" data-a="ending">노트 맨 뒷장을 편다</button>'
      : '<button class="primary" style="flex:1" data-a="mapnew">마을로 돌아가기</button>') + '</div>';
    return h;
  }

  function vDex() {
    var h = '<div class="row between"><h1 class="light">도감</h1><button class="small" data-a="map">돌아가기</button></div>';
    var d = V.sel, isP = d && !!ST.PIECES[d], o = d ? (isP ? ST.PIECES[d] : ST.RELICS[d]) : null;
    h += '<div class="panel dinfo">' + (o
      ? '<div class="row" style="gap:10px;align-items:flex-start"><span class="portrait">' + (isP ? img(d, null, 16) : img(o.sprite)) + '</span><div><h2>' + o.name +
        (isP ? ' <small class="muted">' + o.cat + ' · ' + (save.coll[d] || 0) + '개</small>' : '') + '</h2><p>' + esc(o.desc) + '</p>' +
        '<p class="muted">' + esc(isP ? o.memo : o.lore) + '</p></div></div>'
      : '<p class="muted">그림을 누르면 효과와 할머니의 메모가 보여요.</p>') + '</div>';
    h += '<div class="light dl">조각</div><div class="dex">';
    ST.PIECE_ORDER.forEach(function (id) {
      var have = save.coll[id] || 0;
      h += '<button class="it' + (have ? '' : ' no') + (d === id ? ' cur' : '') + '" ' + (have ? 'data-a="dexsel" data-id="' + id + '"' : 'disabled') + '>' + img(id, null, 16) +
        '<span class="nm">' + (have ? ST.PIECES[id].name : '?') + '</span></button>';
    });
    h += '</div><div class="light dl">유물</div><div class="dex">';
    ST.RELIC_ORDER.forEach(function (id) {
      var have = save.relics.indexOf(id) >= 0, r = ST.RELICS[id];
      h += '<button class="it' + (have ? '' : ' no') + (d === id ? ' cur' : '') + '" ' + (have ? 'data-a="dexsel" data-id="' + id + '"' : 'disabled') + '>' + img(r.sprite) +
        '<span class="nm">' + (have ? r.name : '?') + '</span></button>';
    });
    h += '</div>';
    return h;
  }

  function render() {
    var h = '';
    if (V.name === 'title') h = vTitle();
    else if (V.name === 'start') h = vStart();
    else if (V.name === 'map') h = vMap();
    else if (V.name === 'intro') h = vIntro();
    else if (V.name === 'pack') h = vPack();
    else if (V.name === 'build') h = vBuild();
    else if (V.name === 'days') h = vDays();
    else if (V.name === 'work') h = vWork();
    else if (V.name === 'result') h = vResult();
    else if (V.name === 'dex') h = vDex();
    else if (V.name === 'ending') h = vEnding();
    app.className = V.name === 'work' ? 'v-days v-work ph-' + G.phase : 'v-' + V.name + (V.name === 'days' && G ? ' ph-' + G.phase : '');
    if (V.detail) h += detailHtml(V.detail);
    if (V.logtext) h += '<div class="sheet" data-a="logclose"><div class="sheet-in" data-a="noop"><h2>플레이 기록</h2>' +
      '<p class="muted">복사가 막혀 있어요. 아래 글을 모두 선택해서 복사해 주세요.</p>' +
      '<textarea id="logbox" readonly rows="10" style="width:100%;font:12px/1.4 monospace;margin:8px 0">' + esc(V.logtext) + '</textarea>' +
      '<button class="primary wide" data-a="logclose">닫기</button></div></div>';
    app.innerHTML = h;

    // 방금 얻은 것을 칸 위에 잠깐 띄운다
    if ((V.name === 'build' || (V.name === 'days' && G.phase === 'play')) && fx) {
      var cells = app.querySelectorAll('.cell');
      fx.parts.forEach(function (p) {
        var t = gainText(p.g);
        if (!t.length || !cells[p.cell]) return;
        var el = document.createElement('span');
        el.className = 'float';
        el.textContent = t.join(' ');
        cells[p.cell].appendChild(el);
      });
      fx = null;
    }
    // 일꾼 규칙: 방금 일한 칸 위에 얻은 것을 띄운다
    if (V.name === 'work' && G && G.phase === 'play' && G.fx.length) {
      var wc = app.querySelectorAll('.cell');
      G.fx.forEach(function (p) {
        if (!wc[p.cell]) return;
        var el = document.createElement('span');
        el.className = 'float';
        el.textContent = ST.RES[p.r].name + '+' + p.n;
        wc[p.cell].appendChild(el);
      });
      G.fx = [];
    }
  }
  function go(name, extra) {
    V = { name: name };
    if (extra) for (var k in extra) V[k] = extra[k];
    render();
    window.scrollTo(0, 0);
  }

  // ───── 판 진행 ─────

  function startGame() {
    var bag = [];
    for (var id in draft.bag) for (var i = 0; i < draft.bag[id]; i++) bag.push(id);
    bag = bag.concat(Q.lend);
    save.bags = save.bags || {};
    save.bags[Q.id] = JSON.parse(JSON.stringify(draft.bag));
    save.lastBag = JSON.parse(JSON.stringify(draft.bag));
    save.eq = draft.relics.slice();
    persist();
    newBoard(bag);
  }
  // 새 판을 편다. 튜토리얼이면 손에 들어오는 순서를 정해 둔다.
  function newBoard(bag) {
    ST.log.attemptStart(Q.id, isTut(), Q.work ? 'work' : (Q.days ? 'days' : 'old'));
    if (Q.work) {
      G = ST.work.newGame(Q, (Date.now() % 100000) + 1, isTut() ? [] : eqRelics());
      tut = isTut() ? { pre: 0, ack: false, gack: false, errClosed: false } : null; hist = []; sel = null; fx = null;
      go('work');
      return;
    }
    if (Q.days) {
      G = ST.days.newGame(Q, bag, draft.relics, (Date.now() % 100000) + 1);
      tut = null; hist = []; sel = null; fx = null;
      go('days');
      return;
    }
    G = ST.newGame(Q, bag, draft.relics, (Date.now() % 100000) + 1);
    tut = null;
    if (isTut()) {
      var order = ST.TUTOR.order.slice(), rest = bag.slice(), ok = true;
      order.forEach(function (id) { var k = rest.indexOf(id); if (k < 0) ok = false; else rest.splice(k, 1); });
      if (ok && !rest.length) {
        G.hand = order.splice(0, G.handSize); G.bag = order;
        tut = { pre: 0, ack: false };
      }
    }
    hist = []; sel = null; fx = null;
    go('build');
  }

  // 튜토리얼을 끝냈다(건너뛰어도 같다). 선물은 처음 한 번만 준다
  function tutDone() {
    if (save.tut) return false;
    save.tut = true;
    ST.log.event('tut_done');
    ST.TUTOR.quest.rewards.forEach(function (rw) { if (rw.p) save.coll[rw.p] = (save.coll[rw.p] || 0) + 1; });
    persist();
    return true;
  }
  function startTut() {
    Q = ST.TUTOR.quest;
    draft = { bag: {}, relics: [] };
    newBoard([]);
  }

  function judge() {
    var ev = Q.work ? ST.work.evaluate(G, Q) : (Q.days ? ST.days.evaluate(G, Q) : ST.evaluate(G, Q));
    ST.log.attemptEnd('judged', ev);
    if (isTut()) {
      result = { tutres: true, ev: ev, first: tutDone() };
      go('result');
      return;
    }
    var r = { ev: ev, first: false, got: [], left: [], toPick: 0, sel: [], before: [], gift: false, grew: false };
    if (ev.base) {
      var prev = save.stars[Q.id] || 0;
      r.first = prev === 0;
      var newStars = Math.max(0, ev.stars - prev);
      save.stars[Q.id] = Math.max(prev, ev.stars);
      var picked = save.picks[Q.id] || (save.picks[Q.id] = []);
      r.before = picked.slice();
      r.grew = newStars > 0;
      Q.rewards.forEach(function (_, i) { if (picked.indexOf(i) < 0) r.left.push(i); });
      r.toPick = Math.min(newStars, r.left.length);
      if (r.toPick && r.toPick === r.left.length) {
        r.left.slice().forEach(function (i) { grant(i, r); });
      }
      r.gift = r.toPick > 0 || r.got.length > 0;
      if (Q.id === 'q5') save.ended = true;
      persist();
    }
    result = r;
    go('result');
  }

  function grant(i, r) {
    var rw = Q.rewards[i];
    if (rw.p) save.coll[rw.p] = (save.coll[rw.p] || 0) + 1;
    else if (save.relics.indexOf(rw.r) < 0) save.relics.push(rw.r);
    save.picks[Q.id].push(i);
    r.got.push(i);
    r.left.splice(r.left.indexOf(i), 1);
    r.toPick--;
    persist();
  }

  var ACT = {
    begin: function () {
      var v = (document.getElementById('nm').value || '').trim() || '손주';
      save = fresh(v); persist();
      ST.log.event('new_game');
      startTut();
    },
    pronext: function () { V.i = Math.min(V.i + 1, ST.TEXT.prologue.length - 1); render(); window.scrollTo(0, 0); },
    proback: function () { if (V.i === 0) go('title'); else { V.i--; render(); } },
    proskip: function () { V.i = ST.TEXT.prologue.length - 1; render(); },
    intronext: function () { V.i++; render(); window.scrollTo(0, 0); },
    introback: function () { V.i = Math.max(V.i - 1, 0); render(); },
    introskip: function () { V.i = introCuts(Q).length; render(); },
    story: function () { V.i = 0; render(); },
    newgame: function () { go('start', { i: 0 }); },
    tutorial: function () { startTut(); },
    // 일꾼 규칙
    noop: function () {},
    wstart: function () { draft = { bag: {}, relics: eqRelics() }; newBoard([]); },
    wrelic: function (d) {
      var eq = eqRelics(), k = eq.indexOf(d.id);
      if (k >= 0) eq.splice(k, 1); else if (eq.length < 2) eq.push(d.id);
      save.eq = eq; persist(); render();
    },
    werase: function () { if (G && ST.work.canErase(G)) { V.erase = !V.erase; sel = null; V.msg = null; render(); } },
    wpiece: function (d) {
      var ts = wtStep();
      if (ts && !ts.free && ts.piece !== d.id) return;
      sel = sel === d.id ? null : d.id; V.msg = null; render();
    },
    wcell: function (d) {
      if (!Q.work || G.phase !== 'play') return;
      var i = +d.i, W = ST.work, snap = JSON.stringify(G), c = G.board[i], ts = wtStep();
      if (ts && !ts.free) {
        if (ts.piece ? (sel !== ts.piece || ts.cells.indexOf(i) < 0) : !(ts.work && ts.work.indexOf(i) >= 0)) return;
      }
      V.msg = null; V.good = false;
      if (V.erase) {
        if (c && c.k === 'b') {
          if (!W.erase(G, i)) return;
          hist.push(snap); V.erase = false; sel = null;
          V.msg = '지웠어요. 그 조각이 짐으로 돌아왔어요. 다시 지어요.'; V.good = true;
          absorb(); render();
        }
        return;
      }
      if (sel !== null && !c) {
        if (!W.build(G, sel, i)) { var bw = W.buildWhy(G, sel, i); if (bw) { V.msg = bw; render(); } return; }
        hist.push(snap);
        fx = { cell: i, parts: [] };
        if (!G.inv[sel]) sel = null;
      } else if (c && c.k === 'b') {
        sel = null;
        var why = W.canWork(G, i);
        if (why) { V.msg = why; render(); return; }
        W.work(G, i);
        hist.push(snap);
      } else return;
      absorb();
      // 빵집과 떨어진 밭에 일꾼을 보냈으면 다른 안내보다 먼저 알려 준다
      if (c && c.id === 'field' && G.rule !== 'winter' && !W.adj(G, i, 'bakery')) { V.msg = '이 밭 옆에는 빵집이 없어요. 곡식이 쌓여도 구울 수가 없어요.'; V.good = false; }
      render();
    },
    wundo: function () { if (hist.length) { G = JSON.parse(hist.pop()); sel = null; fx = null; V.msg = null; render(); } },
    wend: function () {
      var W = ST.work, can = false, ts = wtStep();
      if (ts && !ts.end) return;
      for (var i = 0; i < 25; i++) if (G.board[i] && G.board[i].k === 'b' && W.WORKABLE[G.board[i].id] && !W.canWork(G, i)) can = true;
      if (can && !window.confirm('아직 일할 수 있는 일꾼이 있어요. 그래도 하루를 마칠까요?')) return;
      W.endDay(G);
      hist = []; sel = null; fx = null; V.msg = null; V.good = false;
      absorb(); render(); window.scrollTo(0, 0);
    },
    wnext: function () { ST.work.next(G); render(); window.scrollTo(0, 0); },
    wchoose: function (d) { if (ST.work.choose(G, ST.WEVENTS[G.event].choices[+d.i])) { hist = []; absorb(); render(); window.scrollTo(0, 0); } },
    wshop: function () {
      if (isTut()) {
        var ts0 = wtStep();
        if (!V.shop && !(ts0 && (ts0.shop || ts0.free))) return;   // 튜토리얼에서는 단계가 시킬 때만 연다
        if (V.shop && G.stat.errand) tut.errClosed = true;
      }
      V.shop = !V.shop; V.got = null; render();
    },
    wbuy: function (d) {
      if (isTut()) { var tb = wtStep(); if (!(tb && (tb.buy || tb.free))) return; }
      var got = ST.work.buy(G, ST.packsFor(Q)[+d.i]);
      if (!got) return;
      hist = []; V.got = got; absorb(); render();
    },
    werrand: function () { if (isTut()) { var te = wtStep(); if (!(te && (te.errand || te.free))) return; } if (ST.work.errand(G)) { hist = []; V.got = null; render(); } },
    wsell: function () { if (isTut()) { var tl = wtStep(); if (!(tl && tl.free)) return; } if (ST.work.sell(G)) { hist = []; V.got = null; render(); } },
    wnote: function () { V.note = !V.note; render(); },
    wpop: function () { V.pop.shift(); render(); },
    // 날짜 규칙
    dcell: function (d) {
      if (sel === null || !Q.days || G.phase !== 'play') return;
      var i = +d.i;
      if (!ST.days.place(G, sel, i)) return;
      var parts = [], cells = G.last ? G.last.p.cells : {};
      for (var c in cells) parts.push({ cell: +c, g: cells[c] });
      fx = { cell: i, parts: parts };
      sel = null; V.deck = false; render();
    },
    drest: function () { if (Q.days && G.phase === 'play') { ST.days.rest(G); sel = null; fx = null; render(); } },
    dkopen: function () { V.deck = !V.deck; render(); },
    detailclose: function () { V.detail = null; render(); },
    evchoose: function (d) { ST.days.choose(G, ST.EVENTS[G.event].choices[+d.i]); render(); },
    tomarket: function () { ST.days.toReward(G, Q.days.pool); render(); window.scrollTo(0, 0); },
    rwtake: function (d) { ST.days.take(G, +d.i); sel = null; fx = null; render(); window.scrollTo(0, 0); },
    rwreroll: function () { ST.days.reroll(G); render(); },
    tutskip: function () {
      if (!window.confirm('튜토리얼을 건너뛸까요? 선물(집 조각)은 그대로 받아요.')) return;
      ST.log.event('tut_skip'); ST.log.attemptEnd('tut_skip'); tutDone(); Q = ST.QUESTS[0]; go('intro', { i: 0 });
    },
    tutout: function () {
      if (result && result.first) { Q = ST.QUESTS[0]; go('intro', { i: 0 }); } else go('map');
    },
    // 플레이 기록(기기 안에만 저장). 관찰 때 지인의 기록을 받아 오는 용도다
    logcopy: function () {
      var text = ST.log.exportText();
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        if (ok) window.alert('기록을 복사했어요. 메모장이나 메시지에 붙여 넣어 주세요.');
        else { V.logtext = text; render(); var box = document.getElementById('logbox'); if (box) { box.focus(); box.select(); } }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { window.alert('기록을 복사했어요. 메모장이나 메시지에 붙여 넣어 주세요.'); }, fallback);
      } else fallback();
    },
    logclose: function () { V.logtext = null; render(); },
    logclear: function () {
      if (window.confirm('이 기기에 쌓인 플레이 기록을 지울까요? 게임 저장(조각, 별)은 그대로예요.')) { ST.log.clear(); render(); }
    },
    ending: function () { go('ending'); },
    tip: function () { V.tip = !V.tip; render(); },
    pinfo: function (d) { V.info = V.info === d.id ? null : d.id; render(); },
    rnext: function () { V.pg = (V.pg || 0) + 1; render(); window.scrollTo(0, 0); },
    tnext: function () {
      if (!tut) return;
      if (tut.pre < ST.TUTOR.pre.length) tut.pre++; else if (!tut.ack) tut.ack = true; else tut.gack = true;
      window.scrollTo(0, 0);
      render();
    },
    map: function () { go('map'); },
    dex: function () { go('dex', { sel: null }); },
    dexsel: function (d) { V.sel = d.id; render(); },
    reset: function () {
      if (window.confirm('모은 조각과 별이 전부 사라져요. 정말 처음부터 다시 할까요?')) {
        try { localStorage.removeItem(KEY); } catch (e) {}
        ST.log.event('reset');
        save = null; go('start', { i: 0 });
      }
    },
    // 이미 끝낸 의뢰는 이야기를 건너뛰고 조건부터 보여 준다
    intro: function (d) {
      Q = quest(d.q);
      go('intro', { i: (save.stars[Q.id] || 0) > 0 || d.skip ? introCuts(Q).length : 0 });
    },
    pack: function () { V = { name: 'pack' }; makeDraft(); go('pack'); },
    bag: function () { V = { name: 'pack', manage: true }; makeDraft(); go('pack', { manage: true }); },
    more: function (d) {
      V.info = d.id;
      if (draftCount() < limit() && (draft.bag[d.id] || 0) < (save.coll[d.id] || 0)) draft.bag[d.id] = (draft.bag[d.id] || 0) + 1;
      keepDraft(); render();
    },
    less: function (d) { V.info = d.id; if (draft.bag[d.id]) draft.bag[d.id]--; keepDraft(); render(); },
    relic: function (d) {
      V.info = d.id;
      var k = draft.relics.indexOf(d.id);
      if (k >= 0) draft.relics.splice(k, 1);
      else if (draft.relics.length < 2) draft.relics.push(d.id);
      // 당근 주머니를 빼서 짐이 넘치면 뒤에서부터 덜어 낸다
      var over = draftCount() - limit();
      for (var i = ST.PIECE_ORDER.length - 1; i >= 0 && over > 0; i--) {
        var id = ST.PIECE_ORDER[i];
        while (over > 0 && draft.bag[id]) { draft.bag[id]--; over--; }
      }
      keepDraft(); render();
    },
    go: function () { if (draftCount() === limit()) startGame(); },
    card: function (d) {
      var ts = tutStep();
      if (ts && !ts.free && (ts.wait || G.hand[+d.k] !== ts.need)) return;
      sel = sel === +d.k ? null : +d.k; render();
    },
    cell: function (d) {
      if (sel === null || G.over) return;
      var i = +d.i, snap = JSON.stringify(G), ts = tutStep();
      if (ts && !ts.free && (!ts.cells || ts.cells.indexOf(i) < 0)) return;
      var parts = ST.place(G, sel, i);
      if (!parts) return;
      hist.push(snap);
      fx = { cell: i, parts: parts };
      sel = null;
      render();
    },
    undo: function () {
      if (!hist.length) return;
      G = JSON.parse(hist.pop()); sel = null; fx = null; render();
    },
    restart: function () {
      var bag = [];
      for (var id in draft.bag) for (var i = 0; i < draft.bag[id]; i++) bag.push(id);
      newBoard(bag.concat(Q.lend));
    },
    redraw: function () {
      var snap = JSON.stringify(G);
      if (ST.redraw(G)) { hist.push(snap); sel = null; render(); }
    },
    finish: function () {
      if (G.hand.length && !window.confirm('아직 안 놓은 조각이 있어요. 여기서 마칠까요?')) return;
      judge();
    },
    judge: function () { judge(); },
    quit: function () {
      if (window.confirm('이 판을 그만두고 마을로 돌아갈까요?')) { ST.log.attemptEnd('quit'); go('map'); }
    },
    // 보상 고르기: 눌러서 고르고, 다시 누르면 뺀다. 하나만 고를 때는 다른 것을 누르면 바뀐다
    take: function (d) {
      var r = result, i = +d.i, k = r.sel.indexOf(i);
      if (r.toPick <= 0) return;
      if (k >= 0) r.sel.splice(k, 1);
      else { if (r.sel.length >= r.toPick) r.sel.shift(); r.sel.push(i); }
      render();
    },
    confirm: function () {
      var r = result;
      if (r.toPick <= 0 || r.sel.length !== r.toPick) return;
      r.sel.slice().forEach(function (i) { grant(i, r); });
      r.sel = [];
      render();
    },
    // 방금 별이 늘었으면 지도에서 그 구역 건물이 올라오는 모습을 보여 준다
    mapnew: function () { go('map', result && result.grew ? { fresh: Q.id } : null); }
  };

  // 꾹 누르면(0.45초) 조각 설명이 뜬다. 그때 따라오는 누르기는 무시한다
  var holdTimer = null, held = false;
  function holdCancel() { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } }
  app.addEventListener('pointerdown', function (e) {
    var t = e.target.closest('[data-hold]');
    held = false; holdCancel();
    if (!t) return;
    var id = t.dataset.hold;
    holdTimer = setTimeout(function () { holdTimer = null; held = true; V.detail = id; render(); }, 450);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { app.addEventListener(n, holdCancel, true); });
  app.addEventListener('pointermove', function (e) { if (holdTimer && (Math.abs(e.movementX) > 6 || Math.abs(e.movementY) > 6)) holdCancel(); });
  app.addEventListener('contextmenu', function (e) { if (e.target.closest('[data-hold]')) e.preventDefault(); });

  app.addEventListener('click', function (e) {
    if (held) { held = false; return; }
    var t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    var f = ACT[t.dataset.a];
    if (f) { ST.log.act(t.dataset.a); f(t.dataset); }
  });
  app.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'nm') ACT.begin();
  });

  render();
})();
