import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng, int, poisson, weightedPick } from '../src/random.ts';

test('same seed gives the same sequence', () => {
  const a = createRng(7);
  const b = createRng(7);
  assert.deepEqual(Array.from({ length: 5 }, a), Array.from({ length: 5 }, b));
});

test('int stays within inclusive bounds', () => {
  const rng = createRng(1);
  for (let i = 0; i < 1000; i += 1) {
    const value = int(rng, 3, 5);
    assert.ok(value >= 3 && value <= 5);
  }
});

test('weightedPick never picks a zero-weight item', () => {
  const rng = createRng(2);
  for (let i = 0; i < 500; i += 1) {
    assert.notEqual(weightedPick(rng, ['a', 'b', 'c'], (x) => (x === 'b' ? 0 : 1)), 'b');
  }
});

test('poisson mean is close to the requested mean', () => {
  const rng = createRng(3);
  const n = 20000;
  let total = 0;
  for (let i = 0; i < n; i += 1) total += poisson(rng, 1.5);
  assert.ok(Math.abs(total / n - 1.5) < 0.05);
});
