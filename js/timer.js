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
  // acquireWakeLock은 await 없이 호출되므로(start()가 동기 함수여야 함) 요청이
  // 도착하기 전에 세션이 끝나버릴 수 있다. 두 가지 상태로 그 틈을 관리한다.
  let wakeLockWanted = false; // 지금 이 잠금이 아직 필요한가
  let wakeLockRequestPending = false; // 요청이 이미 진행 중인가(중복 요청 방지)

  async function acquireWakeLock() {
    // 실패해도 그냥 진행한다. 소리는 <audio>라서 화면이 꺼져도 계속 난다.
    if (!('wakeLock' in navigator)) return;
    if (wakeLock || wakeLockRequestPending) return; // 이미 있거나 요청 중이면 중복 요청 안 함
    wakeLockWanted = true;
    wakeLockRequestPending = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      wakeLockRequestPending = false;
      if (!wakeLockWanted) {
        // 요청이 도착하기 전에 세션이 끝났다. 변수에 넣지 말고 바로 반납한다.
        try { lock.release(); } catch { /* 이미 풀렸음 */ }
        return;
      }
      wakeLock = lock;
      wakeLock.addEventListener('release', () => {
        // 그 사이 다른 잠금으로 교체됐을 수 있으니 지금 잠금일 때만 지운다.
        if (wakeLock === lock) wakeLock = null;
      });
    } catch {
      wakeLockRequestPending = false;
    }
  }

  function releaseWakeLock() {
    // 뒤늦게 도착하는 요청이 이걸 보고 스스로 반납하게 한다.
    wakeLockWanted = false;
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
