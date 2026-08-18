import {
  sanitizeMinutes, loadLastMinutes, saveLastMinutes,
  loadSessions, weeklyCount, storageAvailable,
  formatRemaining, formatMinutes, formatClock, formatDay,
  makeSession, addSession, saveActive, clearActive, loadActive,
  patchSession, moodName, firstLine,
  toExport, exportFilename, removeSession,
} from './store.js';
import { createTimer, arcOffset, elapsedSec } from './timer.js';
import { startLoop, stopLoop, ringBell } from './audio.js';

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
    // <li>는 기본적으로 키보드/스크린리더에 노출되지 않으므로
    // 역할과 포커스를 직접 부여한다 (시각적 스타일은 그대로 둔다)
    li.setAttribute('role', 'button');
    li.tabIndex = 0;

    const dot = document.createElement('i');
    dot.className = moodDotClass(s.mood);
    dot.setAttribute('aria-hidden', 'true');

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

// 키보드로 항목에 접근했을 때(Enter/Space)도 상세로 이동한다
$('#history-list').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const li = e.target.closest('li[data-id]');
  if (!li) return;
  e.preventDefault();
  showDetail(li.dataset.id);
});

$('#detail-back').addEventListener('click', () => showHistory());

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
  // 클릭 직후 바로 revoke하면 브라우저가 다운로드를 큐에 넣기 전에
  // URL이 무효화될 수 있다. 다음 이벤트 루프 틱으로 미룬다.
  setTimeout(() => URL.revokeObjectURL(url), 0);
});

// ── 명상 중 ────────────────────────────────────────────
const MIN_RECORD_SEC = 30;
const ARC_CIRCUMFERENCE = 376.99;   // 2πr, r=60

const arc = $('#sit-arc');
const glow = $('#sit-glow');
const remainingEl = $('#sit-remaining');
let hideRemainingId = null;

// #audio-warning은 원래 시작 화면에 있다. 하지만 시작 버튼 핸들러도, 아래의 복구 로직도
// 경고 표시 여부를 정한 직후 곧바로 명상 중 화면으로 전환해 버려서, 시작 화면에 그대로
// 두면 화면이 그려질 틈도 없이 사라진다 — 사용자는 소리가 안 나는 이유를 영영 못 본다.
// 실제로 보여야 할 명상 중 화면으로 옮겨 둔다.
document.querySelector('[data-screen="sit"]').insertBefore($('#audio-warning'), $('#quit-btn'));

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

function showMood() {
  const s = state.session;
  $('#mood-meta').textContent = `${formatMinutes(s.actualSec)} · ${formatClock(s.startedAt)}`;
  show('mood');
}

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
  dot.className = name === null ? 'dot dot--sm' : `dot dot--sm dot--${s.mood}`;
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
