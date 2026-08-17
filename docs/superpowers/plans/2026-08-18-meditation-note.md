# 명상 노트 앱 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 아이폰 홈 화면에서 쓰는 명상 타이머 겸 기록 웹앱을 빌드 단계 없이 만들어 GitHub Pages에 올린다.

**Architecture:** 정적 파일만 쓰는 PWA. `index.html`에 모든 화면의 마크업을 넣고 클래스 토글로 전환한다. 계산과 저장은 `js/store.js`(DOM 접근 없음), 시간은 `js/timer.js`, 소리는 `js/audio.js`가 맡고 `js/main.js`가 셋을 붙인다. 기록은 localStorage에만 쌓이고 서버·계정·네트워크 요청이 전혀 없다.

**Tech Stack:** 바닐라 ES 모듈, localStorage, `<audio>`, Screen Wake Lock API, MediaSession API, Service Worker. 테스트는 `node --test`. 의존성 0개.

**설계 문서:** `docs/superpowers/specs/2026-08-17-meditation-note-design.md` — 충돌하면 스펙이 우선이다.

## Global Constraints

- 빌드 단계·번들러·npm 의존성을 추가하지 않는다. `package.json`은 `{"type":"module"}`과 테스트 스크립트만 담는다.
- 모든 화면은 같은 배경 위에 놓인다: 배경 `#FCFDFA`, 햇빛 `radial-gradient(78% 52% at 80% 4%, rgba(255,231,168,.80), transparent 58%)`, 연둣빛 `radial-gradient(60% 40% at 12% 96%, rgba(190,222,168,.42), transparent 62%)`.
- 색: 글자 `#2F3730`, 흐린 글자 `rgba(47,55,48,.34)`, 더 흐리게 `rgba(47,55,48,.24)`, 강조 `#8CBF62`, 강조 글자 `#57883A`.
- 글꼴은 `-apple-system, 'Apple SD Gothic Neo', sans-serif` 하나만. 큰 숫자는 `font-weight:100; letter-spacing:-.045em`. 작은 라벨은 `10.5px; letter-spacing:.16em; text-transform:uppercase`.
- 버튼은 높이 44~48px, `border-radius:24px`, 테두리 `1.5px solid #8CBF62`, 배경 `rgba(140,191,98,.07)`, 글자 `#57883A`.
- **선을 새로 그리지 않는다.** 구분이 필요하면 면의 밝기 차이로 만든다. 이 앱은 색이 아니라 빛으로 만든 디자인이다.
- localStorage 키는 정확히 `meditation.sessions.v1`, `meditation.active.v1`, `meditation.sessions.broken`, `meditation.lastMinutes.v1`.
- 기분 값은 `1`=흐림, `2`=보통, `3`=맑음, `null`=건너뜀. 이 세 단어 외의 라벨을 쓰지 않는다.
- 오디오 볼륨을 코드로 조작하지 않는다(iOS에서 무시된다). 페이드도 넣지 않는다.
- 음성 기록·알림·계정·차트·연속일·다크모드 토글·가져오기는 만들지 않는다. **붙일 자리도 미리 만들지 않는다.**
- 음원 `sounds/bowl-loop.mp3`(57초)와 `sounds/bell.mp3`(1.4초)는 이미 저장소에 있다. 새로 만들지 않는다.
- 커밋 메시지는 한 줄, `type: 설명` 형식.

---

### Task 1: store.js 순수 함수와 테스트 뼈대

계산 로직을 DOM·localStorage와 완전히 분리해서 먼저 만든다. 이후 모든 화면이 이 함수들을 쓴다.

**Files:**
- Create: `package.json`
- Create: `js/store.js`
- Test: `test/store.test.js`

**Interfaces:**
- Consumes: 없음 (첫 작업)
- Produces:
  - `sanitizeMinutes(input) -> number` (1~120 정수, 해석 불가 시 10)
  - `formatRemaining(ms) -> string` (`"7:41"`, 1시간 이상은 `"1:00:00"`)
  - `progress(startedAt, plannedSec, now) -> number` (0~1)
  - `startOfWeek(now) -> number` (그 주 월요일 00:00의 ms)
  - `weeklyCount(sessions, now) -> number`
  - `toExport(sessions, now) -> {version:1, exportedAt:string, sessions:Array}`
  - `exportFilename(now) -> string` (`"명상기록-2026-08-18.json"`)
  - `moodName(mood) -> '흐림'|'보통'|'맑음'|null`
  - `formatMinutes(sec) -> string` (`"12분"`)
  - `formatClock(ms) -> string` (`"오전 7:22"`)
  - `formatDay(ms, now) -> string` (`"오늘"` / `"어제"` / `"8월 15일"`)
  - `firstLine(note) -> string`
  - `makeSession({startedAt, plannedSec, actualSec, completed}) -> Session`

- [ ] **Step 1: package.json 생성**

```json
{
  "name": "meditation-note",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test test/"
  }
}
```

- [ ] **Step 2: 실패하는 테스트 작성**

`test/store.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeMinutes, formatRemaining, progress, startOfWeek, weeklyCount,
  toExport, exportFilename, moodName, formatMinutes, formatClock,
  formatDay, firstLine, makeSession,
} from '../js/store.js';

test('sanitizeMinutes: 범위를 1~120으로 자른다', () => {
  assert.equal(sanitizeMinutes(10), 10);
  assert.equal(sanitizeMinutes('15'), 15);
  assert.equal(sanitizeMinutes(0), 1);
  assert.equal(sanitizeMinutes(-5), 1);
  assert.equal(sanitizeMinutes(999), 120);
  assert.equal(sanitizeMinutes(10.7), 10);
  assert.equal(sanitizeMinutes('abc'), 10);
  assert.equal(sanitizeMinutes(null), 10);
  assert.equal(sanitizeMinutes(undefined), 10);
});

test('formatRemaining: 경계값', () => {
  assert.equal(formatRemaining(0), '0:00');
  assert.equal(formatRemaining(-500), '0:00');
  assert.equal(formatRemaining(59000), '0:59');
  assert.equal(formatRemaining(60000), '1:00');
  assert.equal(formatRemaining(461000), '7:41');
  assert.equal(formatRemaining(3600000), '1:00:00');
});

test('progress: 0에서 1 사이로 고정된다', () => {
  assert.equal(progress(1000, 60, 1000), 0);
  assert.equal(progress(0, 60, 30000), 0.5);
  assert.equal(progress(0, 60, 60000), 1);
  assert.equal(progress(0, 60, 90000), 1);
  assert.equal(progress(0, 60, -5000), 0);
  assert.equal(progress(0, 0, 5000), 1);
});

test('startOfWeek: 항상 월요일 자정을 돌려준다', () => {
  for (let d = 1; d <= 14; d++) {
    const now = new Date(2026, 7, d, 13, 47, 22, 500).getTime();
    const s = new Date(startOfWeek(now));
    assert.equal(s.getDay(), 1, `${d}일의 주 시작이 월요일이 아님`);
    assert.equal(s.getHours(), 0);
    assert.equal(s.getMinutes(), 0);
    assert.equal(s.getSeconds(), 0);
    assert.equal(s.getMilliseconds(), 0);
    assert.ok(s.getTime() <= now);
  }
});

test('weeklyCount: 주 경계를 정확히 가른다', () => {
  const now = new Date(2026, 7, 18, 9, 0).getTime();
  const from = startOfWeek(now);
  const sessions = [
    { startedAt: from },
    { startedAt: from - 1 },
    { startedAt: from + 3600000 },
    { startedAt: now },
  ];
  assert.equal(weeklyCount(sessions, now), 3);
  assert.equal(weeklyCount([], now), 0);
});

test('toExport: 버전과 형태', () => {
  const now = Date.UTC(2026, 7, 18, 1, 2, 3);
  const sessions = [{ id: 'a' }];
  const out = toExport(sessions, now);
  assert.equal(out.version, 1);
  assert.equal(out.exportedAt, '2026-08-18T01:02:03.000Z');
  assert.deepEqual(out.sessions, sessions);
});

test('exportFilename: 날짜가 0으로 채워진다', () => {
  assert.equal(exportFilename(new Date(2026, 0, 5).getTime()), '명상기록-2026-01-05.json');
  assert.equal(exportFilename(new Date(2026, 7, 18).getTime()), '명상기록-2026-08-18.json');
});

test('moodName: 세 단어와 null', () => {
  assert.equal(moodName(1), '흐림');
  assert.equal(moodName(2), '보통');
  assert.equal(moodName(3), '맑음');
  assert.equal(moodName(null), null);
  assert.equal(moodName(0), null);
  assert.equal(moodName(4), null);
});

test('formatMinutes: 초를 분으로', () => {
  assert.equal(formatMinutes(720), '12분');
  assert.equal(formatMinutes(600), '10분');
  assert.equal(formatMinutes(45), '1분');
  assert.equal(formatMinutes(0), '1분');
});

test('formatClock: 오전 오후', () => {
  assert.equal(formatClock(new Date(2026, 7, 18, 7, 22).getTime()), '오전 7:22');
  assert.equal(formatClock(new Date(2026, 7, 18, 0, 5).getTime()), '오전 12:05');
  assert.equal(formatClock(new Date(2026, 7, 18, 12, 0).getTime()), '오후 12:00');
  assert.equal(formatClock(new Date(2026, 7, 18, 19, 30).getTime()), '오후 7:30');
});

test('formatDay: 오늘 어제 그 밖', () => {
  const now = new Date(2026, 7, 18, 9, 0).getTime();
  assert.equal(formatDay(new Date(2026, 7, 18, 7, 0).getTime(), now), '오늘');
  assert.equal(formatDay(new Date(2026, 7, 17, 23, 0).getTime(), now), '어제');
  assert.equal(formatDay(new Date(2026, 7, 15, 8, 0).getTime(), now), '8월 15일');
});

test('firstLine: 첫 줄만, 없으면 빈 문자열', () => {
  assert.equal(firstLine('첫 줄\n둘째 줄'), '첫 줄');
  assert.equal(firstLine('  공백 정리  '), '공백 정리');
  assert.equal(firstLine(''), '');
  assert.equal(firstLine('   '), '');
  assert.equal(firstLine(null), '');
});

test('makeSession: id는 시작 시각의 ISO 문자열', () => {
  const startedAt = Date.UTC(2026, 7, 18, 7, 22, 14, 881);
  const s = makeSession({ startedAt, plannedSec: 720, actualSec: 720, completed: true });
  assert.equal(s.id, '2026-08-18T07:22:14.881Z');
  assert.equal(s.startedAt, startedAt);
  assert.equal(s.plannedSec, 720);
  assert.equal(s.actualSec, 720);
  assert.equal(s.completed, true);
  assert.equal(s.mood, null);
  assert.equal(s.note, '');
});
```

