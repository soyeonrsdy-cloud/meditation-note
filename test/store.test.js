import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeMinutes, formatRemaining, progress, startOfWeek, weeklyCount,
  toExport, exportFilename, moodName, formatMinutes, formatClock,
  formatDay, firstLine, makeSession,
  storageAvailable, loadSessions, addSession, patchSession, removeSession,
  loadActive, saveActive, clearActive, loadLastMinutes, saveLastMinutes,
  resetForTest, writeRawForTest, readRawForTest, isActiveStale,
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
  assert.equal(sanitizeMinutes(''), 10);
  assert.equal(sanitizeMinutes('   '), 10);
  assert.equal(sanitizeMinutes('0'), 1);
  assert.equal(sanitizeMinutes(0), 1);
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

test('저장: 깨진 세션 JSON은 원본을 지우지 않고 백업된다 - 깨진 문자열', () => {
  resetForTest();
  // 깨진 JSON 문자열을 직접 저장
  writeRawForTest('meditation.sessions.v1', '{이건 JSON이 아님');

  // loadSessions()는 빈 배열을 반환해야 함
  const result = loadSessions();
  assert.deepEqual(result, []);

  // 원본은 meditation.sessions.broken에 보존돼야 함
  const backup = readRawForTest('meditation.sessions.broken');
  assert.equal(backup, '{이건 JSON이 아님');
});

test('저장: 깨진 세션 JSON은 원본을 지우지 않고 백업된다 - 배열이 아닌 JSON', () => {
  resetForTest();
  // 배열이 아닌 올바른 JSON을 저장
  writeRawForTest('meditation.sessions.v1', '{"a":1}');

  // loadSessions()는 빈 배열을 반환해야 함
  const result = loadSessions();
  assert.deepEqual(result, []);

  // 원본은 meditation.sessions.broken에 보존돼야 함
  const backup = readRawForTest('meditation.sessions.broken');
  assert.equal(backup, '{"a":1}');
});

test('저장: 깨진 세션 백업 이후 정상 동작', () => {
  resetForTest();
  // 깨진 데이터를 저장하고 복구
  writeRawForTest('meditation.sessions.v1', '{broken');
  assert.deepEqual(loadSessions(), []);
  assert.equal(readRawForTest('meditation.sessions.broken'), '{broken');

  // 새 세션을 추가하면 정상 동작해야 함
  const session = makeSession({ startedAt: 5000, plannedSec: 600, actualSec: 600, completed: true });
  addSession(session);
  const list = loadSessions();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, session.id);

  // loadSessions()를 다시 호출해도 빈 배열이 아닌 저장된 세션을 돌려줘야 함
  const list2 = loadSessions();
  assert.equal(list2.length, 1);
});

test('저장: 깨진 진행 중 세션은 조용히 버려진다', () => {
  resetForTest();
  // 깨진 JSON을 진행 중 세션 키에 저장
  writeRawForTest('meditation.active.v1', '{not valid json');

  // loadActive()는 null을 반환해야 함
  const result = loadActive();
  assert.equal(result, null);

  // 키는 완전히 제거돼야 함
  const keyValue = readRawForTest('meditation.active.v1');
  assert.equal(keyValue, null);
});

test('저장: 진행 중 세션 - 정상 객체는 그대로 돌아온다', () => {
  resetForTest();
  const active = { startedAt: 100, plannedSec: 600, endTime: 600100 };
  saveActive(active);
  assert.deepEqual(loadActive(), active);
});

test('저장: 진행 중 세션 - startedAt이 없으면 null이고 키가 지워진다', () => {
  resetForTest();
  writeRawForTest('meditation.active.v1', JSON.stringify({ plannedSec: 600, endTime: 600100 }));
  assert.equal(loadActive(), null);
  assert.equal(readRawForTest('meditation.active.v1'), null);
});

test('저장: 진행 중 세션 - plannedSec이 없으면 null', () => {
  resetForTest();
  writeRawForTest('meditation.active.v1', JSON.stringify({ startedAt: 100, endTime: 600100 }));
  assert.equal(loadActive(), null);
  assert.equal(readRawForTest('meditation.active.v1'), null);
});

