import {
  sanitizeMinutes, loadLastMinutes, saveLastMinutes,
  loadSessions, weeklyCount, storageAvailable,
  formatRemaining, formatMinutes, formatClock,
  makeSession, addSession, saveActive, clearActive,
  patchSession, moodName,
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

// ── 지난 기록 (Task 9에서 채운다) ──────────────────────
function showHistory() {
  $('#storage-warning').hidden = storageAvailable();
  show('history');
}

$('#detail-back').addEventListener('click', () => showHistory());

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
  // .dot이 display:block을 가지고 있어 hidden 속성만으로는 실제로 감춰지지 않는다
  // (일반 author 규칙이 UA의 [hidden] 규칙을 이긴다). 인라인 style로 확실히 없앤다.
  dot.style.display = name === null ? 'none' : '';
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
refreshHome();
show('home');

export { show, state, refreshHome, showHistory, beginSession };
