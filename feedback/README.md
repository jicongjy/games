# 의견 받기 서버

목록 사이트(`index.html`)의 "의견 남기기"가 보낸 글을 저장하는 Cloudflare Worker. Durable Object(SQLite)에 최근 2000건을 둔다.

- 저장: 시각, 게임 이름, 의견 글(1000자까지). IP, 이름, 연락처는 저장하지 않는다.
- 막기: 허용된 사이트 주소에서 온 요청만, 본문 4KB까지, 같은 접속이 한 시간에 5건까지.
- 테스트: `cd feedback && npm test`

## 배포
1. `cd feedback && npm install`
2. `npx wrangler secret put FEEDBACK_KEY` (의견을 볼 때 쓰는 비밀번호. 파일에 쓰지 않고 입력창에만 붙여 넣는다)
3. `npx wrangler deploy` 
4. 출력된 주소가 `index.html`의 `FEEDBACK_URL`과 같은지 확인한다. 다르면 `index.html`을 고친다.

## 의견 보기
```bash
curl -s -H "x-feedback-key: <FEEDBACK_KEY>" https://tto-feedback.hansang-server.workers.dev/list
```
최근 200건이 최신순 JSON으로 나온다.
