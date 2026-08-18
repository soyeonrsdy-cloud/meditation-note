// 계산과 저장을 담당한다. DOM을 절대 건드리지 않는다.

const MOOD_NAMES = { 1: '흐림', 2: '보통', 3: '맑음' };
const DEFAULT_MINUTES = 10;

export function sanitizeMinutes(input) {
  if (input == null) return DEFAULT_MINUTES;
  // 빈 문자열이나 공백만 있는 문자열은 "해석할 수 없는 입력"
  if (typeof input === 'string' && input.trim() === '') return DEFAULT_MINUTES;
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

// ── 저장 ───────────────────────────────────────────────
// localStorage를 쓸 수 없으면(프라이빗 모드, node) 메모리로 조용히 넘어간다.
// 기록이 남지 않는 것보다 앱이 죽는 것이 나쁘다.

const SESSIONS_KEY = 'meditation.sessions.v1';
const ACTIVE_KEY = 'meditation.active.v1';
const BROKEN_KEY = 'meditation.sessions.broken';
const LAST_MINUTES_KEY = 'meditation.lastMinutes.v1';

const memory = new Map();
let usingMemory = false;
let localStorageChecked = false;

function backend() {
  if (usingMemory) return null;
  if (localStorageChecked) return localStorage;
  try {
    if (typeof localStorage === 'undefined') throw new Error('localStorage 없음');
    const probe = '__meditation_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    localStorageChecked = true;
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
  localStorageChecked = false;
}

export function writeRawForTest(key, value) {
  write(key, value);
}

export function readRawForTest(key) {
  return read(key);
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
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    drop(ACTIVE_KEY);
    return null;
  }
  // 형태가 깨진 값은(직접 localStorage를 건드리지 않는 한 나오지 않지만)
  // makeSession()에서 RangeError를 던지거나 NaN이 번지게 하므로 여기서 걸러낸다.
  if (
    !parsed || typeof parsed !== 'object'
    || !Number.isFinite(parsed.startedAt)
    || !Number.isFinite(parsed.plannedSec) || parsed.plannedSec <= 0
    || !Number.isFinite(parsed.endTime)
  ) {
    drop(ACTIVE_KEY);
    return null;
  }
  return parsed;
}

export function saveActive(active) {
  write(ACTIVE_KEY, JSON.stringify(active));
}

export function clearActive() {
  drop(ACTIVE_KEY);
}

// 앱이 배경에서 죽었다가 한참 뒤에 다시 열리면, 진행 중이던 세션의 endTime이
// 이미 지나 있어도 실제로 그만큼 앉아 있었다는 근거가 없다. 유예 시간(1시간)을
// 넘겨서 끝난 활성 세션은 "끝까지 했다"고 기록하지 않고 그냥 버린다.
const ACTIVE_STALE_GRACE_MS = 60 * 60 * 1000; // 1시간

export function isActiveStale(active, now) {
  if (!active) return true;
  return now - active.endTime > ACTIVE_STALE_GRACE_MS;
}

export function loadLastMinutes() {
  const raw = read(LAST_MINUTES_KEY);
  return sanitizeMinutes(raw);
}

export function saveLastMinutes(minutes) {
  write(LAST_MINUTES_KEY, String(sanitizeMinutes(minutes)));
}
