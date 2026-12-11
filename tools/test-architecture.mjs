// Architecture checks: the layers stay separable and content stays data-only.
import assert from 'node:assert/strict';
import {
  LEVELS,
  LEVEL_BY_ID,
  BASE_BLOCKS,
  EXTRA_PRIMITIVES,
  SANDBOX_ESSENTIALS,
  FULL_BLOCKS,
  starterGraph,
} from '../js/levels.js';
import { BLOCKS } from '../js/blocks.js';
import { Engine, runDefinition } from '../js/engine.js';
import { levelUnlocked, starsFor, showsStars, modeOf } from '../js/rules.js';
import { instantiateLevel } from '../js/variants.js';

// Every non-internal, non-plumbing block is in the derived full library, and
// nothing internal leaks into it.
for (const [id, def] of Object.entries(BLOCKS)) {
  const expected = !def.special && !def.internal && !id.startsWith('state_');
  assert.equal(FULL_BLOCKS.includes(id), expected, `${id}: full-library membership`);
}
assert.equal(new Set(FULL_BLOCKS).size, FULL_BLOCKS.length, 'full library has duplicates');
for (const id of [...BASE_BLOCKS, ...EXTRA_PRIMITIVES, ...SANDBOX_ESSENTIALS]) {
  assert.ok(BLOCKS[id], `${id}: palette block is missing from the registry`);
  assert.ok(FULL_BLOCKS.includes(id), `${id}: palette block is not in the full library`);
}

// Every level palette names real blocks.
for (const level of LEVELS) {
  for (const id of level.blocks || []) {
    assert.ok(BLOCKS[id] || id.startsWith('cb_') || id.startsWith('lb_') || id.startsWith('ifb_'), `${level.id}: unknown palette block ${id}`);
  }
}

// Modes and scoring are pure policy.
assert.equal(modeOf(LEVEL_BY_ID.l1), 'campaign');
assert.equal(modeOf(LEVEL_BY_ID.f1), 'workshop');
assert.equal(levelUnlocked(0, LEVELS, {}), true, 'the first campaign level is open');
assert.equal(levelUnlocked(1, LEVELS, {}), false, 'the second campaign level needs the first');
assert.equal(levelUnlocked(1, LEVELS, { l1: { cleared: true } }), true);
assert.equal(
  levelUnlocked(LEVELS.findIndex((l) => l.id === 'f1'), LEVELS, {}),
  true,
  'workshop levels are always open',
);
assert.equal(showsStars(LEVEL_BY_ID.l1), false, 'campaign clears are not star-gated');
assert.equal(showsStars(LEVEL_BY_ID.f1), true, 'workshop keeps personal best stars');
assert.equal(starsFor({ par: [100, 50, 20] }, 10), 3);
assert.equal(starsFor({ par: [100, 50, 20] }, 30), 2);
assert.equal(starsFor({ par: [100, 50, 20] }, 80), 1);

// A new level is data: an existing starter template plus metadata.
{
  const synthetic = {
    id: 'synthetic',
    chapter: 1,
    name: 'Synthetic Probe',
    objective: LEVEL_BY_ID.l1.objective,
    bounds: { x: [-4, 4], y: [-4, 4] },
    start: [2, 0],
    xstar: [0, 0],
    target: 1e-2,
    budget: 80,
    maxIters: 200,
    par: [80, 20, 10],
    template: 'probe_fixed',
    starterDirX: -0.5,
    starterDirY: 0,
    blocks: [...BASE_BLOCKS],
    newBlocks: [],
  };
  const graph = starterGraph(synthetic);
  const engine = new Engine(synthetic, graph);
  engine.runAll();
  const result = engine.result();
  assert.ok(['target', 'budget', 'stalled'].includes(result.status), result.error || result.status);
}

// A new mechanism is data: a definition runs through the same compound path.
{
  const def = {
    nodes: [{ id: 'add', block: 'num_add', x: 0, y: 0, params: {} }],
    edges: [],
    inputs: [
      { key: 'a', label: 'a', type: 'num', targets: [{ node: 'add', port: 'a' }] },
      { key: 'b', label: 'b', type: 'num', targets: [{ node: 'add', port: 'b' }] },
    ],
    outputs: [{ key: 'v', label: 'v', type: 'num', source: { node: 'add', port: 'v' } }],
  };
  const out = runDefinition(def, [
    { a: 2, b: 3 },
    { a: 1, b: 1 },
  ]);
  assert.deepEqual(out, [{ v: 5 }, { v: 2 }]);
}

// Workshop levels are data-driven variants and re-seed per attempt.
{
  const level = LEVEL_BY_ID.f1;
  assert.ok(level.variant, 'f1 should be a variant level');
  const a = instantiateLevel(level, 111);
  const b = instantiateLevel(level, 222);
  assert.notDeepEqual(a.start, b.start, 'workshop instances should move the start');
  assert.notDeepEqual(a.xstar, b.xstar, 'workshop instances should move the optimum');
  assert.notEqual(a.objective.f(...a.start), b.objective.f(...b.start), 'workshop instances should change the terrain');
  assert.equal(instantiateLevel(LEVEL_BY_ID.l1, 111).start, LEVEL_BY_ID.l1.start, 'campaign is deterministic');
}

// Both Axes must probe both axes and clear once the accept is wired.
{
  const level = LEVEL_BY_ID.l2b;
  const graph = starterGraph(level);
  const axes = graph.nodes
    .filter((n) => n.block === 'vec_basis')
    .map((n) => n.params.axis)
    .sort();
  assert.deepEqual(axes, [0, 1], 'Both Axes should use both basis axes');
  const unwired = new Engine(level, graph);
  unwired.runAll();
  assert.equal(unwired.result().reached, false, 'the unwired scaffold should stall');
  const wired = starterGraph({ ...level, starterAcceptUnwired: false });
  const engine = new Engine(level, wired);
  engine.runAll();
  assert.equal(engine.result().reached, true, 'the wired scaffold should clear');
}

console.log('  ok  full library is derived from block metadata');
console.log('  ok  level palettes name real blocks');
console.log('  ok  modes, availability and stars are pure rules');
console.log('  ok  workshop variants re-seed per attempt');
console.log('  ok  Both Axes probes both axes and clears when wired');
console.log('  ok  a level can be added as data');
console.log('  ok  a mechanism can be added as a definition\n');
