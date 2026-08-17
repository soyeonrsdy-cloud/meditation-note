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
