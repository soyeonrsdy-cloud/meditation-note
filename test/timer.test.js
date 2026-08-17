import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsedSec, arcOffset } from '../js/timer.js';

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
