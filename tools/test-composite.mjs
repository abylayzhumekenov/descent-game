// Headless check: composite templates are the single source of truth.
//
// For every block that declares a `composite` template we verify:
//   1. the expansion is a valid graph with known blocks and ports;
//   2. expanding it in a real starter solver changes neither the evaluation
//      count nor the trajectory (the engine executes the template directly);
// and we check the decaying step is a genuine state recurrence.
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_BY_ID, starterGraph } from '../js/levels.js';
import { Engine, validateGraph } from '../js/engine.js';
import { BLOCKS } from '../js/blocks.js';
import { buildDecomposition, decomposeNodeInGraph } from '../js/decompose.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const composites = Object.values(BLOCKS).filter((b) => b.composite);

// 1. Every template expands into a valid, fully wired graph.
for (const def of composites) {
  const node = { id: `probe_${def.id}`, block: def.id, x: 0, y: 0, params: {} };
  const out = buildDecomposition(node, { channels: [] });
  assert.ok(out && out.nodes.length, `${def.id}: no expansion`);
  for (const n of out.nodes) assert.ok(BLOCKS[n.block], `${def.id}: unknown block ${n.block}`);
  for (const e of out.edges) {
    const from = out.nodes.find((n) => n.id === e.from);
    const to = out.nodes.find((n) => n.id === e.to);
    assert.ok(from && to, `${def.id}: dangling edge ${e.from}->${e.to}`);
    assert.ok((BLOCKS[from.block].outputs || []).some((p) => p.key === e.fromPort), `${def.id}: bad source port`);
    assert.ok((BLOCKS[to.block].inputs || []).some((p) => p.key === e.toPort), `${def.id}: bad target port`);
  }
}

// 2. Expanding any composite in a starter solver preserves cost and trajectory.
const run = (level, graph) => {
  const eng = new Engine(level, graph);
  eng.runAll();
  return eng.result();
};

let checked = 0;
let stochasticSkipped = 0;
for (const level of LEVELS) {
  const base = starterGraph(level);
  const nodes = base.nodes.filter((n) => BLOCKS[n.block]?.composite);
  if (!nodes.length) continue;
  const stochastic = base.nodes.some((n) =>
    ['rand_vec', 'randn_vec', 'num_rand', 'num_randn'].includes(n.block),
  );
  const ref = run(level, clone(base));
  for (const node of nodes) {
    const graph = clone(base);
    const expanded = decomposeNodeInGraph(graph, node.id);
    assert.ok(expanded, `${level.id}: ${node.block} did not decompose`);
    assert.deepEqual(validateGraph(graph), [], `${level.id}: decomposed ${node.block} is invalid`);
    if (stochastic) {
      // Random draw order can change when a random composite is inlined; the
      // decomposition is still structurally valid.
      stochasticSkipped += 1;
      continue;
    }
    const got = run(level, graph);
    assert.equal(got.status, ref.status, `${level.id} ${node.block}: status`);
    assert.equal(got.evals, ref.evals, `${level.id} ${node.block}: eval cost changed`);
    assert.ok(
      Math.abs(got.finalF - ref.finalF) < 1e-9,
      `${level.id} ${node.block}: trajectory changed (${got.finalF} vs ${ref.finalF})`,
    );
    checked += 1;
  }
}
assert.ok(checked >= 6, `expected to exercise composite decompositions, got ${checked}`);

// 3. Decaying step is state, not a function of the iteration counter.
//    Build a solver where x' = x - alpha, alpha_0 = 0.5, gamma = 0.5.
const level = {
  ...LEVEL_BY_ID.l1,
  start: [0, 0],
  target: -1,
  budget: 100,
  maxIters: 3,
};
const decayGraph = () => ({
  channels: [],
  nodes: [
    { id: 'src', block: 'x_src', x: 0, y: 0, params: {} },
    { id: 'dir', block: 'vec_const', x: 0, y: 100, params: { x: 1, y: 0 } },
    { id: 'alpha', block: 'step_decay', x: 0, y: 200, params: { alpha0: 0.5, gamma: 0.5 } },
    { id: 'upd', block: 'update', x: 200, y: 0, params: {} },
    { id: 'sink', block: 'x_sink', x: 400, y: 0, params: {} },
  ],
  edges: [
    { id: 'e1', from: 'src', fromPort: 'x', to: 'upd', toPort: 'x' },
    { id: 'e2', from: 'dir', fromPort: 'v', to: 'upd', toPort: 'd' },
    { id: 'e3', from: 'alpha', fromPort: 'alpha', to: 'upd', toPort: 'a' },
    { id: 'e4', from: 'upd', fromPort: 'xnew', to: 'sink', toPort: 'x' },
  ],
});
const alphas = (graph) => {
  const eng = new Engine(level, graph);
  const out = [];
  for (let i = 0; i < 3; i++) {
    eng.step();
    const s = eng.steps.at(-1);
    out.push(s.xBefore[0] - s.xAfter[0]);
  }
  return out;
};
const native = alphas(decayGraph());
assert.deepEqual(native, [0.5, 0.25, 0.125]);
const expandedGraph = decayGraph();
decomposeNodeInGraph(expandedGraph, 'alpha');
assert.deepEqual(alphas(expandedGraph), native);

// 4. An analytic gradient is one order-1 evaluation, not a finite-difference
//    stencil. It costs 2 evals and decomposes to a single eval primitive.
const analyticLevel = LEVEL_BY_ID.l8;
const analyticGraph = () => ({
  channels: [],
  nodes: [
    { id: 'src', block: 'x_src', x: 0, y: 0, params: {} },
    { id: 'ga', block: 'grad_analytic', x: 0, y: 100, params: {} },
    { id: 'sink', block: 'x_sink', x: 0, y: 200, params: {} },
  ],
  edges: [
    { id: 'a1', from: 'src', fromPort: 'x', to: 'ga', toPort: 'x' },
    { id: 'a2', from: 'ga', fromPort: 'g', to: 'sink', toPort: 'x' },
  ],
});
const analyticStep = (graph) => {
  const eng = new Engine(analyticLevel, graph);
  eng.step();
  return eng.steps.at(-1);
};
const exact = analyticLevel.objective.grad(...analyticLevel.start);
const plain = analyticStep(analyticGraph());
assert.equal(plain.evalsAfter - plain.evalsBefore, 2);
assert.ok(Math.hypot(plain.xAfter[0] - exact[0], plain.xAfter[1] - exact[1]) < 1e-12);

const expandedAnalytic = analyticGraph();
decomposeNodeInGraph(expandedAnalytic, 'ga');
const split = analyticStep(expandedAnalytic);
assert.equal(split.evalsAfter - split.evalsBefore, 2);
assert.deepEqual(split.xAfter, plain.xAfter);

console.log(`  ok  ${composites.length} composite templates`);
console.log(`  ok  ${checked} in-solver expansions cost-identical`);
if (stochasticSkipped) console.log(`  ok  ${stochasticSkipped} stochastic expansions validated structurally`);
console.log('  ok  decaying step is a state recurrence');
console.log('  ok  analytic gradient is one order-1 evaluation\n');
