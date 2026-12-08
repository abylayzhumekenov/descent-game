// Minimal headless smoke tests for the simulation core.
// Run with:  node tools/test.mjs

import assert from 'node:assert/strict';
import { levelIndex, starterGraph, LEVELS } from '../js/levels.js';
import { Engine, Oracle, BudgetError, topoSort, validateGraph } from '../js/engine.js';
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
  assert.equal(levelIndex('l3'), 2);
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
