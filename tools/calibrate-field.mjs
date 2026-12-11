// Calibrate the Workshop chapter. Each Workshop level is a deterministic
// preview of its variant; play re-instantiates it with a fresh seed.
import { LEVELS, LEVEL_BY_ID, starterGraph } from '../js/levels.js';
import { Engine } from '../js/engine.js';

let id = 0;
const N = (block, params = {}, sid) => ({ id: sid || `n${id++}`, block, x: 0, y: 0, params });
const E = (f, fp, t, tp) => ({ id: `e${id++}`, from: f, fromPort: fp, to: t, toPort: tp });
const base = () => [N('x_src', {}, 'src'), N('x_sink', {}, 'sink')];

function gdBT(h = 1e-4, grad = 'grad_central', alpha0 = 1) {
  id = 0;
  const nodes = base();
  const edges = [];
  nodes.push(N(grad, { h }, 'g'), N('backtrack', { alpha0, rho: 0.5 }, 'bt'), N('update', { sign: 1 }, 'u'));
  edges.push(
    E('src', 'x', 'g', 'x'),
    E('src', 'x', 'bt', 'x'),
    E('g', 'g', 'bt', 'd'),
    E('src', 'x', 'u', 'x'),
    E('g', 'g', 'u', 'd'),
    E('bt', 'alpha', 'u', 'a'),
    E('u', 'xnew', 'sink', 'x'),
  );
  return { nodes, edges };
}

function momentumBT(beta = 0.9, h = 1e-4, grad = 'grad_central') {
  id = 0;
  const nodes = base();
  const edges = [];
  nodes.push(
    N(grad, { h }, 'g'),
    N('momentum', { beta }, 'm'),
    N('backtrack', { alpha0: 1, rho: 0.5 }, 'bt'),
    N('update', { sign: 1 }, 'u'),
  );
  edges.push(
    E('src', 'x', 'g', 'x'),
    E('src', 'x', 'm', 'x'),
    E('src', 'x', 'bt', 'x'),
    E('g', 'g', 'm', 'g'),
    E('m', 'v', 'bt', 'd'),
    E('src', 'x', 'u', 'x'),
    E('m', 'v', 'u', 'd'),
    E('bt', 'alpha', 'u', 'a'),
    E('u', 'xnew', 'sink', 'x'),
  );
  return { nodes, edges };
}

function bfgsBT(h = 1e-4, grad = 'grad_central') {
  id = 0;
  const nodes = base();
  const edges = [];
  nodes.push(N(grad, { h }, 'g'), N('bfgs', {}, 'b'), N('backtrack', { alpha0: 1, rho: 0.5 }, 'bt'), N('update', { sign: 1 }, 'u'));
  edges.push(
    E('src', 'x', 'g', 'x'),
    E('src', 'x', 'b', 'x'),
    E('g', 'g', 'b', 'g'),
    E('src', 'x', 'bt', 'x'),
    E('b', 'd', 'bt', 'd'),
    E('src', 'x', 'u', 'x'),
    E('b', 'd', 'u', 'd'),
    E('bt', 'alpha', 'u', 'a'),
    E('u', 'xnew', 'sink', 'x'),
  );
  return { nodes, edges };
}

function newton(h = 1e-4, shift = 0, grad = 'grad_central') {
  id = 0;
  const nodes = base();
  const edges = [];
  nodes.push(N(grad, { h }, 'g'), N('hess_fd', { h }, 'H'), N('mat_inv', {}, 'inv'), N('mat_vec', {}, 'mv'), N('backtrack', { alpha0: 1, rho: 0.5 }, 'bt'), N('update', { sign: 1 }, 'u'));
  if (shift) {
    nodes.push(N('mat_eye', {}, 'I'), N('num_const', { v: shift }, 'sh'), N('mat_scale', {}, 'sc'), N('mat_add', {}, 'Hs'));
    edges.push(E('H', 'H', 'Hs', 'A'), E('I', 'M', 'sc', 'M'), E('sh', 'v', 'sc', 's'), E('sc', 'M', 'Hs', 'B'), E('Hs', 'M', 'inv', 'M'));
  } else {
    edges.push(E('H', 'H', 'inv', 'M'));
  }
  edges.push(
    E('src', 'x', 'g', 'x'),
    E('src', 'x', 'H', 'x'),
    E('inv', 'Minv', 'mv', 'M'),
    E('g', 'g', 'mv', 'v'),
    E('src', 'x', 'bt', 'x'),
    E('mv', 'y', 'bt', 'd'),
    E('src', 'x', 'u', 'x'),
    E('mv', 'y', 'u', 'd'),
    E('bt', 'alpha', 'u', 'a'),
    E('u', 'xnew', 'sink', 'x'),
  );
  return { nodes, edges };
}

function compass(delta0 = 0.5) {
  id = 0;
  return {
    nodes: [N('x_src', {}, 'src'), N('compass', { delta0 }, 'c'), N('x_sink', {}, 'sink')],
    edges: [E('src', 'x', 'c', 'x'), E('c', 'xnew', 'sink', 'x')],
  };
}

function randomSearch(delta = 1) {
  id = 0;
  return {
    nodes: [
      N('x_src', {}, 'src'),
      N('f', {}, 'f'),
      N('rand_vec', {}, 'r'),
      N('num_const', { v: delta }, 'd'),
      N('vec_scale', {}, 'sc'),
      N('vec_add', {}, 'add'),
      N('probe', {}, 'p'),
      N('num_cmp', {}, 'cmp'),
      N('vec_select', {}, 'sel'),
      N('x_sink', {}, 'sink'),
    ],
    edges: [
      E('src', 'x', 'f', 'x'),
      E('r', 'v', 'sc', 'v'),
      E('d', 'v', 'sc', 's'),
      E('src', 'x', 'add', 'a'),
      E('sc', 'v', 'add', 'b'),
      E('src', 'x', 'p', 'x'),
      E('sc', 'v', 'p', 'd'),
      E('p', 'f', 'cmp', 'a'),
      E('f', 'f', 'cmp', 'b'),
      E('cmp', 'v', 'sel', 'c'),
      E('add', 'v', 'sel', 'a'),
      E('src', 'x', 'sel', 'b'),
      E('sel', 'v', 'sink', 'x'),
    ],
  };
}

function run(level, graph, label) {
  const eng = new Engine(level, graph);
  eng.runAll();
  const r = eng.result();
  console.log(
    level.id.padEnd(4),
    label.padEnd(20),
    r.status.padEnd(8),
    `${r.evals}/${level.budget}`.padEnd(9),
    'it',
    String(r.iterations).padEnd(4),
    'f',
    r.finalF.toExponential(3),
  );
}

const workshop = LEVELS.filter((l) => l.sandbox);
for (const level of workshop) {
  console.log(`--- ${level.id} ${level.name} ---`);
  run(level, gdBT(), 'GD + backtrack');
  run(level, momentumBT(0.9), 'momentum');
  if (!(level.libraryBlocks && !level.libraryBlocks.includes('bfgs'))) run(level, bfgsBT(), 'BFGS');
  run(level, compass(0.5), 'compass');
  run(level, newton(1e-4, 1e-3), 'damped Newton');
  run(level, randomSearch(1), 'random δ=1');
  if (level.id === 'f6') run(level, randomSearch(2), 'random δ=2');
  run(level, starterGraph(level), 'starter');
  console.log('');
}
