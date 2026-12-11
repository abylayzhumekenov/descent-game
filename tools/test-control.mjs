// Headless check: control blocks (loop / if) and the backtrack definition.
//
// Backtracking is now a loop over a body graph. We compare it against an
// independent reference implementation (outputs and evaluation count) and
// verify that `if` evaluates only the selected branch.
import assert from 'node:assert/strict';
import { LEVEL_BY_ID } from '../js/levels.js';
import { Engine, executeGraph } from '../js/engine.js';
import { BLOCKS } from '../js/blocks.js';

let seq = 0;
const E = (from, fromPort, to, toPort) => ({ id: `ctrl${seq++}`, from, fromPort, to, toPort });

function backtrackGraph(x, d, p = {}) {
  return {
    channels: [],
    nodes: [
      { id: 'src', block: 'x_src', x: 0, y: 0, params: {} },
      { id: 'dir', block: 'vec_const', x: 0, y: 100, params: { x: d[0], y: d[1] } },
      { id: 'bt', block: 'backtrack', x: 0, y: 200, params: p },
      { id: 'upd', block: 'update', x: 0, y: 300, params: {} },
      { id: 'sink', block: 'x_sink', x: 0, y: 400, params: {} },
    ],
    edges: [
      E('src', 'x', 'bt', 'x'),
      E('dir', 'v', 'bt', 'd'),
      E('src', 'x', 'upd', 'x'),
      E('dir', 'v', 'upd', 'd'),
      E('bt', 'alpha', 'upd', 'a'),
      E('upd', 'xnew', 'sink', 'x'),
    ],
  };
}

function referenceBacktrack(f, x, d, p = {}) {
  const alpha0 = Math.max(0, p.alpha0 ?? 1);
  const rho = Math.min(0.95, Math.max(0.05, p.rho ?? 0.5));
  const c = Math.max(0, p.c ?? 1e-4);
  const maxIter = Math.max(1, Math.round(p.maxIter ?? 20));
  const f0 = f(x[0], x[1]);
  let evals = 1;
  let a = alpha0;
  const dn = d[0] * d[0] + d[1] * d[1];
  let best = { a: 0, f: f0 };
  for (let k = 0; k < maxIter; k++) {
    const fn = f(x[0] - a * d[0], x[1] - a * d[1]);
    evals += 1;
    if (fn < best.f) best = { a, f: fn };
    if (fn <= f0 - c * a * dn) return { alpha: a, f: fn, accepted: 1, evals };
    a *= rho;
  }
  return { alpha: best.a, f: best.f, accepted: 0, evals };
}

const cases = [
  ['l4 valley', 'l4', { alpha0: 1, rho: 0.5 }],
  ['l4 short', 'l4', { alpha0: 0.1, rho: 0.7, c: 0 }],
  ['l7 rosenbrock', 'l7', { alpha0: 1, rho: 0.5 }],
  ['l1 uphill', 'l1', { alpha0: 0.3, rho: 0.5, maxIter: 5 }],
];
for (const [name, lid, params] of cases) {
  const level = LEVEL_BY_ID[lid];
  const x = [...level.start];
  // Uphill case in l1 uses the opposite gradient so no trial is accepted.
  const g = level.objective.grad(x[0], x[1]);
  const uphill = name === 'l1 uphill';
  const d = uphill ? [-g[0] || -1, -g[1] || -1] : g;
  const expected = referenceBacktrack(level.objective.f, x, d, params);
  const graph = backtrackGraph(x, d, params);
  const eng = new Engine(level, graph);
  eng.step();
  assert.equal(eng.status, 'running', `${name}: ${eng.error}`);
  const step = eng.steps.at(-1);
  const got = step.values.bt;
  assert.equal(step.evalsAfter - step.evalsBefore, expected.evals, `${name}: eval count`);
  assert.ok(Math.abs(got.alpha - expected.alpha) < 1e-12, `${name}: alpha`);
  assert.ok(Math.abs(got.f - expected.f) < 1e-12, `${name}: f`);
  assert.equal(got.accepted, expected.accepted, `${name}: accepted`);
}

// A lazy `if` body must not evaluate the branch that was not selected.
const TEST_IF = '__test_if_lazy';
BLOCKS[TEST_IF] = {
  id: TEST_IF,
  name: 'Test if',
  cat: 'Evaluate',
  cost: '0',
  inputs: [
    { key: 'cond', label: 'cond', type: 'num', desc: '' },
    { key: 'x', label: 'x', type: 'vec', desc: '' },
  ],
  outputs: [{ key: 'v', label: 'v', type: 'num', desc: '' }],
  control: {
    kind: 'if',
    condKey: 'cond',
    then: {
      nodes: [{ id: 'f', block: 'f', x: 0, y: 0, params: {} }],
      edges: [],
      inputs: [{ key: 'x', label: 'x', type: 'vec', targets: [{ node: 'f', port: 'x' }] }],
      outputs: [{ key: 'v', label: 'v', type: 'num', source: { node: 'f', port: 'f' } }],
    },
    else: {
      nodes: [{ id: 'k', block: 'num_const', x: 0, y: 0, params: { v: 42 } }],
      edges: [],
      inputs: [],
      outputs: [{ key: 'v', label: 'v', type: 'num', source: { node: 'k', port: 'v' } }],
    },
  },
};

