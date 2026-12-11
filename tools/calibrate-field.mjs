// Calibrate the Field Tests chapter.
import { LEVEL_BY_ID, starterGraph } from '../js/levels.js';
import { Engine } from '../js/engine.js';

let id = 0;
const N = (block, params = {}, sid) => ({ id: sid || `n${id++}`, block, x: 0, y: 0, params });
const E = (f, fp, t, tp) => ({ id: `e${id++}`, from: f, fromPort: fp, to: t, toPort: tp });
const base = () => [N('x_src', {}, 'src'), N('x_sink', {}, 'sink')];

function gdBT(h = 1e-4, grad = 'grad_central') {
  id = 0;
  const nodes = base();
  const edges = [];
  nodes.push(N(grad, { h }, 'g'), N('backtrack', { alpha0: 1, rho: 0.5 }, 'bt'), N('update', { sign: 1 }, 'u'));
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

function compass(delta0 = 0.5) {
  id = 0;
  return {
    nodes: [N('x_src', {}, 'src'), N('compass', { delta0 }, 'c'), N('x_sink', {}, 'sink')],
    edges: [E('src', 'x', 'c', 'x'), E('c', 'xnew', 'sink', 'x')],
  };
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

function run(levelId, graph, label) {
  const level = LEVEL_BY_ID[levelId];
  const eng = new Engine(level, graph);
  eng.runAll();
  const r = eng.result();
  console.log(
    levelId,
    label.padEnd(22),
    r.status.padEnd(8),
    `${r.evals}/${level.budget}`.padEnd(9),
    'it',
    String(r.iterations).padEnd(4),
    'f',
    r.finalF.toExponential(3),
  );
}

console.log('--- f1 saddle ---');
run('f1', gdBT(), 'GD central');
run('f1', momentumBT(0.9), 'momentum 0.9');
run('f1', newton(1e-4, 0), 'Newton unshifted');
run('f1', newton(1e-4, 3), 'Newton + 3I');
run('f1', compass(0.5), 'compass 0.5');
run('f1', compass(1.5), 'compass 1.5');

console.log('--- f2 rough ---');
run('f2', gdBT(1e-4), 'GD h=1e-4');
run('f2', gdBT(0.3), 'GD h=0.3');
run('f2', momentumBT(0.9, 0.3), 'momentum h=0.3');
run('f2', compass(0.5), 'compass 0.5');
run('f2', compass(1.0), 'compass 1.0');

console.log('--- f3 nonsmooth ---');
run('f3', gdBT(1e-4), 'GD central');
run('f3', momentumBT(0.9, 1e-4), 'momentum');
run('f3', compass(0.5), 'compass 0.5');
run('f3', compass(1.0), 'compass 1.0');

console.log('--- f4 needle ---');
run('f4', gdBT(1e-4), 'GD central');
run('f4', momentumBT(0.9, 1e-4), 'momentum');
run('f4', bfgsBT(1e-4, 'grad_central'), 'BFGS central');
run('f4', bfgsBT(1e-4, 'grad_analytic'), 'BFGS analytic');
run('f4', newton(1e-3, 0), 'Newton FD');
run('f4', newton(1e-3, 0, 'grad_analytic'), 'Newton analytic-grad');

console.log('--- f5 rosenbrock unplugged ---');
run('f5', gdBT(1e-4), 'GD central');
run('f5', momentumBT(0.9, 1e-4), 'momentum');
run('f5', bfgsBT(1e-4, 'grad_central'), 'BFGS central');
run('f5', bfgsBT(1e-4, 'grad_analytic'), 'BFGS analytic');
run('f5', newton(1e-3, 0), 'Newton FD');

console.log('--- f6 rastrigin ---');
run('f6', randomSearch(1), 'random δ=1');
run('f6', randomSearch(2), 'random δ=2');
run('f6', randomSearch(3), 'random δ=3');
run('f6', starterGraph(LEVEL_BY_ID.f6), 'annealing starter');
