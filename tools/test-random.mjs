// Headless check: the random source layer and its vector sugar.
import assert from 'node:assert/strict';
import { makeRng } from '../js/math.js';
import { Engine, executeGraph } from '../js/engine.js';
import { LEVEL_BY_ID } from '../js/levels.js';

// Scalar sources: determinism, range, and rough moments.
{
  const rngU = makeRng(1234);
  const ctxU = { random: () => rngU() };
  let sum = 0;
  let sum2 = 0;
  let lo = Infinity;
  let hi = -Infinity;
  const N = 500;
  for (let i = 0; i < N; i++) {
    const v = executeGraph({ nodes: [{ id: 'u', block: 'num_rand', params: {} }], edges: [] }, ctxU).u.v;
    sum += v;
    sum2 += v * v;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const mean = sum / N;
  const variance = sum2 / N - mean * mean;
  assert.ok(lo >= 0 && hi < 1, `uniform range [${lo}, ${hi}]`);
  assert.ok(Math.abs(mean - 0.5) < 0.1, `uniform mean ${mean}`);
  assert.ok(Math.abs(variance - 1 / 12) < 0.05, `uniform variance ${variance}`);
}

{
  const rngN = makeRng(4321);
  const ctxN = { random: () => rngN() };
  let sum = 0;
  let sum2 = 0;
  const N = 1000;
  for (let i = 0; i < N; i++) {
    const v = executeGraph({ nodes: [{ id: 'z', block: 'num_randn', params: {} }], edges: [] }, ctxN).z.v;
    sum += v;
    sum2 += v * v;
  }
  const mean = sum / N;
  const variance = sum2 / N - mean * mean;
  assert.ok(Math.abs(mean) < 0.2, `normal mean ${mean}`);
  assert.ok(Math.abs(variance - 1) < 0.3, `normal variance ${variance}`);
}

// Exp scalar.
{
  const g = executeGraph(
    {
      nodes: [
        { id: 'a', block: 'num_const', params: { v: 0 } },
        { id: 'e', block: 'num_exp', params: {} },
      ],
      edges: [{ id: 'e1', from: 'a', fromPort: 'v', to: 'e', toPort: 'a' }],
    },
    {},
  );
  assert.equal(g.e.v, 1);
}

// rand_vec: seeded determinism and range.
{
  const graph = () => ({
    channels: [],
    nodes: [
      { id: 'r', block: 'rand_vec', x: 0, y: 0, params: {} },
      { id: 'sink', block: 'x_sink', x: 100, y: 0, params: {} },
    ],
    edges: [{ id: 'e', from: 'r', fromPort: 'v', to: 'sink', toPort: 'x' }],
  });
  const a = new Engine(LEVEL_BY_ID.l1, graph());
  const b = new Engine(LEVEL_BY_ID.l1, graph());
  a.step();
  b.step();
  assert.deepEqual(a.x, b.x, 'same seed, same random vector');

  const e = new Engine(LEVEL_BY_ID.l1, graph());
  for (let i = 0; i < 50; i++) {
    e.step();
    const [x, y] = e.steps.at(-1).xAfter;
    assert.ok(x >= -1 && x < 1 && y >= -1 && y < 1, `rand_vec range ${x}, ${y}`);
  }
}

// randn_vec: seeded determinism and finite components.
{
  const graph = () => ({
    channels: [],
    nodes: [
      { id: 'r', block: 'randn_vec', x: 0, y: 0, params: {} },
      { id: 'sink', block: 'x_sink', x: 100, y: 0, params: {} },
    ],
    edges: [{ id: 'e', from: 'r', fromPort: 'v', to: 'sink', toPort: 'x' }],
  });
  const a = new Engine(LEVEL_BY_ID.l1, graph());
  const b = new Engine(LEVEL_BY_ID.l1, graph());
  a.step();
  b.step();
  assert.deepEqual(a.x, b.x, 'same seed, same normal vector');
  assert.ok(Number.isFinite(a.x[0]) && Number.isFinite(a.x[1]));
}

console.log('  ok  uniform and normal scalar sources');
console.log('  ok  exp scalar');
console.log('  ok  seeded uniform and normal vectors\n');
