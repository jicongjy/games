// games.json을 읽어 README.md의 게임 목록(<!-- GAMES:START --> ~ <!-- GAMES:END -->)을 다시 쓴다.
// 사용: node scripts/build-readme.mjs          (README.md 갱신)
//       node scripts/build-readme.mjs --check  (README가 최신이 아니면 실패 코드로 끝남)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://jicongjy.github.io/games/';
const START = '<!-- GAMES:START -->';
const END = '<!-- GAMES:END -->';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const games = JSON.parse(readFileSync(join(root, 'games.json'), 'utf8'))
  .filter((g) => !g.status || g.status === '공개');

function cell(g) {
  const url = `${BASE}${g.folder}/`;
  const tags = (g.tags || []).map(esc).join(' · ');
  return [
    '<td width="50%" valign="top">',
    g.thumbnail ? `<a href="${url}"><img src="${esc(g.thumbnail)}" alt="${esc(g.title)}" width="100%"></a><br>` : '',
    `<b><a href="${url}">${esc(g.title)}</a></b><br>`,
    `${esc(g.description || '')}<br>`,
    `<sub>${tags ? tags + ' · ' : ''}<a href="${url}">플레이</a></sub>`,
    '</td>',
  ].filter(Boolean).join('\n');
}

const rows = [];
for (let i = 0; i < games.length; i += 2) {
  const pair = games.slice(i, i + 2).map(cell);
  if (pair.length === 1) pair.push('<td width="50%"></td>');
  rows.push(`<tr>\n${pair.join('\n')}\n</tr>`);
}
const block = `${START}\n<table>\n${rows.join('\n')}\n</table>\n${END}`;

const readmePath = join(root, 'README.md');
const readme = readFileSync(readmePath, 'utf8');
const a = readme.indexOf(START);
const b = readme.indexOf(END);
if (a < 0 || b < 0 || b < a) {
  console.error(`README.md에 ${START} 와 ${END} 표시가 없습니다.`);
  process.exit(1);
}
const next = readme.slice(0, a) + block + readme.slice(b + END.length);

if (process.argv.includes('--check')) {
  if (next !== readme) {
    console.error('README.md의 게임 목록이 games.json과 다릅니다. node scripts/build-readme.mjs 를 실행하세요.');
    process.exit(1);
  }
  console.log('README.md 게임 목록이 최신입니다.');
} else {
  writeFileSync(readmePath, next);
  console.log(`README.md 갱신: 게임 ${games.length}개`);
}