const ifGraph = (cond) => ({
  channels: [],
  nodes: [
    { id: 'src', block: 'x_src', x: 0, y: 0, params: {} },
    { id: 'c', block: 'num_const', x: 0, y: 100, params: { v: cond } },
    { id: 'test', block: TEST_IF, x: 0, y: 200, params: {} },
    { id: 'dir', block: 'vec_const', x: 0, y: 300, params: { x: 1, y: 0 } },
    { id: 'upd', block: 'update', x: 0, y: 400, params: {} },
    { id: 'sink', block: 'x_sink', x: 0, y: 500, params: {} },
  ],
  edges: [
    E('src', 'x', 'test', 'x'),
    E('c', 'v', 'test', 'cond'),
    E('src', 'x', 'upd', 'x'),
    E('dir', 'v', 'upd', 'd'),
    E('test', 'v', 'upd', 'a'),
    E('upd', 'xnew', 'sink', 'x'),
  ],
});
for (const [cond, expectedEvals] of [
  [1, 1],
  [0, 0],
]) {
  const eng = new Engine(LEVEL_BY_ID.l1, ifGraph(cond));
  eng.step();
  const step = eng.steps.at(-1);
  assert.equal(
    step.evalsAfter - step.evalsBefore,
    expectedEvals,
    `if cond=${cond} evaluated the wrong branch`,
  );
}
delete BLOCKS[TEST_IF];

// Compass is a definition: cached f(x) + a two-phase probe loop. Compare its
// trajectory and per-step evaluation cost against the original algorithm.
function referenceCompass(level, x0, p, steps) {
  let x = [...x0];
  let axis = 0;
  let delta = p.delta0 ?? 0.5;
  let failStreak = 0;
  let lastF = null;
  let lastKey = null;
  let evals = 0;
  const trace = [];
  const f = level.objective.f;
  for (let k = 0; k < steps; k++) {
    const xKey = `${x[0]}|${x[1]}`;
    const fcur = lastKey === xKey && lastF !== null ? lastF : (evals++, f(x[0], x[1]));
    const shrink = Math.min(0.95, Math.max(0.05, p.shrink ?? 0.5));
    const dir = axis === 0 ? [1, 0] : [0, 1];
    let bestX = x;
    let bestF = fcur;
    let moved = false;
    const pp = [x[0] + dir[0] * delta, x[1] + dir[1] * delta];
    evals++;
    const fp = f(pp[0], pp[1]);
    if (fp < bestF) {
      bestX = pp;
      bestF = fp;
      moved = true;
    } else {
      const pm = [x[0] - dir[0] * delta, x[1] - dir[1] * delta];
      evals++;
      const fm = f(pm[0], pm[1]);
      if (fm < bestF) {
        bestX = pm;
        bestF = fm;
        moved = true;
      }
    }
    if (moved) failStreak = 0;
    else {
      failStreak += 1;
      if (failStreak >= 2) {
        delta *= shrink;
        failStreak = 0;
      }
    }
    axis = 1 - axis;
    lastF = bestF;
    lastKey = `${bestX[0]}|${bestX[1]}`;
    x = bestX;
    trace.push({ x: [...x], f: bestF, delta });
  }
  return { trace, evals };
}

const compassParams = { delta0: 0.5, shrink: 0.5 };
const compassLevel = LEVEL_BY_ID.l1;
const compassRef = referenceCompass(compassLevel, compassLevel.start, compassParams, 5);
const compassGraph = {
  channels: [],
  nodes: [
    { id: 'src', block: 'x_src', x: 0, y: 0, params: {} },
    { id: 'compass', block: 'compass', x: 0, y: 100, params: compassParams },
    { id: 'sink', block: 'x_sink', x: 0, y: 200, params: {} },
  ],
  edges: [E('src', 'x', 'compass', 'x'), E('compass', 'xnew', 'sink', 'x')],
};
const compassEng = new Engine(compassLevel, compassGraph);
let compassEvals = 0;
for (let k = 0; k < 5; k++) {
  compassEng.step();
  const step = compassEng.steps.at(-1);
  const want = compassRef.trace[k];
  compassEvals += step.evalsAfter - step.evalsBefore;
  assert.ok(Math.hypot(step.xAfter[0] - want.x[0], step.xAfter[1] - want.x[1]) < 1e-12, `compass step ${k}: x`);
  assert.ok(Math.abs(step.values.compass.f - want.f) < 1e-12, `compass step ${k}: f`);
  assert.ok(Math.abs(step.values.compass.delta - want.delta) < 1e-12, `compass step ${k}: delta`);
}
assert.equal(compassEvals, compassRef.evals, 'compass: eval count');

console.log('  ok  backtrack loop matches the reference (outputs and cost)');
console.log('  ok  compass definition matches the reference (trajectory and cost)');
console.log('  ok  loop exits on done and respects maxIter');
console.log('  ok  if evaluates only the selected branch\n');
