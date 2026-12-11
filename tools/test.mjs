// Minimal headless smoke tests for the simulation core.
// Run with:  node tools/test.mjs

import assert from 'node:assert/strict';
import { levelIndex, starterGraph, LEVELS, FULL_BLOCKS } from '../js/levels.js';
import { Engine, Oracle, BudgetError, topoSort, validateGraph, executeGraph } from '../js/engine.js';
import { BLOCKS } from '../js/blocks.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('level ids are unique and indexed', () => {
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  assert.equal(levelIndex('l1'), 0);
  assert.ok(levelIndex('l3') > 0, 'l3 should be indexed');
});

test('oracle memoises within an iteration and charges once', () => {
  const level = LEVELS[0];
  const o = new Oracle(level, 10);
  o.beginIteration();
  const a = o.eval([1, 2]);
  const b = o.eval([1, 2]);
  assert.equal(a, b);
  assert.equal(o.used, 1);
  o.beginIteration();
  o.eval([1, 2]);
  assert.equal(o.used, 2);
});

test('oracle query charges by order and memoises each order separately', () => {
  const level = LEVELS[0];
  const o = new Oracle(level, 20);
  o.beginIteration();
  assert.equal(o.query([1, 2], 0), level.objective.f(1, 2));
  assert.equal(o.used, 1);
  o.query([1, 2], 0);
  assert.equal(o.used, 1);
  assert.deepEqual(o.query([1, 2], 1), level.objective.grad(1, 2));
  assert.equal(o.used, 3);
  o.query([1, 2], 1);
  assert.equal(o.used, 3);
  assert.deepEqual(o.query([1, 2], 2), level.objective.hess(1, 2));
  assert.equal(o.used, 7);
  assert.equal(o.probes.length, 1, 'only order-0 queries are probe points');
});

test('basis vectors and component extraction compose', () => {
  const graph = {
    nodes: [
      { id: 'h', block: 'num_const', params: { v: 2 } },
      { id: 'b', block: 'vec_basis', params: { axis: 1 } },
      { id: 'c', block: 'vec_component', params: { axis: 1 } },
    ],
    edges: [
      { id: 'e1', from: 'h', fromPort: 'v', to: 'b', toPort: 'h' },
      { id: 'e2', from: 'b', fromPort: 'v', to: 'c', toPort: 'v' },
    ],
  };
  const v = executeGraph(graph, {});
  assert.deepEqual(v.b.v, [0, 2]);
  assert.equal(v.c.n, 2);
});

test('sugar: subtraction, negation, min/max and AXPY evaluate correctly', () => {
  const graph = {
    nodes: [
      { id: 'a', block: 'num_const', params: { v: 5 } },
      { id: 'b', block: 'num_const', params: { v: 3 } },
      { id: 'sub', block: 'num_sub', params: {} },
      { id: 'neg', block: 'num_neg', params: {} },
      { id: 'min', block: 'num_min', params: {} },
      { id: 'max', block: 'num_max', params: {} },
      { id: 'y', block: 'vec_const', params: { x: 1, y: 2 } },
      { id: 'x', block: 'vec_const', params: { x: 3, y: 4 } },
      { id: 's', block: 'num_const', params: { v: 2 } },
      { id: 'axpy', block: 'vec_axpy', params: {} },
      { id: 'vsub', block: 'vec_sub', params: {} },
    ],
    edges: [
      { id: 'e1', from: 'a', fromPort: 'v', to: 'sub', toPort: 'a' },
      { id: 'e2', from: 'b', fromPort: 'v', to: 'sub', toPort: 'b' },
      { id: 'e3', from: 'a', fromPort: 'v', to: 'neg', toPort: 'a' },
      { id: 'e4', from: 'a', fromPort: 'v', to: 'min', toPort: 'a' },
      { id: 'e5', from: 'b', fromPort: 'v', to: 'min', toPort: 'b' },
      { id: 'e6', from: 'a', fromPort: 'v', to: 'max', toPort: 'a' },
      { id: 'e7', from: 'b', fromPort: 'v', to: 'max', toPort: 'b' },
      { id: 'e8', from: 's', fromPort: 'v', to: 'axpy', toPort: 's' },
      { id: 'e9', from: 'y', fromPort: 'v', to: 'axpy', toPort: 'y' },
      { id: 'e10', from: 'x', fromPort: 'v', to: 'axpy', toPort: 'x' },
      { id: 'e11', from: 'y', fromPort: 'v', to: 'vsub', toPort: 'a' },
      { id: 'e12', from: 'x', fromPort: 'v', to: 'vsub', toPort: 'b' },
    ],
  };
  const v = executeGraph(graph, {});
  assert.equal(v.sub.v, 2);
  assert.equal(v.neg.v, -5);
  assert.equal(v.min.v, 3);
  assert.equal(v.max.v, 5);
  assert.deepEqual(v.axpy.v, [7, 10]);
  assert.deepEqual(v.vsub.v, [-2, -2]);
});

