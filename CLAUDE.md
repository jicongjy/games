# games 레포 공통 규칙

여러 게임을 한 레포에서 관리한다. 주소는 `https://jicongjy.github.io/games/게임이름/`이다.

## 구조
- `index.html`, `games.json`: 게임 목록 페이지와 데이터 (루트 파일)
- `README.md`: 저장소 첫 화면. 게임 목록 표(`GAMES:START`~`GAMES:END` 사이)는 직접 고치지 않는다. `games.json`이 main에 합쳐지면 GitHub Actions(`.github/workflows/readme.yml`)가 `scripts/build-readme.mjs`로 자동 갱신한다. 로컬에서는 `node scripts/build-readme.mjs`
- `games.json` 항목: `title`, `folder`, `description`, `thumbnail`, `status`(`공개`만 목록에 나옴), `tags`(장르·인원 등 2~3개)
- `feedback/`: 목록 사이트의 "의견 남기기"를 받는 Cloudflare Worker. 게임이 아니라서 games.json에 넣지 않는다. 배포와 의견 보기는 `feedback/README.md`
- `_template/`: 새 게임을 시작할 때 복사하는 빈 틀
- `게임이름/`: 게임별 폴더

## 규칙
- 한 세션은 자기가 맡은 게임 폴더 하나만 수정한다. 다른 게임 폴더와 루트 파일(index.html, games.json, CLAUDE.md)은 건드리지 않는다. 루트 파일 수정이 필요하면 사용자에게 알린다.
- 작업은 항상 브랜치에서 한다. 브랜치 이름은 `게임이름/작업내용`. 작업 시작 전에 최신 main을 받아 온다.
- main에는 동작하는 상태만 합친다. 완성 전 작업은 브랜치에 둔다.
- 모든 경로는 상대 경로로 쓴다. localStorage 키는 `게임이름:키` 형식으로 쓴다.
- 처음에는 빌드 단계가 없는 순수 HTML/JS로 만든다. 빌드 도구가 꼭 필요하면 사용자에게 먼저 묻는다.
- 새 게임은 `_template/`을 복사해서 시작하고, games.json 등록은 사용자가 승인한 뒤에 한다.
- 파일 하나는 100MB 미만, 전체 1GB 미만을 유지한다(GitHub Pages 한도).
- 레포 이름 변경, 삭제, force push는 하지 않는다. 시키지 않은 커밋, push, main 병합도 하지 않는다.
