// Headless calibration harness. Builds reference solvers and reports
// evals/iterations per map. Zero dependencies:  node tools/calibrate.mjs

import { LEVELS, LEVEL_BY_ID } from '../js/levels.js';
import { Engine } from '../js/engine.js';

let id = 0;
const N = (block, x, y, params = {}, sid) => ({ id: sid || `n${id++}`, block, x, y, params });
const E = (from, fromPort, to, toPort) => ({ id: `e${id++}`, from, fromPort, to, toPort });
const src = () => N('x_src', 0, 0, {}, 'src');
const sink = () => N('x_sink', 0, 0, {}, 'sink');

function compass(delta0 = 0.5, shrink = 0.5) {
  id = 0;
  return {
    nodes: [src(), N('compass', 0, 0, { delta0, shrink }, 'c'), sink()],
    edges: [E('src', 'x', 'c', 'x'), E('c', 'xnew', 'sink', 'x')],
  };
}

function gdFixed(alpha = 0.3, h = 1e-3, grad = 'grad_fwd') {
  id = 0;
  return {
    nodes: [
      src(),
      N(grad, 0, 0, { h }, 'g'),
      N('step_const', 0, 0, { alpha }, 's'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'u', 'x'),
      E('g', 'g', 'u', 'd'),
      E('s', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function gdBT(h = 1e-4, grad = 'grad_central', alpha0 = 1, rho = 0.5) {
  id = 0;
  return {
    nodes: [
      src(),
      N('f', 0, 0, {}, 'f'),
      N(grad, 0, 0, { h }, 'g'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'f', 'x'),
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'bt', 'x'),
      E('g', 'g', 'bt', 'd'),
      E('f', 'f', 'bt', 'f0'),
      E('src', 'x', 'u', 'x'),
      E('g', 'g', 'u', 'd'),
      E('bt', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function momentumBT(beta = 0.9, h = 1e-4, grad = 'grad_central', alpha0 = 1, rho = 0.5) {
  id = 0;
  return {
    nodes: [
      src(),
      N('f', 0, 0, {}, 'f'),
      N(grad, 0, 0, { h }, 'g'),
      N('momentum', 0, 0, { beta }, 'm'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'f', 'x'),
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'm', 'x'),
      E('src', 'x', 'bt', 'x'),
      E('g', 'g', 'm', 'g'),
      E('m', 'v', 'bt', 'd'),
      E('f', 'f', 'bt', 'f0'),
      E('src', 'x', 'u', 'x'),
      E('m', 'v', 'u', 'd'),
      E('bt', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function newtonBT(h = 1e-3, grad = 'grad_central', alpha0 = 1, rho = 0.5) {
  id = 0;
  return {
    nodes: [
      src(),
      N('f', 0, 0, {}, 'f'),
      N(grad, 0, 0, { h }, 'g'),
      N('hess_fd', 0, 0, { h }, 'H'),
      N('mat_inv', 0, 0, {}, 'inv'),
      N('mat_vec', 0, 0, {}, 'mv'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'f', 'x'),
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'H', 'x'),
      E('H', 'H', 'inv', 'M'),
      E('inv', 'Minv', 'mv', 'M'),
      E('g', 'g', 'mv', 'v'),
      E('src', 'x', 'bt', 'x'),
      E('mv', 'y', 'bt', 'd'),
      E('f', 'f', 'bt', 'f0'),
      E('src', 'x', 'u', 'x'),
      E('mv', 'y', 'u', 'd'),
      E('bt', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function bfgsBT(h = 1e-4, grad = 'grad_fwd', alpha0 = 1, rho = 0.5) {
  id = 0;
  return {
    nodes: [
      src(),
      N('f', 0, 0, {}, 'f'),
      N(grad, 0, 0, { h }, 'g'),
      N('bfgs', 0, 0, {}, 'bfgs'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'f', 'x'),
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'bfgs', 'x'),
      E('g', 'g', 'bfgs', 'g'),
      E('src', 'x', 'bt', 'x'),
      E('bfgs', 'd', 'bt', 'd'),
      E('f', 'f', 'bt', 'f0'),
      E('src', 'x', 'u', 'x'),
      E('bfgs', 'd', 'u', 'd'),
      E('bt', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function run(levelId, graph, label = '') {
  const level = { ...LEVEL_BY_ID[levelId], budget: LEVEL_BY_ID[levelId].budget };
  const eng = new Engine(level, graph);
  eng.runAll();
  const r = eng.result();
  return {
    label,
    id: levelId,
    status: r.status,
    evals: r.evals,
    budget: level.budget,
    iters: r.iterations,
    f: r.finalF,
  };
}

const rows = [];
const add = (levelId, graph, label) => rows.push(run(levelId, graph, label));

// Chapter 1
for (const d of [0.5, 0.35, 0.25]) add('l1', compass(d), `compass δ₀=${d}`);
for (const d of [0.5, 0.35, 0.25, 0.15]) add('l2', compass(d), `compass δ₀=${d}`);

// Chapter 2
add('l3', gdFixed(0.1), 'GD α=0.1');
add('l3', gdFixed(0.3), 'GD α=0.3');
add('l3', gdFixed(0.6), 'GD α=0.6');
add('l3', gdFixed(1.0), 'GD α=1.0');
add('l4', gdFixed(0.05, 1e-4, 'grad_central'), 'GD fixed α=0.05');
add('l4', gdFixed(0.1, 1e-4, 'grad_central'), 'GD fixed α=0.1');
add('l4', gdBT(), 'GD + backtrack');
add('l5', gdBT(), 'GD + backtrack');
for (const b of [0.8, 0.9, 0.93, 0.95]) add('l5', momentumBT(b), `momentum β=${b}`);

// Chapter 3
add('l6', gdBT(1e-4), 'GD + backtrack');
add('l6', newtonBT(1e-3), 'Newton FD');
add('l7', gdBT(1e-4), 'GD + backtrack');
add('l7', bfgsBT(1e-4, 'grad_central'), 'BFGS central');
add('l7', bfgsBT(1e-4, 'grad_fwd'), 'BFGS forward h=1e-4');
add('l7', bfgsBT(1e-5, 'grad_fwd'), 'BFGS forward h=1e-5');
add('l7', newtonBT(1e-3), 'Newton FD');
add('l8', bfgsBT(1e-4, 'grad_fwd'), 'BFGS forward');
add('l8', bfgsBT(1e-4, 'grad_analytic'), 'BFGS analytic a0=1');
add('l8', bfgsBT(1e-4, 'grad_analytic', 1.5), 'BFGS analytic a0=1.5');
add('l8', newtonBT(1e-3, 'grad_analytic'), 'Newton analytic-grad');

const pad = (s, n) => String(s).padEnd(n);
console.log('');
console.log(pad('level', 6) + pad('solver', 24) + pad('status', 9) + pad('evals', 9) + pad('iters', 7) + 'final f');
console.log('-'.repeat(86));
for (const r of rows) {
  console.log(
    pad(r.id, 6) +
      pad(r.label, 24) +
      pad(r.status, 9) +
      pad(`${r.evals}/${r.budget}`, 9) +
      pad(r.iters, 7) +
      (Number.isFinite(r.f) ? r.f.toExponential(3) : String(r.f)),
  );
}
console.log('');
