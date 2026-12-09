// 손님, 양말 모양, 대사. 숫자와 글은 여기서 고친다.
(function (root) {
  'use strict';

  const INK = '#2A2A28';
  const COLORS = ['#F5C842', '#F29BBE', '#7CC98A', '#C9A6E8', '#EFE9D8', '#FF9A3C'];
  const GRAY = '#CFCABB';
  const GRAY_PATTERNS = ['stripe', 'dot', 'heart', 'star', 'check', 'zigzag', 'cross', 'ring', 'diamond', 'dash'];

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
      intro: [
        '어, 새 알바네? 놀라지 마.\n나는 말하는 세탁기야.',
        '사실 서른 해 동안 양말을 삼켜 왔어.\n은퇴 전에 다 돌려줄 거야. 도와줘!',
        '먼저 드럼 맨 앞 양말을 눌러 봐.'
      ],
      after: '첫 빨래 끝! 짝 못 찾은 양말 둘은\n외톨이 상자에 넣어 둘게. 미안...'
    },
    student: {
      id: 'student',
      name: '자취하는 대학생',
      set: 'gray',
      pairs: 10,
      kinds: 10,
      spins: 3,
      intro: [
        '자취하는 대학생이 왔어.\n양말이 전부 회색이야. 무늬로만 구분해!',
        '이번엔 드럼 돌리기도 쓸 수 있어. 세 번까지.'
      ],
      after: '엄마가 사 준 양말을 다 섞어 버렸대.\n나도 그 중에 몇 짝은... 아니, 아무 말도 안 할래.'
    }
  };

  const api = { INK: INK, COLORS: COLORS, sockStyle: sockStyle, CUSTOMERS: CUSTOMERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SockData = api;
})(typeof window !== 'undefined' ? window : globalThis);