test('저장: 진행 중 세션 - plannedSec이 0이면 null', () => {
  resetForTest();
  writeRawForTest('meditation.active.v1', JSON.stringify({ startedAt: 100, plannedSec: 0, endTime: 600100 }));
  assert.equal(loadActive(), null);
});

test('저장: 진행 중 세션 - plannedSec이 문자열이면 null', () => {
  resetForTest();
  writeRawForTest('meditation.active.v1', JSON.stringify({ startedAt: 100, plannedSec: '600', endTime: 600100 }));
  assert.equal(loadActive(), null);
});

test('저장: 진행 중 세션 - endTime이 없으면 null', () => {
  resetForTest();
  writeRawForTest('meditation.active.v1', JSON.stringify({ startedAt: 100, plannedSec: 600 }));
  assert.equal(loadActive(), null);
});

test('저장: 진행 중 세션 - 파싱 불가한 문자열은 기존처럼 null', () => {
  resetForTest();
  writeRawForTest('meditation.active.v1', '{not valid json');
  assert.equal(loadActive(), null);
  assert.equal(readRawForTest('meditation.active.v1'), null);
});

test('isActiveStale: 유예 1시간을 넘겼는지로 판정한다', () => {
  const now = new Date(2026, 7, 18, 19, 0).getTime();

  assert.equal(isActiveStale({ endTime: now + 60000 }, now), false, 'endTime이 아직 미래');
  assert.equal(isActiveStale({ endTime: now - 60000 }, now), false, 'endTime이 1분 전');
  assert.equal(isActiveStale({ endTime: now - 59 * 60000 }, now), false, 'endTime이 59분 전');
  assert.equal(isActiveStale({ endTime: now - 61 * 60000 }, now), true, 'endTime이 61분 전');
  assert.equal(isActiveStale(null, now), true, 'active가 null');
});

test('저장: localStorage가 있으면 실제로 거기에 쓴다', () => {
  const originalLocalStorage = globalThis.localStorage;
  const m = new Map();

  try {
    // 가짜 localStorage 심기
    globalThis.localStorage = {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k),
    };

    resetForTest();

    // 1. storageAvailable()이 true인지 확인 (메모리 폴백이 아니라 진짜 경로)
    assert.equal(storageAvailable(), true, 'localStorage를 사용해야 한다');

    // 2. 세션 추가 후 Map 안에 meditation.sessions.v1 키 확인
    const session = makeSession({ startedAt: 5000, plannedSec: 600, actualSec: 600, completed: true });
    addSession(session);

    assert.ok(m.has('meditation.sessions.v1'), 'Map에 세션 키가 있어야 한다');
    const sessionsJson = m.get('meditation.sessions.v1');
    const parsedSessions = JSON.parse(sessionsJson);
    assert.equal(parsedSessions.length, 1);
    assert.equal(parsedSessions[0].id, session.id);

    // 3. saveLastMinutes(15) 후 Map 안에 meditation.lastMinutes.v1이 '15'인지
    saveLastMinutes(15);
    assert.ok(m.has('meditation.lastMinutes.v1'), 'Map에 lastMinutes 키가 있어야 한다');
    assert.equal(m.get('meditation.lastMinutes.v1'), '15');

    // 4. saveActive 후 clearActive를 부르면 Map에서 meditation.active.v1이 사라지는지
    const activeData = { startedAt: 100, plannedSec: 600, endTime: 600100 };
    saveActive(activeData);
    assert.ok(m.has('meditation.active.v1'), 'Map에 active 키가 있어야 한다');

    clearActive();
    assert.ok(!m.has('meditation.active.v1'), 'Map에서 active 키가 제거돼야 한다');

    // 5. 프로브 키가 남아 있지 않은지 확인
    assert.ok(!m.has('__meditation_probe__'), '프로브 키가 남아 있으면 안 된다');
  } finally {
    // 뒷정리: 기존 localStorage 복원
    if (originalLocalStorage !== undefined) {
      globalThis.localStorage = originalLocalStorage;
    } else {
      delete globalThis.localStorage;
    }
    resetForTest();
  }
});
