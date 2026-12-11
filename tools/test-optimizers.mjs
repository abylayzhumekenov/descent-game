// Headless check: elementwise vector sugar and the optimizer direction layer.
import assert from 'node:assert/strict';
import { LEVEL_BY_ID } from '../js/levels.js';
import { Engine, executeGraph } from '../js/engine.js';

let seq = 0;
const E = (from, fromPort, to, toPort) => ({ id: `opt${seq++}`, from, fromPort, to, toPort });

function evalGraph(nodes, edges) {
  return executeGraph({ nodes, edges }, {});
}

// --- elementwise sugar -------------------------------------------------
{
  const g = evalGraph(
    [
      { id: 'a', block: 'vec_const', params: { x: 1, y: 2 } },
      { id: 'b', block: 'vec_const', params: { x: 3, y: 4 } },
      { id: 'mul', block: 'vec_mul', params: {} },
      { id: 'div', block: 'vec_div', params: {} },
      { id: 'sum', block: 'vec_sum', params: {} },
      { id: 'fill', block: 'vec_fill', params: {} },
      { id: 's', block: 'num_const', params: { v: 5 } },
      { id: 'neg', block: 'vec_const', params: { x: -1, y: 5 } },
      { id: 'abs', block: 'vec_abs', params: {} },
      { id: 'four', block: 'vec_const', params: { x: 4, y: 9 } },
      { id: 'sqrt', block: 'vec_sqrt', params: {} },
      { id: 'clip', block: 'vec_clip', params: {} },
      { id: 'lo', block: 'num_const', params: { v: 0 } },
      { id: 'hi', block: 'num_const', params: { v: 2 } },
    ],
    [
      E('a', 'v', 'mul', 'a'),
      E('b', 'v', 'mul', 'b'),
      E('a', 'v', 'div', 'a'),
      E('b', 'v', 'div', 'b'),
      E('a', 'v', 'sum', 'a'),
      E('s', 'v', 'fill', 's'),
      E('neg', 'v', 'abs', 'a'),
      E('four', 'v', 'sqrt', 'a'),
      E('neg', 'v', 'clip', 'a'),
      E('lo', 'v', 'clip', 'lo'),
      E('hi', 'v', 'clip', 'hi'),
    ],
  );
  assert.deepEqual(g.mul.v, [3, 8]);
  assert.deepEqual(g.div.v, [1 / 3, 0.5]);
  assert.equal(g.sum.v, 3);
  assert.deepEqual(g.fill.v, [5, 5]);
  assert.deepEqual(g.abs.v, [1, 5]);
  assert.deepEqual(g.sqrt.v, [2, 3]);
  assert.deepEqual(g.clip.v, [0, 2]);
}

// --- quadratic form and rank-1 update ---------------------------------
{
  const g = evalGraph(
    [
      { id: 'x', block: 'vec_const', params: { x: 1, y: 2 } },
      { id: 'A', block: 'mat_from', params: {} },
      { id: 'a2', block: 'num_const', params: { v: 2 } },
      { id: 'z1', block: 'num_const', params: { v: 0 } },
      { id: 'z2', block: 'num_const', params: { v: 0 } },
      { id: 'a3', block: 'num_const', params: { v: 3 } },
      { id: 'q', block: 'quad_form', params: {} },
      { id: 'B', block: 'mat_eye', params: {} },
      { id: 'ex', block: 'vec_const', params: { x: 1, y: 0 } },
      { id: 'ey', block: 'vec_const', params: { x: 0, y: 1 } },
      { id: 'two', block: 'num_const', params: { v: 2 } },
      { id: 'r1', block: 'rank1_update', params: {} },
    ],
    [
      E('a2', 'v', 'A', 'a'),
      E('z1', 'v', 'A', 'b'),
      E('z2', 'v', 'A', 'c'),
      E('a3', 'v', 'A', 'd'),
      E('x', 'v', 'q', 'x'),
      E('A', 'M', 'q', 'A'),
      E('B', 'M', 'r1', 'A'),
      E('two', 'v', 'r1', 's'),
      E('ex', 'v', 'r1', 'x'),
      E('ey', 'v', 'r1', 'y'),
    ],
  );
  assert.equal(g.q.v, 14);
  assert.deepEqual(g.r1.M, [[1, 2], [0, 1]]);
}

// --- optimizer directions ---------------------------------------------
function direction(block, params = {}, steps = 1) {
  const graph = {
    channels: [],
    nodes: [
      { id: 'g', block: 'vec_const', x: 0, y: 0, params: { x: 1, y: 2 } },
      { id: 'opt', block, x: 100, y: 0, params },
      { id: 'sink', block: 'x_sink', x: 200, y: 0, params: {} },
    ],
    edges: [E('g', 'v', 'opt', 'g'), E('opt', 'd', 'sink', 'x')],
  };
  const eng = new Engine(LEVEL_BY_ID.l1, graph);
  for (let i = 0; i < steps; i++) eng.step();
  assert.equal(eng.status, 'running', `${block}: ${eng.error}`);
  return eng.x;
}
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

{
  const d = direction('nesterov', { beta: 0.9 });
  close(d[0], 1.9);
  close(d[1], 3.8);
}
{
  const d = direction('cg', {});
  close(d[0], 1);
  close(d[1], 2);
}
{
  const d = direction('adagrad', { eps: 1e-8 });
  close(d[0], 1);
  close(d[1], 1);
  const d2 = direction('adagrad', { eps: 1e-8 }, 2);
  close(d2[0], 1 / Math.sqrt(2));
  close(d2[1], 1 / Math.sqrt(2));
}
{
  const d = direction('rmsprop', { beta: 0.9, eps: 1e-8 });
  close(d[0], 1 / Math.sqrt(0.1));
  close(d[1], 1 / Math.sqrt(0.1));
}
{
  const d = direction('adam', { beta1: 0.9, beta2: 0.999, eps: 1e-8 });
  close(d[0], 1);
  close(d[1], 1);
  const d2 = direction('adam', { beta1: 0.9, beta2: 0.999, eps: 1e-8 }, 2);
  close(d2[0], 1);
  close(d2[1], 1);
}

console.log('  ok  elementwise vector sugar');
console.log('  ok  quadratic form and rank-1 update');
console.log('  ok  Nesterov, CG, AdaGrad, RMSProp, Adam directions\n');
