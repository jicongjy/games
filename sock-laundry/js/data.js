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
    if (set === 'soccer') {
      if (kind < 4) return { color: COLORS[kind], pattern: 'stripe' };
      return { color: ['#EFE9D8', '#7CC98A', '#FF9A3C', '#C9A6E8'][(kind - 4) % 4], pattern: 'check' };
    }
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
    },
    soccer: {
      id: 'soccer',
      name: '동네 축구부',
      set: 'soccer',
      pairs: 12,
      kinds: 8,
      spins: 3,
      smelly: [4, 5, 6, 7],
      next: 'octopus',
      story: [
        { mood: 'smile', title: '동네 축구부', lines: ['결승전 전날 밤이에요', '행운의 양말을 찾아야 해요'] },
        { mood: 'oops', title: '문제가 하나 있어요', lines: ['양말 절반이 땀에 절어서', '냄새가 지독하대요'] },
        { demo: 'smelly', title: '새 규칙', lines: ['냄새 양말(초록 물결) 옆 칸에서', '짝을 개면 동전이 깎여요'] }
      ],
      ending: [
        { mood: 'cheer', title: '결승전 아침', lines: ['행운의 양말을 신은 축구부가', '운동장으로 달려가요'] },
        { mood: 'oops', title: '통순이의 변명', lines: ['"그날은 배가 고팠어...', '냄새는 생각보다 괜찮았어"'] },
        { mood: 'smile', title: '다음 손님', lines: ['문어 아저씨가 들어와요', '양말 바구니가 엄청 커요'] }
      ],
      start: ['초록 물결 양말은 냄새나.\n그 옆에서 개면 동전이 깎여.'],
      after: ['행운의 양말 찾았다!', '이겼는지는 나도 몰라...']
    },
    octopus: {
      id: 'octopus',
      name: '문어 아저씨',
      set: 'color',
      pairs: 6,
      kinds: 5,
      group: 3,
      unit: '세트',
      spins: 3,
      next: 'grandpa',
      story: [
        { mood: 'smile', title: '문어 아저씨', lines: ['다리가 많아서 양말도', '한 번에 여러 짝이에요'] },
        { demo: 'group3', title: '새 규칙', lines: ['같은 양말 세 짝이 모여야', '한 세트로 개져요'] }
      ],
      ending: [
        { mood: 'cheer', title: '세트로 포장', lines: ['문어 아저씨가 양말 세트를', '다리마다 하나씩 신어요'] },
        { mood: 'oops', title: '통순이의 한마디', lines: ['"마지막 손님은 오래된 분이야.', '나, 말해야 할 게 있어"'] }
      ],
      start: ['같은 양말이 세 짝 모여야 개져.\n탁자는 여전히 6칸이야!'],
      after: ['아저씨 양말은 정말 많았어.', '내가 삼킨 건 셋뿐이야...']
    }
  };

  // 마지막 판. 할머니가 떠 준 양말(첫날 외톨이 상자에 처음 들어간 크림색 줄무늬 = NO.001)이 탁자에 고정되어 있다.
  // 짝을 goal번 개면 통순이 뱃속 문이 열리고, 외톨이 도감에서 같은 양말을 고르면 깬다.
  const KEY_SOCK = { set: 'color', kind: 4 };
  CUSTOMERS.grandpa = {
    id: 'grandpa',
    name: '할아버지',
    set: 'color',
    finale: true,
    pairs: 14,
    kinds: 8,
    kindMap: [0, 1, 2, 3, 5, 6, 7, 8], // 종류 4(크림색)는 할머니 양말이라 이 판 드럼에서는 뺀다
    goal: 10,
    digs: 3,
    spins: 3,
    story: [
      { mood: 'smile', title: '마지막 손님', lines: ['지팡이를 짚은 할아버지가', '낡은 양말 한 짝을 내밀어요'] },
      { mood: 'oops', title: '할머니가 뜬 양말', lines: ['"집사람이 떠 준 마지막 거요.', '한 짝은 삼십 년 전에 잃었소"'] },
      { mood: 'oops', title: '통순이', lines: ['"……그 한 짝, 내가 삼켰어요.', '제일 처음 삼킨 양말이에요"'] },
      { demo: 'door', title: '이번 판 규칙', lines: ['짝을 10번 개면 뱃속 문이 열려요', '도감에서 짝을 골라 줘요'] }
    ],
    ending: [
      { mood: 'cheer', title: '짝이 만났어요', lines: ['도감 속 크림색 줄무늬가', '할머니 양말 옆에 놓였어요'] },
      { mood: 'smile', title: '할아버지', lines: ['"삼십 년 만에 두 짝이 모였구나.', '이제 같이 신을 수 있겠소"'] },
      { mood: 'oops', title: '통순이의 은퇴', lines: ['"그동안 삼켜서 미안했어요.', '이제 푹 쉴게요"'] },
      { mood: 'smile', title: '새 세탁기', lines: ['며칠 뒤 새 세탁기가 왔어요', '반짝반짝 튼튼해 보여요'] },
      { mood: 'oops', title: '알바생', lines: ['빨래를 널던 알바생이 중얼거려요', '"새 세탁기도 양말을', '삼키는 것 같아"'] }
    ],
    start: ['짝 10번을 개면 뱃속 문이 열려.\n빛나는 양말은 안 밀려나.'],
    after: ['삼십 년 만에 돌려줬어.', '이제 나는 푹 쉴게.'],
    failAfter: ['문이 안 열렸거나 짝이 틀렸어.', '한 번만 더 해 보자.']
  };

  const COMING = {};
  const ACTS = ['first', 'student', 'soccer', 'octopus', 'grandpa'];

  const api = { ACTS: ACTS, COMING: COMING, INK: INK, COLORS: COLORS, MAX_LINE: MAX_LINE, KEY_SOCK: KEY_SOCK, sockStyle: sockStyle, CUSTOMERS: CUSTOMERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SockData = api;
})(typeof window !== 'undefined' ? window : globalThis);