- [ ] **Step 3: 테스트가 실패하는지 확인**

Run: `node --test test/`
Expected: FAIL — `Cannot find module '.../js/store.js'`

- [ ] **Step 4: 순수 함수 구현**

`js/store.js`:

```js
// 계산과 저장을 담당한다. DOM을 절대 건드리지 않는다.

const MOOD_NAMES = { 1: '흐림', 2: '보통', 3: '맑음' };
const DEFAULT_MINUTES = 10;

export function sanitizeMinutes(input) {
  const n = Math.floor(Number(input));
  if (!Number.isFinite(n)) return DEFAULT_MINUTES;
  return Math.min(120, Math.max(1, n));
}

export function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function progress(startedAt, plannedSec, now) {
  if (plannedSec <= 0) return 1;
  const p = (now - startedAt) / (plannedSec * 1000);
  return Math.min(1, Math.max(0, p));
}

export function startOfWeek(now) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // 월요일=0으로 환산
  return d.getTime();
}

export function weeklyCount(sessions, now) {
  const from = startOfWeek(now);
  return sessions.filter((s) => s.startedAt >= from).length;
}

export function toExport(sessions, now) {
  return { version: 1, exportedAt: new Date(now).toISOString(), sessions };
}

export function exportFilename(now) {
  const d = new Date(now);
  const pad = (n) => String(n).padStart(2, '0');
  return `명상기록-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

export function moodName(mood) {
  return MOOD_NAMES[mood] ?? null;
}

export function formatMinutes(sec) {
  return `${Math.max(1, Math.round(sec / 60))}분`;
}

export function formatClock(ms) {
  const d = new Date(ms);
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h < 12 ? '오전' : '오후'} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDay(ms, now) {
  const a = new Date(ms); a.setHours(0, 0, 0, 0);
  const b = new Date(now); b.setHours(0, 0, 0, 0);
  const days = Math.round((b.getTime() - a.getTime()) / 86400000);
  if (days === 0) return '오늘';
  if (days === 1) return '어제';
  return `${a.getMonth() + 1}월 ${a.getDate()}일`;
}

export function firstLine(note) {
  const t = String(note ?? '').trim();
  return t ? t.split('\n')[0] : '';
}

export function makeSession({ startedAt, plannedSec, actualSec, completed }) {
  return {
    id: new Date(startedAt).toISOString(),
    startedAt,
    plannedSec,
    actualSec,
    completed,
    mood: null,
    note: '',
  };
}
```

- [ ] **Step 5: 테스트 통과 확인**

Run: `node --test test/`
Expected: PASS — 13개 테스트 모두 통과

- [ ] **Step 6: 커밋**

```bash
git add package.json js/store.js test/store.test.js
git commit -m "feat: store 순수 함수와 테스트 추가"
```

---

### Task 2: store.js 저장 계층

localStorage를 쓰되, 접근이 막힌 환경(사파리 프라이빗 모드, node)에서는 메모리로 조용히 넘어간다. 이 덕분에 저장 함수까지 `node --test`로 검증된다.

**Files:**
- Modify: `js/store.js` (Task 1의 파일 끝에 추가)
- Modify: `test/store.test.js` (테스트 추가)

**Interfaces:**
- Consumes: Task 1의 `sanitizeMinutes`, `makeSession`
- Produces:
  - `storageAvailable() -> boolean`
  - `loadSessions() -> Session[]` (최신순)
  - `addSession(session) -> Session`
  - `patchSession(id, patch) -> Session|null`
  - `removeSession(id) -> void`
  - `loadActive() -> {startedAt, plannedSec, endTime}|null`
  - `saveActive(active) -> void`
  - `clearActive() -> void`
  - `loadLastMinutes() -> number`
  - `saveLastMinutes(minutes) -> void`
  - `resetForTest() -> void` (테스트 전용, 메모리 백엔드 초기화)

- [ ] **Step 1: 실패하는 테스트 추가**

`test/store.test.js` 상단 import에 저장 함수들을 더한다.

```js
import {
  sanitizeMinutes, formatRemaining, progress, startOfWeek, weeklyCount,
  toExport, exportFilename, moodName, formatMinutes, formatClock,
  formatDay, firstLine, makeSession,
  storageAvailable, loadSessions, addSession, patchSession, removeSession,
  loadActive, saveActive, clearActive, loadLastMinutes, saveLastMinutes,
  resetForTest,
} from '../js/store.js';
```

파일 끝에 아래를 추가한다.

```js
test('저장: localStorage가 없으면 메모리로 넘어간다', () => {
  resetForTest();
  assert.equal(storageAvailable(), false);
});

test('저장: 세션을 넣고 최신순으로 읽는다', () => {
  resetForTest();
  assert.deepEqual(loadSessions(), []);

  const older = makeSession({ startedAt: 1000, plannedSec: 600, actualSec: 600, completed: true });
  const newer = makeSession({ startedAt: 2000, plannedSec: 600, actualSec: 600, completed: true });
  addSession(older);
  addSession(newer);

  const list = loadSessions();
  assert.equal(list.length, 2);
  assert.equal(list[0].startedAt, 2000, '최신이 앞에 와야 한다');
  assert.equal(list[1].startedAt, 1000);
});

test('저장: patchSession으로 기분과 글을 따로 갱신한다', () => {
  resetForTest();
  const s = makeSession({ startedAt: 5000, plannedSec: 720, actualSec: 720, completed: true });
  addSession(s);

  const afterMood = patchSession(s.id, { mood: 3 });
  assert.equal(afterMood.mood, 3);
  assert.equal(afterMood.note, '');

  const afterNote = patchSession(s.id, { note: '조용했다' });
  assert.equal(afterNote.mood, 3, '기분이 유지돼야 한다');
  assert.equal(afterNote.note, '조용했다');

  assert.equal(patchSession('없는id', { mood: 1 }), null);
});

test('저장: removeSession', () => {
  resetForTest();
  const a = makeSession({ startedAt: 1000, plannedSec: 600, actualSec: 600, completed: true });
  const b = makeSession({ startedAt: 2000, plannedSec: 600, actualSec: 600, completed: true });
  addSession(a); addSession(b);
  removeSession(a.id);
  const list = loadSessions();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, b.id);
});

test('저장: 진행 중 세션', () => {
  resetForTest();
  assert.equal(loadActive(), null);
  saveActive({ startedAt: 100, plannedSec: 600, endTime: 600100 });
  assert.deepEqual(loadActive(), { startedAt: 100, plannedSec: 600, endTime: 600100 });
  clearActive();
  assert.equal(loadActive(), null);
});