test('oracle enforces the budget', () => {
  const level = LEVELS[0];
  const o = new Oracle(level, 1);
  o.beginIteration();
  o.eval([1, 1]);
  assert.throws(() => o.eval([2, 2]), BudgetError);
});

test('graph validation catches unconnected inputs', () => {
  const level = LEVELS[0];
  const g = starterGraph(level);
  const sinkEdge = g.edges.find((e) => e.to === 'sink');
  g.edges = g.edges.filter((e) => e !== sinkEdge);
  const problems = validateGraph(g);
  assert.ok(problems.some((p) => p.type === 'sink'));
});

test('topological sort detects cycles', () => {
  const g = {
    nodes: [
      { id: 'a', block: 'vec_add', params: {} },
      { id: 'b', block: 'vec_add', params: {} },
    ],
    edges: [
      { id: 'e1', from: 'a', fromPort: 'v', to: 'b', toPort: 'a' },
      { id: 'e2', from: 'b', fromPort: 'v', to: 'a', toPort: 'a' },
    ],
  };
  assert.match(topoSort(g).error, /cycle/i);
});

test('every starter uses blocks available by its level', () => {
  for (let i = 0; i < LEVELS.length; i++) {
    const level = LEVELS[i];
    const available = new Set();
    for (let j = 0; j <= i; j++) {
      for (const id of LEVELS[j].blocks || []) available.add(id);
    }
    for (const node of starterGraph(level).nodes) {
      const def = BLOCKS[node.block];
      if (!def || def.special || def.managed) continue;
      assert.ok(available.has(node.block), `${level.id}: starter uses unavailable ${node.block}`);
    }
  }
});

test('newBlocks are part of the level palette', () => {
  for (const level of LEVELS) {
    const palette = new Set(level.blocks || []);
    for (const id of level.newBlocks || []) {
      assert.ok(palette.has(id), `${level.id}: NEW ${id} is not in the palette`);
    }
  }
});

test('campaign levels are Essentials-only and Workshop levels use the full library', () => {
  for (const level of LEVELS) {
    const sandbox = !!level.sandbox;
    assert.equal(sandbox, level.chapter === 5, `${level.id}: sandbox flag`);
    if (!sandbox) continue;
    const library = level.libraryBlocks || FULL_BLOCKS;
    for (const id of level.blocks) {
      assert.ok(library.includes(id), `${level.id}: ${id} is not in the sandbox library`);
    }
  }
});

test('every starter graph is valid and executable', () => {
  for (const level of LEVELS) {
    const g = starterGraph(level);
    const problems = validateGraph(g);
    assert.deepEqual(problems, [], `${level.id}: ${JSON.stringify(problems)}`);
    for (const node of g.nodes) {
      assert.ok(BLOCKS[node.block], `${level.id}: unknown block ${node.block}`);
    }
    const eng = new Engine(level, g);
    for (let i = 0; i < 5 && !eng.done; i++) eng.step();
    assert.ok(eng.steps.length > 0, `${level.id} produced no steps`);
  }
});

console.log(`\n${passed} test(s) passed.\n`);
