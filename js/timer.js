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