test('저장: 마지막으로 고른 시간을 기억한다', () => {
  resetForTest();
  assert.equal(loadLastMinutes(), 10, '처음엔 10분');
  saveLastMinutes(15);
  assert.equal(loadLastMinutes(), 15);
  saveLastMinutes(999);
  assert.equal(loadLastMinutes(), 120, '저장할 때도 범위를 자른다');
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `node --test test/`
Expected: FAIL — `storageAvailable is not a function` (또는 import 오류)

- [ ] **Step 3: 저장 계층 구현**

`js/store.js` 끝에 추가한다.

```js
// ── 저장 ───────────────────────────────────────────────
// localStorage를 쓸 수 없으면(프라이빗 모드, node) 메모리로 조용히 넘어간다.
// 기록이 남지 않는 것보다 앱이 죽는 것이 나쁘다.

const SESSIONS_KEY = 'meditation.sessions.v1';
const ACTIVE_KEY = 'meditation.active.v1';
const BROKEN_KEY = 'meditation.sessions.broken';
const LAST_MINUTES_KEY = 'meditation.lastMinutes.v1';

const memory = new Map();
let usingMemory = false;

function backend() {
  if (usingMemory) return null;
  try {
    if (typeof localStorage === 'undefined') throw new Error('localStorage 없음');
    const probe = '__meditation_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    usingMemory = true;
    return null;
  }
}

function read(key) {
  const b = backend();
  if (b) return b.getItem(key);
  return memory.has(key) ? memory.get(key) : null;
}

function write(key, value) {
  const b = backend();
  if (b) b.setItem(key, value);
  else memory.set(key, value);
}

function drop(key) {
  const b = backend();
  if (b) b.removeItem(key);
  else memory.delete(key);
}

export function storageAvailable() {
  backend();
  return !usingMemory;
}

export function resetForTest() {
  memory.clear();
  usingMemory = false;
}

export function loadSessions() {
  const raw = read(SESSIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('배열이 아님');
    return parsed;
  } catch {
    // 깨진 데이터는 지우지 않고 따로 옮겨둔다. 되살릴 여지를 남긴다.
    write(BROKEN_KEY, raw);
    write(SESSIONS_KEY, '[]');
    return [];
  }
}

function writeSessions(list) {
  write(SESSIONS_KEY, JSON.stringify(list));
}

export function addSession(session) {
  const list = loadSessions();
  list.push(session);
  list.sort((a, b) => b.startedAt - a.startedAt);
  writeSessions(list);
  return session;
}

export function patchSession(id, patch) {
  const list = loadSessions();
  const i = list.findIndex((s) => s.id === id);
  if (i === -1) return null;
  list[i] = { ...list[i], ...patch };
  writeSessions(list);
  return list[i];
}

export function removeSession(id) {
  writeSessions(loadSessions().filter((s) => s.id !== id));
}

export function loadActive() {
  const raw = read(ACTIVE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    drop(ACTIVE_KEY);
    return null;
  }
}

export function saveActive(active) {
  write(ACTIVE_KEY, JSON.stringify(active));
}

export function clearActive() {
  drop(ACTIVE_KEY);
}

export function loadLastMinutes() {
  const raw = read(LAST_MINUTES_KEY);
  return raw === null ? 10 : sanitizeMinutes(raw);
}

export function saveLastMinutes(minutes) {
  write(LAST_MINUTES_KEY, String(sanitizeMinutes(minutes)));
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `node --test test/`
Expected: PASS — 19개 테스트 모두 통과

- [ ] **Step 5: 커밋**

```bash
git add js/store.js test/store.test.js
git commit -m "feat: store 저장 계층과 메모리 폴백 추가"
```

---

### Task 3: 화면 마크업과 시각 언어

여섯 개 화면(시작·명상 중·기분·쓰기·지난 기록·상세)의 마크업과 CSS를 만든다. 아직 동작은 없다. 클래스를 손으로 바꿔가며 각 화면이 제대로 그려지는지 눈으로 확인한다.

**Files:**
- Create: `index.html`
- Create: `app.css`

**Interfaces:**
- Consumes: 없음
- Produces: `main.js`가 의존하는 DOM 계약
  - 화면: `.screen[data-screen="home|sit|mood|write|history|detail"]`, 활성 화면에 `.is-active`
  - 시작: `#week-line`, `#minutes-value`, `#minutes-presets`(안에 `button[data-minutes]`), `#start-btn`, `#audio-warning`
  - 명상 중: `#sit-planned`, `#sit-arc`(SVG circle), `#sit-glow`(SVG circle), `#sit-remaining`, `#quit-btn`, `#sit-tap`(탭 감지 영역)
  - 기분: `#mood-meta`, `#mood-buttons`(안에 `button[data-mood]`), `#mood-skip`
  - 쓰기: `#write-meta`, `#write-mood-dot`, `#note-input`, `#save-btn`
  - 지난 기록: `#history-week`, `#history-list`, `#history-empty`, `#export-btn`, `#storage-warning`
  - 상세: `#detail-back`, `#detail-day`, `#detail-mood-dot`, `#detail-mood-name`, `#detail-length`, `#detail-note`, `#delete-btn`

- [ ] **Step 1: index.html 작성**

```html
<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>명상</title>
<meta name="theme-color" content="#FCFDFA">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="명상">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="stylesheet" href="app.css">
</head>
<body>

<div class="light light--sun"></div>
<div class="light light--leaf"></div>

<main id="app">

  <!-- 1. 시작 -->
  <section class="screen is-active" data-screen="home">
    <button id="week-line" class="topline" type="button">지난 기록</button>
    <div class="middle">
      <button id="minutes-value" class="bignum" type="button">
        <b>10</b><span>분</span>
      </button>
      <div id="minutes-presets" class="presets">
        <button type="button" data-minutes="5">5</button>
        <button type="button" data-minutes="10">10</button>
        <button type="button" data-minutes="15">15</button>
        <button type="button" data-minutes="20">20</button>
      </div>
    </div>
    <p id="audio-warning" class="warning" hidden>소리를 재생할 수 없어 타이머만 진행됩니다</p>
    <button id="start-btn" class="pill" type="button">시작</button>
  </section>

  <!-- 2. 명상 중 -->
  <section class="screen" data-screen="sit">
    <div id="sit-tap" class="sit-tap">
      <div id="sit-planned" class="topline topline--static">10분</div>
      <div class="middle">
        <svg class="ring" viewBox="0 0 150 150" aria-hidden="true">
          <defs>
            <radialGradient id="glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="rgba(255,236,180,.95)"/>
              <stop offset="55%" stop-color="rgba(214,232,190,.45)"/>
              <stop offset="100%" stop-color="rgba(214,232,190,0)"/>
            </radialGradient>
          </defs>
          <circle id="sit-glow" cx="75" cy="75" r="62" fill="url(#glow)" opacity="0.35"/>
          <circle cx="75" cy="75" r="60" fill="none" stroke="rgba(47,55,48,.10)" stroke-width="1.5"/>
          <circle id="sit-arc" cx="75" cy="75" r="60" fill="none" stroke="#8CBF62" stroke-width="1.5"
                  stroke-linecap="round" stroke-dasharray="376.99" stroke-dashoffset="376.99"
                  transform="rotate(-90 75 75)"/>
        </svg>
        <div id="sit-remaining" class="remaining">0:00</div>
      </div>
    </div>
    <button id="quit-btn" class="faint" type="button">그만두기</button>
  </section>

  <!-- 3. 기분 -->
  <section class="screen" data-screen="mood">
    <div id="mood-meta" class="topline topline--static">12분 · 오전 7시 22분</div>
    <div class="middle middle--gap">
      <p class="ask">지금 기분</p>
      <div id="mood-buttons" class="moods">
        <button type="button" data-mood="1"><i class="dot dot--1"></i><span>흐림</span></button>
        <button type="button" data-mood="2"><i class="dot dot--2"></i><span>보통</span></button>
        <button type="button" data-mood="3"><i class="dot dot--3"></i><span>맑음</span></button>
      </div>
    </div>
    <button id="mood-skip" class="faint" type="button">건너뛰기</button>
  </section>

  <!-- 4. 쓰기 -->
  <section class="screen" data-screen="write">
    <div class="topline topline--static writeline">
      <i id="write-mood-dot" class="dot dot--sm" hidden></i>
      <span id="write-meta">12분</span>
    </div>
    <p class="ask ask--left">오늘 떠오른 생각은?</p>
    <textarea id="note-input" class="note" placeholder="떠오른 대로" rows="1"></textarea>
    <button id="save-btn" class="pill" type="button">저장</button>
  </section>

  <!-- 5. 지난 기록 -->
  <section class="screen" data-screen="history">
    <div id="history-week" class="topline topline--static">이번 주 0회</div>
    <p id="storage-warning" class="warning" hidden>이 브라우저에서는 기록이 저장되지 않습니다</p>
    <ul id="history-list" class="list"></ul>
    <p id="history-empty" class="empty" hidden>아직 기록이 없습니다</p>
    <button id="export-btn" class="faint" type="button">내보내기</button>
  </section>

  <!-- 6. 상세 -->
  <section class="screen" data-screen="detail">
    <button id="detail-back" class="topline" type="button">← 지난 기록</button>
    <div class="middle middle--top">
      <p id="detail-day" class="detail-day">오늘 오전 7:22</p>
      <div class="detail-mood">
        <i id="detail-mood-dot" class="dot"></i>
        <div>
          <p id="detail-mood-name" class="detail-mood-name">맑음</p>
          <p id="detail-length" class="detail-length">12분 · 끝까지</p>
        </div>
      </div>
      <p id="detail-note" class="detail-note"></p>
    </div>
    <button id="delete-btn" class="faint" type="button">지우기</button>
  </section>

</main>

<script type="module" src="js/main.js"></script>
</body>
</html>
```

- [ ] **Step 2: app.css 작성**

```css
/* E · 창가 아침빛 — 색을 칠하는 대신 빛으로 만든다. 새 선을 그리지 않는다. */

:root {
  --bg: #FCFDFA;
  --fg: #2F3730;
  --dim: rgba(47, 55, 48, .34);
  --dimmer: rgba(47, 55, 48, .24);
  --accent: #8CBF62;
  --accent-ink: #57883A;
  --font: -apple-system, 'Apple SD Gothic Neo', sans-serif;
}

* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }

html, body { height: 100%; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: var(--font);
  overflow: hidden;
}

.light { position: fixed; inset: 0; pointer-events: none; z-index: 0; }
.light--sun  { background: radial-gradient(78% 52% at 80% 4%, rgba(255, 231, 168, .80), transparent 58%); }
.light--leaf { background: radial-gradient(60% 40% at 12% 96%, rgba(190, 222, 168, .42), transparent 62%); }

#app { position: relative; z-index: 1; height: 100%; }

.screen {
  display: none;
  height: 100%;
  flex-direction: column;
  padding: max(34px, env(safe-area-inset-top)) 26px max(30px, env(safe-area-inset-bottom));
}
.screen.is-active { display: flex; }

/* 화면 전환 크로스페이드 — 기분에서 쓰기로 넘어갈 때만 쓴다 */
.screen.is-fading { animation: fade-in 400ms ease both; }
@keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }

/* 맨 윗줄 */
.topline {
  appearance: none; background: none; border: 0; padding: 0;
  font-family: var(--font); font-size: 10.5px; letter-spacing: .16em;
  text-transform: uppercase; font-weight: 500; color: var(--dim);
  text-align: left; cursor: pointer;
}
.topline--static { cursor: default; }
.writeline { display: flex; align-items: center; gap: 8px; letter-spacing: .1em; }

/* 가운데 영역 */
.middle { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.middle--gap { gap: 34px; }
.middle--top { justify-content: flex-start; align-items: stretch; padding-top: 34px; }

/* 큰 숫자 */
.bignum {
  appearance: none; background: none; border: 0; padding: 0; cursor: pointer;
  font-family: var(--font); color: var(--fg);
  display: flex; align-items: baseline; gap: 5px; line-height: .88;
}
.bignum b { font-weight: 100; font-size: 82px; letter-spacing: -.045em; }
.bignum span { font-size: 14px; font-weight: 400; color: rgba(47, 55, 48, .46); }

/* 시간 선택 줄 */
.presets { display: flex; gap: 8px; margin-top: 34px; }
.presets button {
  appearance: none; background: none; border: 0; cursor: pointer;
  font-family: var(--font); font-size: 12.5px; color: var(--dim);
  min-width: 40px; height: 32px; border-radius: 16px; padding: 0 4px;
}
.presets button.is-on {
  color: var(--accent-ink);
  box-shadow: inset 0 0 0 1px rgba(140, 191, 98, .85);
  background: rgba(140, 191, 98, .10);
}

/* 버튼 */
.pill {
  appearance: none; cursor: pointer; font-family: var(--font);
  height: 48px; border-radius: 24px;
  border: 1.5px solid var(--accent); background: rgba(140, 191, 98, .07);
  color: var(--accent-ink); font-size: 13px; letter-spacing: .2em; font-weight: 500;
}
.faint {
  appearance: none; background: none; border: 0; cursor: pointer;
  font-family: var(--font); font-size: 11.5px; letter-spacing: .18em;
  color: var(--dimmer); padding: 12px 0 0;
}

.warning { font-size: 11.5px; color: var(--dim); text-align: center; margin: 0 0 12px; line-height: 1.5; }

/* 명상 중 */
.sit-tap { flex: 1; display: flex; flex-direction: column; }
.ring { width: 150px; height: 150px; }
#sit-glow { transition: opacity 1.5s linear; }
#sit-arc { transition: stroke-dashoffset 1s linear; }
.remaining {
  font-weight: 100; font-size: 34px; letter-spacing: -.03em;
  color: var(--dimmer); margin-top: 26px; opacity: 0;
  transition: opacity 300ms ease;
}
.remaining.is-shown { opacity: 1; }

/* 기분 */
.ask { font-size: 15px; color: rgba(47, 55, 48, .62); margin: 0; }
.ask--left { text-align: left; font-size: 14.5px; margin: 24px 0 13px; }
.moods { display: flex; gap: 19px; }
.moods button {
  appearance: none; background: none; border: 0; padding: 0; cursor: pointer;
  display: flex; flex-direction: column; align-items: center; gap: 9px;
  font-family: var(--font); font-size: 11px; color: var(--dim);
}
.dot { display: block; width: 44px; height: 44px; border-radius: 50%; }
.dot--1 { background: rgba(140, 191, 98, .20); box-shadow: inset 0 0 0 1px rgba(140, 191, 98, .45); }
.dot--2 { background: rgba(140, 191, 98, .55); }
.dot--3 { background: var(--accent); }
.dot--sm { width: 13px; height: 13px; }
.dot--empty { background: none; box-shadow: inset 0 0 0 1px rgba(47, 55, 48, .18); }

/* 쓰기 — 박스도 밑줄도 없다. 화면 전체가 쓰는 자리다. */
.note {
  flex: 1; width: 100%; appearance: none; border: 0; background: none; outline: none;
  resize: none; font-family: var(--font); font-size: 15px; line-height: 1.75;
  color: var(--fg); padding: 0;
}
.note::placeholder { color: rgba(47, 55, 48, .28); }

/* 지난 기록 */
.list { flex: 1; overflow-y: auto; list-style: none; margin: 16px 0 0; padding: 0; -webkit-overflow-scrolling: touch; }
.list li { display: flex; gap: 11px; align-items: flex-start; padding: 14px 0; cursor: pointer; }
.list li + li { box-shadow: inset 0 1px 0 rgba(47, 55, 48, .07); }
.list .dot { width: 11px; height: 11px; margin-top: 4px; flex: none; }
.row-body { min-width: 0; flex: 1; }
.row-when { font-size: 11.5px; color: var(--dim); }
.row-note {
  font-size: 12.5px; line-height: 1.45; margin-top: 3px; color: rgba(47, 55, 48, .86);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.empty { flex: 1; display: flex; align-items: center; justify-content: center; font-size: 13px; color: var(--dimmer); margin: 0; }

/* 상세 */
.detail-day { font-size: 13px; color: rgba(47, 55, 48, .52); margin: 0; }
.detail-mood { display: flex; align-items: center; gap: 11px; margin-top: 16px; }
.detail-mood .dot { width: 32px; height: 32px; }
.detail-mood-name { font-size: 14px; color: var(--accent-ink); font-weight: 500; margin: 0; }
.detail-length { font-size: 11.5px; color: var(--dim); margin: 2px 0 0; }
.detail-note {
  font-size: 13.5px; line-height: 1.75; color: rgba(47, 55, 48, .88);
  margin: 26px 0 0; white-space: pre-wrap; overflow-y: auto;
}
```

- [ ] **Step 3: 여섯 화면을 눈으로 확인**

브라우저에서 `index.html`을 열고, 개발자 도구 콘솔에서 화면을 하나씩 바꿔가며 확인한다. (`js/main.js`가 아직 없어서 콘솔에 404가 뜨는 것은 정상이다.)

```js
const show = (n) => document.querySelectorAll('.screen').forEach(
  (s) => s.classList.toggle('is-active', s.dataset.screen === n));
show('sit');    // 원과 빛이 가운데 있는지
show('mood');   // 원 세 개가 44px로 크고 색이 20/55/100%로 차오르는지
show('write');  // 쓰는 자리에 박스도 밑줄도 없는지
show('history');
show('detail');
show('home');
```

확인 항목:
- 모든 화면에서 오른쪽 위 햇빛과 왼쪽 아래 연둣빛이 같은 위치에 있다
- 명상 중 화면의 남은 시간이 기본적으로 안 보인다 (`opacity: 0`)
- 창을 좁혀도 가로 스크롤이 생기지 않는다

- [ ] **Step 4: 커밋**

```bash
git add index.html app.css
git commit -m "feat: 여섯 화면 마크업과 시각 언어 추가"
```

---

### Task 4: 화면 전환과 시작 화면

`main.js`를 만들어 화면 전환을 붙이고, 시작 화면의 시간 선택·직접 입력·마지막 값 기억을 동작하게 한다.

**Files:**
- Create: `js/main.js`

**Interfaces:**
- Consumes: Task 1~2의 `sanitizeMinutes`, `loadLastMinutes`, `saveLastMinutes`, `loadSessions`, `weeklyCount`, `storageAvailable`
- Produces:
  - `show(name, {fade = false})` — 화면 전환
  - `state` — `{ minutes, session, detailId }` 모듈 내부 상태
  - `refreshHome()` — 시작 화면의 주간 횟수와 시간 표시 갱신

- [ ] **Step 1: main.js 작성**

```js
import {
  sanitizeMinutes, loadLastMinutes, saveLastMinutes,
  loadSessions, weeklyCount, storageAvailable,
} from './store.js';

const $ = (sel) => document.querySelector(sel);

const state = {
  minutes: loadLastMinutes(),
  session: null,   // 방금 끝낸 세션 (기분·쓰기 화면에서 사용)
  detailId: null,  // 상세 화면에서 보고 있는 기록
};

// ── 화면 전환 ──────────────────────────────────────────
const screens = document.querySelectorAll('.screen');

function show(name, { fade = false } = {}) {
  screens.forEach((s) => {
    const on = s.dataset.screen === name;
    s.classList.toggle('is-active', on);
    s.classList.remove('is-fading');
    if (on && fade) {
      // 재적용을 위해 리플로우를 한 번 강제한다
      void s.offsetWidth;
      s.classList.add('is-fading');
    }
  });
}

// ── 시작 화면 ──────────────────────────────────────────
function refreshHome() {
  const count = weeklyCount(loadSessions(), Date.now());
  $('#week-line').textContent = count > 0 ? `이번 주 ${count}회` : '지난 기록';

  $('#minutes-value').querySelector('b').textContent = String(state.minutes);
  $('#minutes-presets').querySelectorAll('button').forEach((b) => {
    b.classList.toggle('is-on', Number(b.dataset.minutes) === state.minutes);
  });
}

function setMinutes(next) {
  state.minutes = sanitizeMinutes(next);
  saveLastMinutes(state.minutes);
  refreshHome();
}

$('#minutes-presets').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-minutes]');
  if (btn) setMinutes(btn.dataset.minutes);
});

$('#minutes-value').addEventListener('click', () => {
  const input = prompt('몇 분?', String(state.minutes));
  if (input !== null) setMinutes(input);
});

$('#week-line').addEventListener('click', () => showHistory());

// ── 지난 기록 (Task 9에서 채운다) ──────────────────────
function showHistory() {
  $('#storage-warning').hidden = storageAvailable();
  show('history');
}

$('#detail-back').addEventListener('click', () => showHistory());

// ── 시작 ───────────────────────────────────────────────
refreshHome();
show('home');

export { show, state, refreshHome, showHistory };
```

- [ ] **Step 2: 브라우저에서 확인**

`index.html`을 열고:
- `5 · 10 · 15 · 20`을 눌러 큰 숫자와 연둣빛 테두리가 함께 움직이는지
- 큰 숫자를 눌러 `7`을 입력하면 `7`이 되고, 프리셋 테두리는 모두 꺼지는지
- `999`를 입력하면 `120`으로, `abc`를 입력하면 `10`으로 잘리는지
- 새로고침해도 마지막에 고른 시간이 유지되는지
- 기록이 없을 때 맨 윗줄이 `지난 기록`이고, 누르면 지난 기록 화면으로 가는지
- `← 지난 기록`을 눌러 상세에서 목록으로 돌아오는지

- [ ] **Step 3: 커밋**

```bash
git add js/main.js
git commit -m "feat: 화면 전환과 시작 화면 동작 추가"
```

---

### Task 5: 소리

싱잉볼 루프와 종소리를 재생한다. 볼륨을 건드리지 않고, 실패해도 조용히 넘어간다.

**Files:**
- Create: `js/audio.js`

**Interfaces:**
- Consumes: 없음 (`sounds/bowl-loop.mp3`, `sounds/bell.mp3`는 이미 저장소에 있다)
- Produces:
  - `startLoop() -> Promise<boolean>` — 성공하면 `true`
  - `stopLoop() -> void`
  - `ringBell() -> void`

- [ ] **Step 1: audio.js 작성**

```js
// iOS 사파리는 audio.volume 설정을 무시한다. 그래서 페이드가 없다.
// 루프 파일 자체가 이음새 없이 이어지도록 가공되어 있다(-0.2dB).

let loop = null;
let bell = null;

function prepare() {
  if (loop) return;

  loop = new Audio('sounds/bowl-loop.mp3');
  loop.loop = true;
  loop.preload = 'auto';

  bell = new Audio('sounds/bell.mp3');
  bell.preload = 'auto';
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: '명상',
      artist: '싱잉볼',
    });
    // 잠금 화면 컨트롤은 소리만 제어한다. 타이머는 끝날 시각으로 계산되므로 영향이 없다.
    navigator.mediaSession.setActionHandler('play', () => { loop?.play().catch(() => {}); });
    navigator.mediaSession.setActionHandler('pause', () => { loop?.pause(); });
  } catch {
    // MediaMetadata가 없는 브라우저 — 무시한다
  }
}

export async function startLoop() {
  prepare();
  try {
    loop.currentTime = 0;
    await loop.play();          // 사용자 제스처 안에서 불려야 iOS를 통과한다
    setupMediaSession();
    return true;
  } catch {
    return false;
  }
}

export function stopLoop() {
  if (!loop) return;
  loop.pause();
  loop.currentTime = 0;
}

export function ringBell() {
  prepare();
  bell.currentTime = 0;
  bell.play().catch(() => {});
}
```

- [ ] **Step 2: 브라우저 콘솔에서 확인**

`index.html`을 열고 콘솔에서:

```js
const a = await import('./js/audio.js');
await a.startLoop();   // true가 나오고 싱잉볼이 들려야 한다
a.ringBell();          // 종이 겹쳐 울린다
a.stopLoop();          // 루프만 멈추고 종은 남는다
```

- [ ] **Step 3: 커밋**

```bash
git add js/audio.js
git commit -m "feat: 싱잉볼 루프와 종소리 재생 추가"
```

---

### Task 6: 타이머

남은 시간을 빼나가지 않고 **끝날 시각**으로 계산한다. 화면이 꺼져 있는 동안 브라우저가 멈춰도 시간이 어긋나지 않는다.

**Files:**
- Create: `js/timer.js`
- Modify: `test/store.test.js` → 새 파일 `test/timer.test.js`

**Interfaces:**
- Consumes: Task 1의 `progress`
- Produces:
  - `elapsedSec(startedAt, now) -> number` (순수 함수, 테스트 대상)
  - `arcOffset(progress01, circumference) -> number` (순수 함수, 테스트 대상)
  - `createTimer({ onTick, onEnd }) -> { start, stop, isRunning }`
    - `start({ minutes, startedAt })` — `startedAt`을 주면 진행 중 세션을 이어받는다
    - `stop()` — 사용자가 중단. `onEnd`를 `completed: false`로 부른다
    - `onTick(remainingMs, progress01)` — 매 초, 그리고 화면이 돌아올 때
    - `onEnd({ startedAt, plannedSec, actualSec, completed })`

- [ ] **Step 1: 실패하는 테스트 작성**

`test/timer.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsedSec, arcOffset } from '../js/timer.js';

test('elapsedSec: 초 단위로 내림, 음수는 0', () => {
  assert.equal(elapsedSec(1000, 1000), 0);
  assert.equal(elapsedSec(1000, 1999), 0);
  assert.equal(elapsedSec(1000, 2000), 1);
  assert.equal(elapsedSec(0, 720000), 720);
  assert.equal(elapsedSec(5000, 1000), 0);
});

test('arcOffset: 진행률 0이면 원이 비고 1이면 다 찬다', () => {
  const c = 376.99;
  assert.equal(arcOffset(0, c), c);
  assert.equal(arcOffset(1, c), 0);
  assert.equal(Math.round(arcOffset(0.5, c) * 100) / 100, 188.5);
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `node --test test/`
Expected: FAIL — `Cannot find module '.../js/timer.js'`

- [ ] **Step 3: timer.js 구현**

```js
import { progress } from './store.js';

export function elapsedSec(startedAt, now) {
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}

export function arcOffset(progress01, circumference) {
  return circumference * (1 - progress01);
}

export function createTimer({ onTick, onEnd }) {
  let startedAt = 0;
  let plannedSec = 0;
  let endTime = 0;
  let intervalId = null;
  let wakeLock = null;
  let running = false;

  async function acquireWakeLock() {
    // 실패해도 그냥 진행한다. 소리는 <audio>라서 화면이 꺼져도 계속 난다.
    if (!('wakeLock' in navigator) || wakeLock) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch {
      wakeLock = null;
    }
  }

  function releaseWakeLock() {
    try { wakeLock?.release(); } catch { /* 이미 풀렸음 */ }
    wakeLock = null;
  }

  function tick() {
    const now = Date.now();
    const remaining = endTime - now;
    onTick(Math.max(0, remaining), progress(startedAt, plannedSec, now));
    if (remaining <= 0) finish(true);
  }

  function finish(completed) {
    if (!running) return;
    running = false;
    clearInterval(intervalId);
    intervalId = null;
    releaseWakeLock();
    onEnd({
      startedAt,
      plannedSec,
      actualSec: completed ? plannedSec : elapsedSec(startedAt, Date.now()),
      completed,
    });
  }

  function start({ minutes, startedAt: resumeFrom }) {
    plannedSec = minutes * 60;
    startedAt = resumeFrom ?? Date.now();
    endTime = startedAt + plannedSec * 1000;
    running = true;

    acquireWakeLock();
    clearInterval(intervalId);
    intervalId = setInterval(tick, 1000);
    tick();

    return { startedAt, plannedSec, endTime };
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !running) return;
    // 화면이 꺼진 동안 setInterval이 멈췄을 수 있다. 끝날 시각으로 다시 맞춘다.
    acquireWakeLock();
    tick();
  });

  return {
    start,
    stop: () => finish(false),
    isRunning: () => running,
  };
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `node --test test/`
Expected: PASS — store 19개 + timer 2개

`createTimer`는 `document`를 쓰므로 node에서 import되지 않는다. 그래서 순수 함수만 위쪽에 따로 내보냈다 — 테스트는 이 두 개만 다룬다.

주의: node에서 `js/timer.js`를 import하면 `createTimer` 정의 자체는 통과하지만 모듈 최상단의 `document.addEventListener`가 없어야 한다. 위 구현은 `document` 접근을 `createTimer` 안에 두었으므로 안전하다.

- [ ] **Step 5: 커밋**

```bash
git add js/timer.js test/timer.test.js
git commit -m "feat: 끝날 시각 기준 타이머와 wake lock 추가"
```

---

### Task 7: 명상 중 화면

`시작`을 누르면 소리가 깔리고 원이 채워진다. 숫자는 안 보이고, 탭하면 2초간 뜬다. 30초 미만 중단은 기록하지 않는다.

**Files:**
- Modify: `js/main.js`

**Interfaces:**
- Consumes: Task 5의 `startLoop`/`stopLoop`/`ringBell`, Task 6의 `createTimer`/`arcOffset`, Task 1~2의 `formatRemaining`/`makeSession`/`addSession`/`saveActive`/`clearActive`/`elapsedSec`
- Produces:
  - `beginSession(minutes, resumeFrom)` — 세션 시작 또는 복구
  - `MIN_RECORD_SEC = 30` — 이 미만 중단은 기록하지 않는다

- [ ] **Step 1: main.js에 명상 중 화면 붙이기**

import 줄을 아래로 교체한다.

```js
import {
  sanitizeMinutes, loadLastMinutes, saveLastMinutes,
  loadSessions, weeklyCount, storageAvailable,
  formatRemaining, formatMinutes, formatClock,
  makeSession, addSession, saveActive, clearActive,
} from './store.js';
import { createTimer, arcOffset, elapsedSec } from './timer.js';
import { startLoop, stopLoop, ringBell } from './audio.js';
```

`showHistory` 정의 아래에 추가한다.

```js
// ── 명상 중 ────────────────────────────────────────────
const MIN_RECORD_SEC = 30;
const ARC_CIRCUMFERENCE = 376.99;   // 2πr, r=60

const arc = $('#sit-arc');
const glow = $('#sit-glow');
const remainingEl = $('#sit-remaining');
let hideRemainingId = null;

const timer = createTimer({
  onTick(remainingMs, p) {
    arc.setAttribute('stroke-dashoffset', String(arcOffset(p, ARC_CIRCUMFERENCE)));
    glow.setAttribute('opacity', String(0.35 + p * 0.5));  // 진행에 따라 천천히 밝아진다
    remainingEl.textContent = formatRemaining(remainingMs);
  },
  onEnd(result) {
    stopLoop();
    clearActive();

    if (!result.completed && result.actualSec < MIN_RECORD_SEC) {
      // 잘못 눌렀거나 마음이 바뀐 경우. 기록을 남기지 않는다.
      refreshHome();
      show('home');
      return;
    }

    if (result.completed) ringBell();

    state.session = addSession(makeSession(result));
    showMood();
  },
});

function beginSession(minutes, resumeFrom) {
  const active = timer.start({ minutes, startedAt: resumeFrom });
  saveActive(active);
  $('#sit-planned').textContent = `${minutes}분`;
  hideRemaining();
  show('sit');
}

function hideRemaining() {
  remainingEl.classList.remove('is-shown');
  clearTimeout(hideRemainingId);
  hideRemainingId = null;
}

$('#sit-tap').addEventListener('click', () => {
  // 숫자를 꺼내 보는 데 손이 한 번 필요하게 만든다
  remainingEl.classList.add('is-shown');
  clearTimeout(hideRemainingId);
  hideRemainingId = setTimeout(hideRemaining, 2000);
});

$('#quit-btn').addEventListener('click', (e) => {
  e.stopPropagation();   // 탭 감지 영역까지 올라가지 않게
  timer.stop();
});

$('#start-btn').addEventListener('click', async () => {
  const ok = await startLoop();
  $('#audio-warning').hidden = ok;
  beginSession(state.minutes);
});
```

`export` 줄에 `beginSession`을 더한다.

```js
export { show, state, refreshHome, showHistory, beginSession };
```

- [ ] **Step 2: 기분 화면 자리표시자 추가**

`showMood`는 Task 8에서 채운다. 지금은 화면만 띄우도록 임시로 둔다. `beginSession` 위에 넣는다.

```js
function showMood() {
  const s = state.session;
  $('#mood-meta').textContent = `${formatMinutes(s.actualSec)} · ${formatClock(s.startedAt)}`;
  show('mood');
}
```

- [ ] **Step 3: 브라우저에서 확인**

시간을 `1`분으로 바꿔 확인한다.

- `시작`을 누르면 소리가 나고 명상 중 화면으로 넘어가는지
- 원 테두리가 12시에서 시계방향으로 채워지는지, 안쪽 빛이 서서히 밝아지는지
- 숫자가 평소엔 안 보이고, 화면을 탭하면 흐리게 떴다가 2초 뒤 사라지는지
- 1분이 지나면 종이 울리고 기분 화면으로 넘어가는지
- 시작 후 **10초쯤에** `그만두기`를 누르면 기록 없이 시작 화면으로 돌아가는지
- 시작 후 **40초쯤에** `그만두기`를 누르면 기분 화면으로 가는지
- 다른 탭에 갔다가 돌아왔을 때 남은 시간이 맞는지 (탭해서 확인)

- [ ] **Step 4: 커밋**

```bash
git add js/main.js
git commit -m "feat: 명상 중 화면과 30초 규칙 추가"
```

---

### Task 8: 기분 → 쓰기 → 저장

두 화면으로 나뉜 기록 흐름. 각 단계가 독립적으로 저장되어 어디서 앱을 닫아도 그때까지가 남는다.

**Files:**
- Modify: `js/main.js`

**Interfaces:**
- Consumes: Task 2의 `patchSession`, Task 1의 `moodName`
- Produces: `showWrite()`

- [ ] **Step 1: import에 `patchSession`, `moodName` 추가**

```js
import {
  sanitizeMinutes, loadLastMinutes, saveLastMinutes,
  loadSessions, weeklyCount, storageAvailable,
  formatRemaining, formatMinutes, formatClock,
  makeSession, addSession, saveActive, clearActive,
  patchSession, moodName,
} from './store.js';
```

- [ ] **Step 2: 기분과 쓰기 화면 구현**

`showMood` 아래에 추가한다.

```js
// ── 기분 → 쓰기 ────────────────────────────────────────
$('#mood-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mood]');
  if (!btn) return;
  const mood = Number(btn.dataset.mood);
  state.session = patchSession(state.session.id, { mood }) ?? state.session;
  showWrite();
});

$('#mood-skip').addEventListener('click', () => showWrite());

function showWrite() {
  const s = state.session;
  const name = moodName(s.mood);
  const dot = $('#write-mood-dot');

  dot.hidden = name === null;
  dot.className = `dot dot--sm dot--${s.mood}`;
  $('#write-meta').textContent = name
    ? `${name} · ${formatMinutes(s.actualSec)}`
    : formatMinutes(s.actualSec);

  const input = $('#note-input');
  input.value = s.note || '';
  // 키보드를 자동으로 올리지 않는다. 명상 끝의 고요를 깨지 않게.
  input.blur();

  show('write', { fade: true });
}

$('#save-btn').addEventListener('click', () => {
  // 빈 채로 눌러도 된다. 세션과 기분은 이미 저장돼 있다.
  patchSession(state.session.id, { note: $('#note-input').value.trim() });
  state.session = null;
  refreshHome();
  show('home');
});
```

- [ ] **Step 3: 브라우저에서 확인**

1분 세션을 끝까지 돌린 뒤:

- 기분 화면에서 맨 윗줄이 `1분 · 오전 …` 형태인지
- 원을 누르면 400ms 크로스페이드로 쓰기 화면으로 넘어가는지
- 쓰기 화면 맨 위에 고른 기분의 작은 원과 `맑음 · 1분`이 뜨는지
- **키보드가 자동으로 올라오지 않고**, 쓰는 자리를 탭했을 때 올라오는지
- 아무것도 안 쓰고 `저장`을 눌러도 시작 화면으로 돌아가고, 맨 윗줄이 `이번 주 1회`로 바뀌는지
- 다시 한 세션을 돌려 `건너뛰기`를 누르면 쓰기 화면 맨 위에 원 없이 `1분`만 뜨는지
- 콘솔에서 `JSON.parse(localStorage['meditation.sessions.v1'])`로 `mood`와 `note`가 제대로 들어갔는지

- [ ] **Step 4: 커밋**

```bash
git add js/main.js
git commit -m "feat: 기분과 쓰기 두 화면 흐름 추가"
```

---

### Task 9: 지난 기록 · 상세 · 삭제 · 내보내기

**Files:**
- Modify: `js/main.js`

**Interfaces:**
- Consumes: Task 1~2의 `firstLine`, `formatDay`, `toExport`, `exportFilename`, `removeSession`
- Produces: `renderHistory()`, `showDetail(id)`

- [ ] **Step 1: import에 남은 함수들 추가**

```js
import {
  sanitizeMinutes, loadLastMinutes, saveLastMinutes,
  loadSessions, weeklyCount, storageAvailable,
  formatRemaining, formatMinutes, formatClock, formatDay,
  makeSession, addSession, saveActive, clearActive,
  patchSession, moodName, firstLine,
  toExport, exportFilename, removeSession,
} from './store.js';
```

- [ ] **Step 2: 기존 `showHistory`를 교체**

Task 4에서 만든 자리표시자를 아래로 바꾼다.

```js
// ── 지난 기록 ──────────────────────────────────────────
function moodDotClass(mood) {
  return mood ? `dot dot--${mood}` : 'dot dot--empty';
}

function renderHistory() {
  const sessions = loadSessions();
  const now = Date.now();
  const count = weeklyCount(sessions, now);

  $('#history-week').textContent = `이번 주 ${count}회`;
  $('#storage-warning').hidden = storageAvailable();
  $('#history-empty').hidden = sessions.length > 0;

  const list = $('#history-list');
  list.textContent = '';

  for (const s of sessions) {
    const li = document.createElement('li');
    li.dataset.id = s.id;

    const dot = document.createElement('i');
    dot.className = moodDotClass(s.mood);

    const body = document.createElement('div');
    body.className = 'row-body';

    const when = document.createElement('div');
    when.className = 'row-when';
    when.textContent = `${formatDay(s.startedAt, now)} ${formatClock(s.startedAt)} · ${formatMinutes(s.actualSec)}`;

    // 안 쓴 날은 빈 줄로 남긴다 — 빠진 것처럼 보이지 않게
    const note = document.createElement('div');
    note.className = 'row-note';
    note.textContent = firstLine(s.note);

    body.append(when, note);
    li.append(dot, body);
    list.append(li);
  }
}

function showHistory() {
  renderHistory();
  show('history');
}

$('#history-list').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-id]');
  if (li) showDetail(li.dataset.id);
});

// ── 상세 ───────────────────────────────────────────────
function showDetail(id) {
  const s = loadSessions().find((x) => x.id === id);
  if (!s) { showHistory(); return; }

  state.detailId = id;
  const name = moodName(s.mood);

  $('#detail-day').textContent = `${formatDay(s.startedAt, Date.now())} ${formatClock(s.startedAt)}`;
  $('#detail-mood-dot').className = moodDotClass(s.mood);
  $('#detail-mood-name').textContent = name ?? '기분 없음';
  $('#detail-length').textContent = `${formatMinutes(s.actualSec)} · ${s.completed ? '끝까지' : '중단'}`;
  $('#detail-note').textContent = s.note || '';

  show('detail');
}

$('#delete-btn').addEventListener('click', () => {
  // 되돌릴 방법이 없으니 한 번 더 묻는다
  if (!confirm('이 기록을 지울까요? 되돌릴 수 없습니다.')) return;
  removeSession(state.detailId);
  state.detailId = null;
  showHistory();
});

// ── 내보내기 ───────────────────────────────────────────
$('#export-btn').addEventListener('click', () => {
  const now = Date.now();
  const blob = new Blob([JSON.stringify(toExport(loadSessions(), now), null, 2)],
                        { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = exportFilename(now);
  a.click();
  URL.revokeObjectURL(url);
});
```

- [ ] **Step 3: 브라우저에서 확인**

세션을 서너 개 만든 뒤 (시간을 1분으로 두고 반복):

- 목록이 최신순인지
- 왼쪽 원 색이 기분에 따라 다르고, 건너뛴 세션은 빈 원인지
- 글을 안 쓴 세션의 줄이 비어 있고 레이아웃이 흐트러지지 않는지
- 긴 글의 첫 줄이 한 줄로 잘리는지
- 줄을 누르면 상세로 가고, `12분 · 끝까지` 또는 `· 중단`이 맞는지
- `지우기`가 확인을 묻고, 취소하면 안 지워지는지
- `내보내기`가 `명상기록-YYYY-MM-DD.json`을 내려받고, 안에 `version: 1`과 세션 배열이 있는지
- 기록을 전부 지우면 `아직 기록이 없습니다`가 뜨는지

- [ ] **Step 4: 커밋**

```bash
git add js/main.js
git commit -m "feat: 지난 기록 목록과 상세, 삭제, 내보내기 추가"
```

---

### Task 10: 진행 중 세션 복구

앱을 완전히 닫았다가 세션 도중에 다시 열면 이어받는다. 이미 지났으면 완료로 처리한다.

**Files:**
- Modify: `js/main.js`

**Interfaces:**
- Consumes: Task 2의 `loadActive`/`clearActive`, Task 7의 `beginSession`, Task 6의 `elapsedSec`
- Produces: `restoreActive()`

- [ ] **Step 1: 복구 로직 추가**

`main.js` 맨 아래의 시작 부분을 아래로 교체한다.

```js
// ── 시작 ───────────────────────────────────────────────
function restoreActive() {
  const active = loadActive();
  if (!active) return false;

  const now = Date.now();

  if (active.endTime > now) {
    // 아직 진행 중 — 명상 중 화면으로 복귀한다.
    // 소리는 자동재생이 막혀 실패할 수 있다. 그때는 타이머만 돈다.
    startLoop().then((ok) => { $('#audio-warning').hidden = ok; });
    beginSession(active.plannedSec / 60, active.startedAt);
    return true;
  }

  // 닫혀 있는 동안 끝났다. 완료로 처리하고 기분 화면으로 보낸다.
  clearActive();
  state.session = addSession(makeSession({
    startedAt: active.startedAt,
    plannedSec: active.plannedSec,
    actualSec: active.plannedSec,
    completed: true,
  }));
  showMood();
  return true;
}

refreshHome();
if (!restoreActive()) show('home');

export { show, state, refreshHome, showHistory, beginSession };
```

- [ ] **Step 2: 브라우저에서 확인**

- 5분 세션을 시작하고 30초쯤 뒤 탭을 닫는다. 다시 열면 명상 중 화면으로 돌아오고, 탭했을 때 남은 시간이 약 4분 30초인지
- 콘솔에서 진행 중 세션의 끝날 시각을 과거로 바꾼 뒤 새로고침하면 기분 화면이 뜨고 기록이 완료로 남는지

```js
const a = JSON.parse(localStorage['meditation.active.v1']);
a.endTime = Date.now() - 1000;
localStorage['meditation.active.v1'] = JSON.stringify(a);
location.reload();
```

- 세션을 정상적으로 끝내거나 30초 미만에 중단한 뒤 새로고침했을 때, 진행 중 세션이 남아 있지 않은지 (`localStorage['meditation.active.v1']`이 `undefined`)

- [ ] **Step 3: 커밋**

```bash
git add js/main.js
git commit -m "feat: 진행 중 세션 복구 추가"
```

---

### Task 11: PWA — 아이콘, manifest, 오프라인

홈 화면에 추가했을 때 앱처럼 뜨고, 비행기 모드에서도 열리게 한다.

**Files:**
- Create: `tools/make-icons.mjs`
- Create: `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-180.png` (스크립트가 생성)
- Create: `manifest.webmanifest`
- Create: `sw.js`
- Modify: `js/main.js` (서비스 워커 등록)

**Interfaces:**
- Consumes: 없음
- Produces: `CACHE_NAME = 'meditation-v1'`, 캐시할 파일 목록

- [ ] **Step 1: 아이콘 생성 스크립트 작성**

의존성 없이 PNG를 직접 써낸다. 크림색 바탕에 연둣빛 원 하나.

`tools/make-icons.mjs`:

```js
// 의존성 없이 PNG를 직접 인코딩한다. 크림 바탕(#FCFDFA)에 연둣빛 원(#8CBF62).
// 실행: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([len, name, data, crc]);
}

function pixels(size) {
  const bg = [0xFC, 0xFD, 0xFA];
  const fg = [0x8C, 0xBF, 0x62];
  const c = size / 2;
  const r = size * 0.30;
  const rows = [];

  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    row[0] = 0;                       // 필터 없음
    for (let x = 0; x < size; x++) {
      let hits = 0;                   // 4x4 초과표본으로 계단을 없앤다
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const dx = x + (sx + 0.5) / 4 - c;
          const dy = y + (sy + 0.5) / 4 - c;
          if (dx * dx + dy * dy <= r * r) hits++;
        }
      }
      const a = hits / 16;
      for (let i = 0; i < 3; i++) {
        row[1 + x * 3 + i] = Math.round(bg[i] * (1 - a) + fg[i] * a);
      }
    }
    rows.push(row);
  }
  return Buffer.concat(rows);
}

function png(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;    // 비트 깊이
  ihdr[9] = 2;    // 컬러 타입 2 = RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(pixels(size), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('icons', { recursive: true });
for (const size of [180, 192, 512]) {
  const file = `icons/icon-${size}.png`;
  writeFileSync(file, png(size));
  console.log(`${file} 생성`);
}
```

- [ ] **Step 2: 아이콘 생성하고 확인**

Run: `node tools/make-icons.mjs`
Expected:
```
icons/icon-180.png 생성
icons/icon-192.png 생성
icons/icon-512.png 생성
```

파일을 열어 크림 바탕에 연둣빛 원이 있는지, 원 테두리가 매끄러운지 확인한다.

Run: `file icons/icon-512.png`
Expected: `PNG image data, 512 x 512, 8-bit/color RGB, non-interlaced`

- [ ] **Step 3: manifest 작성**

`manifest.webmanifest`:

```json
{
  "name": "명상",
  "short_name": "명상",
  "start_url": ".",
  "scope": ".",
  "display": "standalone",
  "orientation": "portrait",
  "background_color": "#FCFDFA",
  "theme_color": "#FCFDFA",
  "icons": [
    { "src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

- [ ] **Step 4: 서비스 워커 작성**

`sw.js`:

```js
// 배포할 때 이 버전을 올려서 캐시를 갱신한다.
const CACHE_NAME = 'meditation-v1';

const ASSETS = [
  '.',
  'index.html',
  'app.css',
  'js/main.js',
  'js/store.js',
  'js/timer.js',
  'js/audio.js',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'sounds/bowl-loop.mp3',
  'sounds/bell.mp3',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request))
  );
});
```

- [ ] **Step 5: main.js에 서비스 워커 등록**

`main.js` 맨 끝(`export` 줄 앞)에 추가한다.

```js
// 오프라인 캐시. 실패해도 앱 동작에는 영향이 없다.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
```

- [ ] **Step 6: 로컬 서버로 확인**

서비스 워커는 `file://`에서 동작하지 않는다.

