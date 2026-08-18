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
  // 도착하기 전에 세션이 끝나버릴 수 있다. 단순히 "요청 중인가/필요한가" 플래그만으로는
  // 그 요청이 어느 세션의 것인지 구분하지 못한다 — 세션 A의 요청이 진행 중일 때 세션이
  // 끝나고 곧바로 세션 B가 시작되면, B의 요청이 "이미 진행 중"으로 오인되어 막히고
  // B는 잠금을 영영 얻지 못한다. 그래서 세대(generation) 번호로 요청의 신원을 구분한다.
  let wakeLockGeneration = 0; // 세션이 끝날 때마다 올라간다. 이전 세대의 요청은 모두 낡은 것.
  let wakeLockRequestGeneration = -1; // 지금 진행 중인 요청이 속한 세대(중복 요청 방지용)

  async function acquireWakeLock() {
    // 실패해도 그냥 진행한다. 소리는 <audio>라서 화면이 꺼져도 계속 난다.
    if (!('wakeLock' in navigator)) return;
    // 이미 잠금이 있거나, 현재 세대의 요청이 이미 진행 중이면 중복 요청 안 함.
    // (낡은 세대의 요청이 남아 있어도 현재 세대 요청은 막지 않는다.)
    if (wakeLock || wakeLockRequestGeneration === wakeLockGeneration) return;
    const myGeneration = wakeLockGeneration;
    wakeLockRequestGeneration = myGeneration;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (wakeLockRequestGeneration === myGeneration) wakeLockRequestGeneration = -1;
      if (myGeneration !== wakeLockGeneration) {
        // 요청이 도착하기 전에 세션이 끝나고 세대가 바뀌었다. 낡은 요청이므로
        // 변수에 넣지 말고 바로 반납한다. release()는 프로미스를 반환하므로
        // 감싸서 거부를 흡수한다(실패해도 무시).
        Promise.resolve(lock.release()).catch(() => {});
        return;
      }
      wakeLock = lock;
      wakeLock.addEventListener('release', () => {
        // 그 사이 다른 잠금으로 교체됐을 수 있으니 지금 잠금일 때만 지운다.
        if (wakeLock === lock) wakeLock = null;
      });
    } catch {
      if (wakeLockRequestGeneration === myGeneration) wakeLockRequestGeneration = -1;
    }
  }

  function releaseWakeLock() {
    // 세대를 올려 이전 세대의 요청(뒤늦게 도착하든 아니든)을 모두 낡은 것으로 만든다.
    wakeLockGeneration += 1;
    const lock = wakeLock;
    wakeLock = null;
    if (lock) Promise.resolve(lock.release()).catch(() => { /* 이미 풀렸음 */ });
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
