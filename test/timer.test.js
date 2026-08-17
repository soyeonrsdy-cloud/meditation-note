import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsedSec, arcOffset, createTimer } from '../js/timer.js';

test('elapsedSec: 초 단위로 내림, 음수는 0', () => {
  assert.equal(elapsedSec(1000, 1000), 0);
  assert.equal(elapsedSec(1000, 1999), 0);
  assert.equal(elapsedSec(1000, 2000), 1);
  assert.equal(elapsedSec(0, 720000), 720);
  assert.equal(elapsedSec(5000, 1000), 0);
});

test('arcOffset: 진행률 0이면 원이 비고 1이면 다 찬다', () => {
  const c = 376.99;
  assert.equal(arcOffset(0, c), c);
  assert.equal(arcOffset(1, c), 0);
  assert.equal(Math.round(arcOffset(0.5, c) * 100) / 100, 188.5);
});

// ── wake lock 회귀 테스트 ────────────────────────────────
// acquireWakeLock()은 await 없이 호출된다(start()가 동기 함수여야 하므로).
// 그 비동기 틈에 세션이 먼저 끝나버리면 뒤늦게 도착한 잠금이 아무도 모르게
// 남아 화면이 계속 켜져 있는 버그가 있었다. 가짜 전역으로 그 틈을 재현한다.

// Node는 navigator를 getter만 있는 전역으로 미리 심어두므로 평범한 대입(=)이
// "getter만 있다"는 TypeError로 실패한다. defineProperty로 덮어쓰고, 원래
// 디스크립터를 그대로 복원해야 다른 테스트를 오염시키지 않는다.
function setGlobal(name, value) {
  Object.defineProperty(globalThis, name, {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}

function withFakeGlobals(setup, fn) {
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  const state = setup();
  setGlobal('document', state.document);
  setGlobal('navigator', state.navigator);

  return (async () => {
    try {
      await fn(state);
    } finally {
      if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor);
      else delete globalThis.document;
      if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
      else delete globalThis.navigator;
    }
  })();
}

test('wakeLock: 요청이 진행 중일 때 세션이 먼저 끝나면 뒤늦게 도착한 잠금은 즉시 반납된다', async () => {
  await withFakeGlobals(
    () => {
      let resolveRequest;
      let released = false;
      let requestCount = 0;
      return {
        document: { addEventListener() {}, visibilityState: 'visible' },
        navigator: {
          wakeLock: {
            request() {
              requestCount += 1;
              return new Promise((resolve) => {
                resolveRequest = () => resolve({
                  release() { released = true; return Promise.resolve(); },
                  addEventListener() {},
                });
              });
            },
          },
        },
        get resolveRequest() { return resolveRequest; },
        get released() { return released; },
        get requestCount() { return requestCount; },
      };
    },
    async (state) => {
      const timer = createTimer({ onTick() {}, onEnd() {} });

      // 이미 지난 시각으로 재개 → tick()이 동기적으로 finish(true)를 부른다.
      // 이 시점에 wakeLock 요청은 아직 도착 전이다.
      timer.start({ minutes: 10, startedAt: Date.now() - 11 * 60 * 1000 });

      assert.equal(state.requestCount, 1, '요청은 나갔어야 한다');
      assert.equal(timer.isRunning(), false, '세션은 이미 끝나 있어야 한다');
      assert.equal(state.released, false, '요청이 아직 도착하지 않았으니 해제도 아직이다');

      // 뒤늦게 요청이 resolve된다.
      state.resolveRequest();
      await Promise.resolve();
      await Promise.resolve();

      assert.equal(state.released, true, '뒤늦게 도착한 잠금은 아무도 안 쓰므로 즉시 반납되어야 한다');
    },
  );
});

test('wakeLock: 요청이 진행 중일 때 다시 부르면 중복 요청을 내지 않는다', async () => {
  await withFakeGlobals(
    () => {
      let visibilityHandler = () => {};
      let requestCount = 0;
      return {
        document: {
          addEventListener(event, handler) {
            if (event === 'visibilitychange') visibilityHandler = handler;
          },
          visibilityState: 'visible',
        },
        navigator: {
          wakeLock: {
            request() {
              requestCount += 1;
              // 절대 resolve하지 않는다 - 요청이 계속 진행 중인 상태를 유지한다.
              return new Promise(() => {});
            },
          },
        },
        get visibilityHandler() { return visibilityHandler; },
        get requestCount() { return requestCount; },
      };
    },
    async (state) => {
      const timer = createTimer({ onTick() {}, onEnd() {} });
      try {
        timer.start({ minutes: 10 }); // 아직 안 끝난 세션 → wakeLock 요청 1회 발생, pending 유지
        assert.equal(state.requestCount, 1);

        // visibilitychange가 같은 틈에 다시 발생해도 중복 요청을 내면 안 된다.
        state.visibilityHandler();
        state.visibilityHandler();

        assert.equal(state.requestCount, 1, '진행 중인 요청이 있으면 다시 요청하지 않아야 한다');
      } finally {
        timer.stop();
      }
    },
  );
});