Run: `python3 -m http.server 8000`

`http://localhost:8000`을 열고:
- 개발자 도구 → Application → Service Workers에 등록됐는지
- Cache Storage에 `meditation-v1`이 있고 13개 항목이 들어 있는지
- 네트워크를 Offline으로 바꾼 뒤 새로고침해도 앱이 뜨고 소리가 나는지

- [ ] **Step 7: 커밋**

```bash
git add tools/make-icons.mjs icons manifest.webmanifest sw.js js/main.js
git commit -m "feat: PWA 아이콘과 manifest, 오프라인 캐시 추가"
```

---

### Task 12: 배포와 아이폰 확인

**Files:**
- Create: `README.md`
- Create: `docs/superpowers/plans/2026-08-18-iphone-checklist.md`

**Interfaces:**
- Consumes: Task 1~11 전부
- Produces: 배포된 URL

- [ ] **Step 1: README 작성**

```markdown
# 명상

아이폰 홈 화면에서 쓰는 명상 타이머 겸 기록 앱. 서버도 계정도 없고, 기록은 폰 안에만 쌓인다.

## 쓰는 법

배포된 주소를 아이폰 사파리에서 열고 **공유 → 홈 화면에 추가**. 그 다음부터는 앱 아이콘으로 연다.

## 개발

빌드 단계가 없다. 파일을 고치고 새로고침하면 된다.

```bash
npm test                      # 순수 함수 테스트
python3 -m http.server 8000   # 서비스 워커 확인용 (file://에서는 안 된다)
node tools/make-icons.mjs     # 아이콘 다시 생성
```

## 문서

- 설계: `docs/superpowers/specs/2026-08-17-meditation-note-design.md`
- 구현 계획: `docs/superpowers/plans/2026-08-18-meditation-note.md`
- 음원 출처: `sounds/CREDITS.md`

## 배포

GitHub Pages, main 브랜치 루트. 푸시하면 올라간다.
`sw.js`를 고칠 때는 `CACHE_NAME`의 버전을 올려야 갱신된다.
```

