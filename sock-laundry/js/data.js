// 손님, 양말 모양, 대사, 이야기. 숫자와 글은 여기서 고친다.
// 대사 한 줄은 20자 이내로 쓴다(말풍선과 이야기 카드에 들어가는 길이. tools/test-engine.js가 점검한다).
(function (root) {
  'use strict';

  const INK = '#2A2A28';
  const COLORS = ['#F5C842', '#F29BBE', '#7CC98A', '#C9A6E8', '#EFE9D8', '#FF9A3C'];
  const GRAY = '#CFCABB';
  const GRAY_PATTERNS = ['stripe', 'dot', 'heart', 'star', 'check', 'zigzag', 'cross', 'ring', 'diamond', 'dash'];
  const MAX_LINE = 20;

  // 양말 종류 번호 하나가 색과 무늬 하나가 된다.
  function sockStyle(kind, set) {
    if (set === 'gray') return { color: GRAY, pattern: GRAY_PATTERNS[kind % GRAY_PATTERNS.length] };
    return { color: COLORS[kind % COLORS.length], pattern: kind < 6 ? 'stripe' : 'dot' };
  }

  // 첫 빨래는 짜 둔 순서로 간다. 알파벳 A~K가 종류 0~10이다.
  // A A 접기 → B C D 남겨 두기 → B C D 연달아 접기(콤보 3) → E~J 여섯 개로 탁자 채우기 → K에서 E가 외톨이로 → 나머지는 접히고 마지막 E만 남는다.
  const TUTORIAL_ORDER = 'AABCDBCDEFGHIJKFGHIJKE'.split('').map(function (c) { return c.charCodeAt(0) - 65; });

  const CUSTOMERS = {
    first: {
      id: 'first',
      name: '첫날 빨래',
      set: 'color',
      tutorial: true,
      order: TUTORIAL_ORDER,
      spins: 0,
      story: [
        { mood: 'smile', title: '동네 세탁소', lines: ['서른 해째 이 가게를 지킨', '통돌이 세탁기, 통순이'] },
        { mood: 'oops', title: '은퇴 한 달 전', lines: ['어느 날 갑자기', '통순이가 입을 열었어요'] },
        { mood: 'oops', title: '통순이의 고백', lines: ['"사실 나, 빨래할 때마다', '양말을 한 짝씩 삼켜 왔어"'] },
        { mood: 'cheer', title: '부탁', lines: ['"은퇴하기 전에 다 돌려주고', '싶어. 짝 맞추는 걸 도와줘!"'] },
        { howto: true, title: '이렇게 해요' }
      ],
      next: 'student',
      ending: [
        { mood: 'cheer', title: '첫 빨래 끝', lines: ['개어 낸 양말은 주인 이름표를', '달고 택배 상자로 갔어요'] },
        { mood: 'oops', title: '통순이의 한숨', lines: ['"짝을 못 찾은 애들은 외톨이', '상자에 있어. 곧 찾아 줄게"'] },
        { mood: 'smile', title: '다음 손님', lines: ['문 앞에 빨래 바구니를 든', '대학생이 서 있어요'] }
      ],
      start: ['맨 앞 양말을 눌러서\n탁자에 올려 봐.'],
      after: ['첫 빨래 끝! 짝 못 찾은 양말 둘은', '외톨이 상자에 넣어 둘게. 미안...']
    },
    student: {
      id: 'student',
      name: '자취하는 대학생',
      set: 'gray',
      pairs: 10,
      kinds: 10,
      spins: 3,
      story: [
        { mood: 'smile', title: '자취하는 대학생', lines: ['엄마가 사 준 양말을', '빨다가 다 섞어 버렸대요'] },
        { mood: 'cheer', title: '이번 바구니', lines: ['양말이 전부 회색이에요', '무늬로만 구분해요!'] },
        { mood: 'smile', title: '새로 생긴 것', lines: ['드럼 돌리기로 순서를', '섞을 수 있어요. 세 번까지'] }
      ],
      next: 'soccer',
      ending: [
        { mood: 'cheer', title: '택배 도착', lines: ['대학생이 양말 상자를 안고', '"엄마한테 안 혼나겠다!"'] },
        { mood: 'oops', title: '통순이의 고백', lines: ['"사실 몇 짝은 내가 삼킨 지', '십 년이 넘었어... 미안"'] },
        { mood: 'smile', title: '다음 손님', lines: ['쿵쿵쿵 발소리가 들려요', '동네 축구부가 왔어요'] }
      ],
      start: ['무늬를 잘 봐!\n돌리기는 막힐 때 써.'],
      after: ['엄마가 사 준 양말을 다 섞어서', '빨았대. 나도 몇 짝은...', '아니, 아무 말도 안 할래.']
    }
  };

  // 아직 만들지 않은 다음 손님(예고만 한다)
  const COMING = {
    soccer: { name: '동네 축구부', lines: ['동네 축구부 이야기는', '지금 만드는 중이에요'] }
  };
  const ACTS = ['first', 'student'];

  const api = { ACTS: ACTS, COMING: COMING, INK: INK, COLORS: COLORS, MAX_LINE: MAX_LINE, sockStyle: sockStyle, CUSTOMERS: CUSTOMERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SockData = api;
})(typeof window !== 'undefined' ? window : globalThis);
