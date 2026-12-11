// Headless check: author a loop block from a selected body, register it, and
// execute it through the normal engine dispatch.
import assert from 'node:assert/strict';
import { LEVEL_BY_ID } from '../js/levels.js';
import { Engine, executeGraph } from '../js/engine.js';
import {
  getBlockDef,
  loopSelectionInfo,
  makeLoopBlock,
  makeConditionalBlock,
  registerCustomBlock,
  unpackControlBlock,
} from '../js/custom.js';

let seq = 0;
const E = (from, fromPort, to, toPort) => ({ id: `ca${seq++}`, from, fromPort, to, toPort });
const N = (id, block, params = {}) => ({ id, block, x: 0, y: 0, params });

function counterGraph() {
  return {
    channels: [{ id: 'n', type: 'num', init: 0 }],
    nodes: [
      N('src', 'x_src'),
      N('sink', 'x_sink'),
      N('src_n', 'state_src_num', { channel: 'n' }),
      N('one', 'num_const', { v: 1 }),
      N('add', 'num_add'),
      N('thresh', 'num_const', { v: 2.5 }),
      N('cmp', 'num_cmp'),
      N('stop', 'loop_done'),
      N('sink_n', 'state_sink_num', { channel: 'n' }),
      N('ext', 'num_add'),
      N('zero', 'num_const', { v: 0 }),
    ],
    edges: [
      E('src', 'x', 'sink', 'x'),
      E('src_n', 'value', 'add', 'a'),
      E('one', 'v', 'add', 'b'),
      E('add', 'v', 'cmp', 'b'),
      E('thresh', 'v', 'cmp', 'a'),
      E('cmp', 'v', 'stop', 'x'),
      E('add', 'v', 'sink_n', 'next'),
      E('add', 'v', 'ext', 'a'),
      E('zero', 'v', 'ext', 'b'),
    ],
  };
}

const bodyIds = ['src_n', 'one', 'add', 'thresh', 'cmp', 'stop', 'sink_n'];
const graph = counterGraph();
const info = loopSelectionInfo(graph, bodyIds);
assert.equal(info.hasStop, true);
assert.equal(info.outputs.length, 1);

const made = makeLoopBlock(graph, bodyIds, 'Count to 3', 'stops when the counter passes 2.5', 10);
assert.ok(made.def, made.error);
assert.equal(made.def.control.kind, 'loop');
assert.equal(made.def.outputs.length, 1);
assert.equal(made.def.params[0].key, 'maxIter');
assert.ok(!graph.nodes.some((n) => bodyIds.includes(n.id)), 'body nodes should be replaced');
assert.ok(!graph.channels.some((c) => c.id === 'n'), 'loop channel should move into the body');
assert.ok(graph.edges.some((e) => e.from === made.node.id && e.to === 'ext'), 'output should reconnect');

registerCustomBlock(made.def);
assert.equal(getBlockDef(made.def.id)?.control, true);
assert.equal(getBlockDef(made.def.id)?.params[0].key, 'maxIter');

const eng = new Engine(LEVEL_BY_ID.l1, graph);
eng.step();
assert.equal(eng.status, 'running', eng.error);
const out = eng.steps[0].values[made.node.id];
assert.equal(out.out1, 3, 'loop should stop after the third increment');
assert.equal(eng.steps[0].evalsAfter - eng.steps[0].evalsBefore, 0, 'loop body costs no evals');

// Unpack the loop back into its body, then re-create and run it again.
const unpacked = unpackControlBlock(graph, made.node.id);
assert.ok(unpacked.ok, unpacked.error);
assert.ok(!graph.nodes.some((n) => n.id === made.node.id), 'control node should be removed');
assert.ok(graph.nodes.some((n) => n.block === 'loop_done'), 'body should be restored');
assert.ok(graph.channels.some((c) => c.id.startsWith('u_')), 'loop channel should be restored');

const again = makeLoopBlock(
  graph,
  unpacked.nodes.map((n) => n.id),
  'Count again',
  '',
  10,
);
assert.ok(again.def, again.error);
registerCustomBlock(again.def);
const eng2 = new Engine(LEVEL_BY_ID.l1, graph);
eng2.step();
assert.equal(eng2.steps[0].values[again.node.id].out1, 3, 'unpacked body should re-run');

// A selection without a Loop stop sink is rejected.
{
  const g = counterGraph();
  const res = makeLoopBlock(g, ['src_n', 'one', 'add', 'sink_n'], 'Bad loop', '', 5);
  assert.ok(res.error, 'missing Loop stop should be rejected');
}

// --- conditional (if) authoring ----------------------------------------
{
  const g = {
    channels: [],
    nodes: [
      N('a', 'num_const', { v: 5 }),
      N('b', 'num_const', { v: 1 }),
      N('add', 'num_add'),
      N('ext', 'num_add'),
      N('zero', 'num_const', { v: 0 }),
    ],
    edges: [
      E('a', 'v', 'add', 'a'),
      E('b', 'v', 'add', 'b'),
      E('add', 'v', 'ext', 'a'),
      E('zero', 'v', 'ext', 'b'),
    ],
  };
  const madeIf = makeConditionalBlock(g, ['b', 'add'], 'Add one', 'guarded add');
  assert.ok(madeIf.def, madeIf.error);
  assert.equal(madeIf.def.control.kind, 'if');
  assert.equal(madeIf.def.control.condKey, 'cond');
  assert.ok(!g.nodes.some((n) => n.id === 'add'), 'body should be replaced');

  const outKey = madeIf.def.outputs[0].key;
  g.nodes.push(N('condN', 'num_const', { v: 1 }), N('fbN', 'num_const', { v: 99 }));
  g.edges.push(E('condN', 'v', madeIf.node.id, 'cond'));
  g.edges.push(E('fbN', 'v', madeIf.node.id, `fb_${outKey}`));
  registerCustomBlock(madeIf.def);

  const ctx = { getState: (_k, init) => init, setState: () => {} };
  const v = executeGraph(g, ctx);
  assert.equal(v.ext.v, 6, 'then branch should add one');

  g.nodes.find((n) => n.id === 'condN').params.v = -1;
  const v2 = executeGraph(g, ctx);
  assert.equal(v2.ext.v, 99, 'else branch should pass the fallback through');
}

console.log('  ok  loop block created from a selected body');
console.log('  ok  custom control block executes through the engine');
console.log('  ok  loop body unpacks and re-creates');
console.log('  ok  conditional block runs then and else bodies');
console.log('  ok  missing Loop stop is rejected\n');