- [ ] **Step 2: 전체 테스트와 커밋**

Run: `npm test`
Expected: PASS — 21개 테스트 (store 19 + timer 2)

```bash
git add README.md
git commit -m "docs: README 추가"
```

- [ ] **Step 3: GitHub에 올리기**

저장소 이름과 공개 여부는 사용자에게 확인받고 진행한다.

```bash
gh repo create meditation-note --public --source=. --remote=origin --push
gh api -X POST repos/:owner/meditation-note/pages -f source[branch]=main -f source[path]=/
```

배포 주소를 확인한다.

```bash
gh api repos/:owner/meditation-note/pages --jq .html_url
```

- [ ] **Step 4: 아이폰 체크리스트 문서 작성**

`docs/superpowers/plans/2026-08-18-iphone-checklist.md`:

```markdown
# 아이폰 확인 체크리스트

맥 브라우저로는 확인할 수 없는 것들. 배포 주소를 아이폰 사파리에서 열고 홈 화면에 추가한 뒤 확인한다.

- [ ] 홈 화면 아이콘이 크림 바탕에 연둣빛 원으로 뜬다
- [ ] 아이콘으로 열면 사파리 주소창 없이 전체 화면으로 뜬다
- [ ] 시작을 누르면 싱잉볼이 들린다
- [ ] **세션 중 화면이 꺼져도 소리가 이어진다** (제일 중요)
- [ ] 잠금 화면에 재생 정보가 뜬다
- [ ] 화면을 껐다 켜고 탭했을 때 남은 시간이 정확하다
- [ ] 세션 도중 앱을 완전히 닫고 다시 열면 명상 중 화면으로 복귀한다
- [ ] 57초 지점에서 루프 이음새가 들리지 않는다
- [ ] 기분 원(44px)을 눈 반쯤 뜬 상태로 누를 수 있다
- [ ] 쓰기 화면에서 키보드가 자동으로 올라오지 않는다
- [ ] 비행기 모드에서 앱이 열린다
- [ ] 내보내기가 파일 앱으로 저장된다

## 안 되면

| 증상 | 확인할 것 |
|---|---|
| 화면 꺼지면 소리가 멈춘다 | `audio.js`가 Web Audio를 쓰고 있지 않은지. `<audio>` 태그여야 한다 |
| 소리가 아예 안 난다 | `startLoop()`이 `시작` 탭 핸들러 안에서 불리는지 (제스처 밖이면 iOS가 막는다) |
| 남은 시간이 어긋난다 | 남은 시간을 빼나가고 있지 않은지. `endTime - Date.now()`여야 한다 |
| 홈 화면 추가가 앱처럼 안 뜬다 | `manifest.webmanifest`의 `display: standalone`, HTTPS 여부 |
| 오프라인에서 안 열린다 | 서비스 워커 등록 여부, `CACHE_NAME` 버전 |
```

