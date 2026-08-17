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
