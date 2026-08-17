// 계산과 저장을 담당한다. DOM을 절대 건드리지 않는다.

const MOOD_NAMES = { 1: '흐림', 2: '보통', 3: '맑음' };
const DEFAULT_MINUTES = 10;

export function sanitizeMinutes(input) {
  if (input == null) return DEFAULT_MINUTES;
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