- [ ] **Step 5: 커밋**

```bash
git add docs/superpowers/plans/2026-08-18-iphone-checklist.md
git commit -m "docs: 아이폰 확인 체크리스트 추가"
```

---

## 자체 검토 결과

스펙과 대조해 확인한 사항이다.

**스펙 항목별 담당 작업**

| 스펙 | 작업 |
|---|---|
| 시작 화면 (주간 횟수, 시간 선택, 직접 입력, 마지막 값 기억) | Task 3, 4 |
| 명상 중 (원, 빛, 숫자 없음, 탭하면 2초) | Task 3, 7 |
| 기분 (44px 원 세 개, 건너뛰기) | Task 3, 8 |
| 쓰기 (박스·밑줄 없음, 키보드 자동 안 올림, 빈 저장 허용) | Task 3, 8 |
| 지난 기록 (목록, 상세, 지우기 확인, 내보내기) | Task 3, 9 |
| 화면 전환 규칙, 30초 미만 중단 | Task 7 |
| 시각 언어 전체 | Task 3 (Global Constraints에 값 복사) |
| 소리 (루프, 종, MediaSession, 페이드 없음) | Task 5 |
| 시간 계산 (endTime 기준), wake lock, visibilitychange | Task 6 |
| 진행 중 세션 복구 | Task 10 |
| 데이터 (키, 세션 모양, 3단계 저장 시점) | Task 1, 2, 7, 8 |
| 내보내기 형식과 파일명 | Task 1, 9 |
| 오류 처리 5가지 | Task 2(저장 불가·깨진 JSON), 4(범위), 5·7(오디오 실패), 6(wake lock) |
| 테스트 (순수 함수 5종) | Task 1, 6 — 스펙이 요구한 `formatRemaining`·`weeklyCount`·`progress`·`toExport`·`sanitizeMinutes` 전부 포함 |
| PWA (manifest, 아이콘, sw) | Task 11 |
| 배포 | Task 12 |
| 1차에 만들지 않는 것 | 어느 작업에도 없음 — 의도한 대로다 |

**이름 일관성**: `store.js`가 내보내는 이름을 Task 4·7·8·9·10의 import 목록과 하나씩 맞춰 확인했다. `addSession`(추가) / `patchSession`(갱신) / `removeSession`(삭제)로 통일했고, 진행 중 세션은 `loadActive`/`saveActive`/`clearActive`로 통일했다.

**남아 있는 판단 두 가지** — 구현 중 사용자에게 확인받는다.

1. 직접 입력에 `prompt()`를 썼다(Task 4). 시각 언어와 어울리지 않는 시스템 대화상자다. 1차에는 이대로 두고, 거슬리면 그때 화면 안 입력으로 바꾼다.
2. 저장소 이름을 `meditation-note`로, 공개로 가정했다(Task 12). GitHub Pages는 무료 계정에서 비공개 저장소를 배포하지 못한다.
