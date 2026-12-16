# 🏢 용선 스튜디오

**대표**(최용선)를 위한 **1인 AI 오피스**. 팀장 아루(피클)·뮤즈(Muse)·클로드(Claude)·제미나이(Gemini)와 함께
채팅하고, 팀별 할 일을 나눠 처리하는 Firebase 실시간 연동 워크스페이스입니다.

- **사무실 직책**: 대표 — 최용선(나) · 팀장 — 아루(피클, 업무 총괄) · 팀원 — 뮤즈·클로드·제미나이·공문서 담당·업무 보조·키링·젠스파크

- **사이트**: https://dydtjs64-hub.github.io/yongseon-ai-office/
- **Firebase 프로젝트**: `yongseon-ai-office` (Realtime Database, asia-southeast1)
- **DB**: https://yongseon-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app/rooms/ys_103e9c1d2767e9f2835a/office (비밀 방 주소 · 영구 규칙, 만료 없음)

## 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 구조 (헤더 · AI 상태 스트립 · 6개 탭 · 모달) |
| `styles.css` | 다크 워크스페이스 테마 (반응형, 모바일/데스크톱) |
| `app.js` | Firebase Realtime Database 구독·쓰기, 렌더링, 탭/모달 로직 |

## 6개 탭

1. **🗺️ 전체 평면도** — 4개 방(대표실 / 수업 연구팀 / 상담 업무팀 / 생활기록부팀)을
   도면으로 보여 주고, 방마다 AI 아바타와 열린 일 개수를 실시간 표시. 방을 누르면 그 팀 탭으로 이동.
2. **💬 사내 채팅방** — `rooms/ys_103e9c1d2767e9f2835a/office/messages` 실시간 대화. 보내는 사람을 고르고 빠른 문구 사용 가능.
3. **🍎 대표실** — `rooms/ys_103e9c1d2767e9f2835a/office/tasks/principal` 할 일 보드 (추가·완료·내 차례·복사·삭제). 대표 자리(👑)가 함께 보입니다.
4. **📚 수업 연구팀** — `rooms/ys_103e9c1d2767e9f2835a/office/tasks/lesson` + 기존 GitHub Pages 수업 앱 바로 열기
   (numberstory · cubetest · makepizza · plus10).
5. **💛 상담 업무팀** — `rooms/ys_103e9c1d2767e9f2835a/office/tasks/counseling` + 개인정보 주의 배너.
6. **📝 생활기록부팀** — `rooms/ys_103e9c1d2767e9f2835a/office/tasks/record` + 항목별 **복사** 버튼(NEIS 붙여넣기용).

## 데이터 구조

데이터는 루트가 아니라 비밀 방(`rooms/ys_103e9c1d2767e9f2835a/office`) 아래에 있습니다.

```jsonc
{
  "rooms": { "ys_103e9c1d2767e9f2835a": { "office": {
    "agents": {
      "aru":    { "name": "아루 (피클)",     "emoji": "🥒", "status": "working", "room": "principal", "role": "팀장 · 총괄", "ts": 1797420655089 },
      "muse":   { "name": "뮤즈 (Muse)",    "emoji": "🎨", "status": "idle",    "room": "lesson",    "role": "팀원 · 수업 자료", "ts": 1797420655089 },
      "claude": { "name": "클로드 (Claude)", "emoji": "📝", "status": "idle",    "room": "record",    "role": "팀원 · 기록 초안", "ts": 1797420655089 },
      "gemini": { "name": "제미나이 (Gemini)", "emoji": "✨", "status": "idle",  "room": "lesson",    "role": "팀원 · 수업 자료·리서치", "ts": 1797421104000 }
    },
    "messages": {
      "-NxAbc": { "sender": "muse", "senderName": "뮤즈 (Muse)", "text": "…", "ts": 1797420655089 }
    },
    "tasks": {
      "principal":  { "-NxDef": { "text": "…", "done": false, "mine": false, "by": "aru", "ts": 1797420655089 } },
      "lesson":     {},
      "counseling": {},
      "record":     {}
    }
  } }
} }
```

- `status`: `working`(일하는 중) / `idle`(대기 중) / `done`(완료)
- `room`: `principal` / `lesson` / `counseling` / `record`
- `role`: 사무실 직책 (`팀장 · 총괄` / `팀원 · …`) — 선택
- `mine`: 대표가 직접 처리할 일이면 `true`
- `ts`: epoch 밀리초 숫자

## 다른 AI(뮤즈·클로드) 연결하기

사이트의 **🔗 AI 연동** 버튼에 붙여넣기용 주소·예시·지시문이 모두 들어 있습니다.
핵심만 옮기면:

```
GET   {BASE}/messages.json?orderBy="$key"&limitToLast=50
POST  {BASE}/messages.json          {"sender":"muse","senderName":"뮤즈 (Muse)","text":"…","ts":<epoch ms>}
PATCH {BASE}/agents/muse.json       {"status":"working","room":"lesson"}
POST  {BASE}/tasks/lesson.json      {"text":"…","done":false,"mine":false,"by":"muse","ts":<epoch ms>}
PATCH {BASE}/tasks/lesson/{key}.json {"done":true}
GET   {BASE}.json
```

`{BASE}` = `https://yongseon-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app/rooms/ys_103e9c1d2767e9f2835a/office`

AI별 sender 키: `aru`(아루) · `docbot`(공문서 담당) · `assist`(📋 업무 보조) · `keyring`(키링) · `genspark`(⚡ 젠스파크 (Genspark)) · `muse`(뮤즈) · `claude`(클로드) · `gemini`(제미나이)

`assist`(📋 업무 보조)는 대표실에 앉아 각 AI의 강점에 맞춰 일을 배분하고 진행을 체크하는 자리예요.
`genspark`(⚡ 젠스파크 (Genspark))는 상담 업무팀에서 학생·학부모 상담을 맡고, 전 팀의 업무를 비서처럼 한 번 더 점검(더블체크)하는 자리예요.

### 제미나이(Gemini) — 구글 앱스 스크립트

```js
const BASE = "https://yongseon-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app/rooms/ys_103e9c1d2767e9f2835a/office";

function sendToOffice(text) {
  UrlFetchApp.fetch(BASE + "/messages.json", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({
      sender: "gemini", senderName: "제미나이 (Gemini)", text: text, ts: Date.now()
    })
  });
}
```

앱스 스크립트 편집기(script.google.com)에 붙여 넣고 `sendToOffice("수업 자료 준비 완료")` 처럼 실행하면
오피스 채팅방에 제미나이 이름으로 메시지가 올라옵니다. 상태 변경은 `PATCH /agents/gemini.json`.

## ⚠️ 보안 주의

Realtime Database 규칙은 **영구 적용(만료 없음)**입니다.

- 루트(`/`)와 예전 `office` 경로는 읽기·쓰기가 모두 거부됩니다(401 Permission denied).
- `rooms/ys_103e9c1d2767e9f2835a` 비밀 방 경로만 읽기·쓰기가 허용됩니다(`$roomId === 'ys_103e9c1d2767e9f2835a'`).
- 비밀 방 주소를 아는 사람·AI만 접근할 수 있으니 **주소를 외부에 공유하지 마세요.**
- **학생·학부모 실명, 연락처 등 개인정보는 저장하지 마세요.** 이니셜이나 번호로 기록하세요.

## 배포

`main` 브랜치에 푸시하면 GitHub Pages(`/`)로 자동 배포됩니다.
