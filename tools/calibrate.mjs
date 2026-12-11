// Headless calibration harness. Builds reference solvers and reports
// evals/iterations per map. Zero dependencies:  node tools/calibrate.mjs

import { LEVELS, LEVEL_BY_ID, starterGraph } from '../js/levels.js';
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

function probeFixed(dx, dy) {
  id = 0;
  return {
    nodes: [
      src(),
      N('f', 0, 0, {}, 'f'),
      N('vec_const', 0, 0, { x: dx, y: dy }, 'd'),
      N('vec_add', 0, 0, {}, 'add'),
      N('probe', 0, 0, {}, 'p'),
      N('num_cmp', 0, 0, {}, 'cmp'),
      N('vec_select', 0, 0, {}, 'sel'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'f', 'x'),
      E('src', 'x', 'add', 'a'),
      E('d', 'v', 'add', 'b'),
      E('src', 'x', 'p', 'x'),
      E('d', 'v', 'p', 'd'),
      E('p', 'f', 'cmp', 'a'),
      E('f', 'f', 'cmp', 'b'),
      E('cmp', 'v', 'sel', 'c'),
      E('add', 'v', 'sel', 'a'),
      E('src', 'x', 'sel', 'b'),
      E('sel', 'v', 'sink', 'x'),
    ],
  };
}

function randomSearch(delta = 0.5) {
  id = 0;
  return {
    nodes: [
      src(),
      N('f', 0, 0, {}, 'f'),
      N('rand_vec', 0, 0, {}, 'r'),
      N('num_const', 0, 0, { v: delta }, 'd'),
      N('vec_scale', 0, 0, {}, 'sc'),
      N('vec_add', 0, 0, {}, 'add'),
      N('probe', 0, 0, {}, 'p'),
      N('num_cmp', 0, 0, {}, 'cmp'),
      N('vec_select', 0, 0, {}, 'sel'),
      sink(),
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

function randomDecay(delta0 = 0.4, gamma = 0.98) {
  id = 0;
  return {
    nodes: [
      src(),
      N('f', 0, 0, {}, 'f'),
      N('rand_vec', 0, 0, {}, 'r'),
      N('step_decay', 0, 0, { alpha0: delta0, gamma }, 'd'),
      N('vec_scale', 0, 0, {}, 'sc'),
      N('vec_add', 0, 0, {}, 'add'),
      N('probe', 0, 0, {}, 'p'),
      N('num_cmp', 0, 0, {}, 'cmp'),
      N('vec_select', 0, 0, {}, 'sel'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'f', 'x'),
      E('r', 'v', 'sc', 'v'),
      E('d', 'alpha', 'sc', 's'),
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


function shrinkAxes(alpha0 = 0.5, gamma = 0.9, level = LEVEL_BY_ID.l2s) {
  const g = starterGraph({ ...level, starterStep: alpha0 });
  g.nodes = g.nodes.filter((n) => n.id !== 'hx' && n.id !== 'hy');
  g.nodes.push({ id: 'decay', block: 'step_decay', x: 0, y: 0, params: { alpha0, gamma } });
  g.nodes.push({ id: 'neg', block: 'num_neg', x: 0, y: 0, params: {} });
  g.edges = g.edges.filter((e) => e.from !== 'hx' && e.from !== 'hy');
  g.edges.push({ id: 'dh0', from: 'decay', fromPort: 'alpha', to: 'neg', toPort: 'a' });
  g.edges.push({ id: 'dh1', from: 'neg', fromPort: 'v', to: 'bx', toPort: 'h' });
  g.edges.push({ id: 'dh2', from: 'neg', fromPort: 'v', to: 'by', toPort: 'h' });
  return g;
}

function lineSearchBT(alpha0 = 1, dirX = 1, dirY = 0) {
  id = 0;
  return {
    nodes: [
      src(),
      N('vec_const', 0, 0, { x: dirX, y: dirY }, 'dir'),
      N('backtrack', 0, 0, { alpha0, rho: 0.5, c: 1e-4 }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'bt', 'x'),
      E('dir', 'v', 'bt', 'd'),
      E('src', 'x', 'u', 'x'),
      E('dir', 'v', 'u', 'd'),
      E('bt', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function gdBT(h = 1e-4, grad = 'grad_central', alpha0 = 1, rho = 0.5) {
  id = 0;
  return {
    nodes: [
      src(),
      N(grad, 0, 0, { h }, 'g'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'bt', 'x'),
      E('g', 'g', 'bt', 'd'),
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
      N(grad, 0, 0, { h }, 'g'),
      N('momentum', 0, 0, { beta }, 'm'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'm', 'x'),
      E('src', 'x', 'bt', 'x'),
      E('g', 'g', 'm', 'g'),
      E('m', 'v', 'bt', 'd'),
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
      N(grad, 0, 0, { h }, 'g'),
      N('hess_fd', 0, 0, { h }, 'H'),
      N('mat_inv', 0, 0, {}, 'inv'),
      N('mat_vec', 0, 0, {}, 'mv'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'H', 'x'),
      E('H', 'H', 'inv', 'M'),
      E('inv', 'Minv', 'mv', 'M'),
      E('g', 'g', 'mv', 'v'),
      E('src', 'x', 'bt', 'x'),
      E('mv', 'y', 'bt', 'd'),
      E('src', 'x', 'u', 'x'),
      E('mv', 'y', 'u', 'd'),
      E('bt', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function newtonShift(shift = 2, h = 1e-4, grad = 'grad_central') {
  id = 0;
  const nodes = [
    src(),
    N(grad, 0, 0, { h }, 'g'),
    N('hess_fd', 0, 0, { h }, 'H'),
    N('mat_eye', 0, 0, {}, 'I'),
    N('num_const', 0, 0, { v: shift }, 'sh'),
    N('mat_scale', 0, 0, {}, 'sc'),
    N('mat_add', 0, 0, {}, 'Hs'),
    N('mat_inv', 0, 0, {}, 'inv'),
    N('mat_vec', 0, 0, {}, 'mv'),
    N('backtrack', 0, 0, { alpha0: 1, rho: 0.5 }, 'bt'),
    N('update', 0, 0, { sign: 1 }, 'u'),
    sink(),
  ];
  return {
    nodes,
    edges: [
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'H', 'x'),
      E('I', 'M', 'sc', 'M'),
      E('sh', 'v', 'sc', 's'),
      E('H', 'H', 'Hs', 'A'),
      E('sc', 'M', 'Hs', 'B'),
      E('Hs', 'M', 'inv', 'M'),
      E('inv', 'Minv', 'mv', 'M'),
      E('g', 'g', 'mv', 'v'),
      E('src', 'x', 'bt', 'x'),
      E('mv', 'y', 'bt', 'd'),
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
      N(grad, 0, 0, { h }, 'g'),
      N('bfgs', 0, 0, {}, 'bfgs'),
      N('backtrack', 0, 0, { alpha0, rho }, 'bt'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'bfgs', 'x'),
      E('g', 'g', 'bfgs', 'g'),
      E('src', 'x', 'bt', 'x'),
      E('bfgs', 'd', 'bt', 'd'),
      E('src', 'x', 'u', 'x'),
      E('bfgs', 'd', 'u', 'd'),
      E('bt', 'alpha', 'u', 'a'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

function adaptive(opt, alpha = 1, h = 1e-3, grad = 'grad_central') {
  id = 0;
  return {
    nodes: [
      src(),
      N(grad, 0, 0, { h }, 'g'),
      N(opt, 0, 0, {}, 'o'),
      N('step_const', 0, 0, { alpha }, 's'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'g', 'x'),
      E('g', 'g', 'o', 'g'),
      E('o', 'd', 'u', 'd'),
      E('s', 'alpha', 'u', 'a'),
      E('src', 'x', 'u', 'x'),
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
add('l1', probeFixed(-0.5, 0), 'probe −e₁');
add('l1', starterGraph(LEVEL_BY_ID.l1), 'starter (unwired)');
add('l1b', probeFixed(-0.5, 0), 'flipped sign');
add('l1b', starterGraph(LEVEL_BY_ID.l1b), 'starter (+δ)');
add('l2a', starterGraph({ ...LEVEL_BY_ID.l2a, starterAxis: 1 }), 'axis y');
add('l2a', starterGraph(LEVEL_BY_ID.l2a), 'starter (axis x)');
add('l2b', starterGraph({ ...LEVEL_BY_ID.l2b, starterAcceptUnwired: false }), 'wired accept');
add('l2b', starterGraph(LEVEL_BY_ID.l2b), 'starter (unwired)');
add('l2t', starterGraph({ ...LEVEL_BY_ID.l2t, starterStep: 0.2 }), 'step 0.2');
add('l2t', starterGraph(LEVEL_BY_ID.l2t), 'starter (step 0.8)');
add('l2s', shrinkAxes(0.5, 0.9), 'decay 0.5/0.9');
add('l2s', shrinkAxes(0.8, 0.85), 'decay 0.8/0.85');
add('l2s', starterGraph(LEVEL_BY_ID.l2s), 'starter (fixed 0.5)');
add('l2r', starterGraph(LEVEL_BY_ID.l2r), 'random δ=0.5 (starter)');
for (const d of [0.1, 0.25, 0.5]) add('l2r', randomSearch(d), `random δ=${d}`);
add('l2l', lineSearchBT(1), 'backtrack α₀=1');
add('l2l', starterGraph(LEVEL_BY_ID.l2l), 'starter (fixed 3)');
add('l2p', shrinkAxes(1.5, 0.9, LEVEL_BY_ID.l2p), 'axes + decay');
add('l2p', starterGraph(LEVEL_BY_ID.l2p), 'starter (fixed 0.5)');
add('l2x', starterGraph({ ...LEVEL_BY_ID.l2x, template: 'annealing', starterDelta: 1.5, starterTemp: 10, starterGamma: 0.99 }), 'SA σ=1.5 T=10');
add('l2x', starterGraph(LEVEL_BY_ID.l2x), 'greedy δ=0.5');

// Chapter 2
add('l3', gdFixed(0.1), 'GD α=0.1');
add('l3', gdFixed(0.3), 'GD α=0.3');
add('l3', gdFixed(0.6), 'GD α=0.6');
add('l3', gdFixed(1.0), 'GD α=1.0');
add('l3c', gdBT(1e-2, 'grad_fwd'), 'forward h=1e-2');
add('l3c', gdBT(1e-4, 'grad_central'), 'central h=1e-4');
add('l4', gdFixed(0.05, 1e-4, 'grad_central'), 'GD fixed α=0.05');
add('l4', gdFixed(0.1, 1e-4, 'grad_central'), 'GD fixed α=0.1');
add('l4', gdBT(), 'GD + backtrack');
add('l5', gdBT(), 'GD + backtrack');
for (const b of [0.8, 0.9, 0.93, 0.95]) add('l5', momentumBT(b), `momentum β=${b}`);
add('v1', gdFixed(0.1, 1e-4, 'grad_central'), 'GD central α=0.1');
add('v1', adaptive('nesterov', 0.1, 1e-4), 'Nesterov α=0.1');
add('v1', adaptive('cg', 0.05, 1e-4), 'CG α=0.05');
add('v1', adaptive('cg', 0.1, 1e-4), 'CG α=0.1');

// Chapter 3 — Adaptive
add('a1', gdFixed(0.04, 1e-3, 'grad_central'), 'GD central α=0.04');
add('a1', adaptive('adagrad', 1), 'AdaGrad α=1');
add('a1', adaptive('adagrad', 2), 'AdaGrad α=2');
add('a1', adaptive('rmsprop', 0.5), 'RMSProp α=0.5');
add('a1', adaptive('adam', 0.7), 'Adam α=0.7');
add('a2', gdFixed(0.02, 1e-3, 'grad_central'), 'GD central α=0.02');
add('a2', adaptive('adagrad', 0.1), 'AdaGrad α=0.1');
add('a2', adaptive('rmsprop', 0.2), 'RMSProp α=0.2');
add('a2', adaptive('adam', 0.1), 'Adam α=0.1');

// Chapter 4 — Second Order
add('l6', gdBT(1e-4), 'GD + backtrack');
add('l6', newtonBT(1e-3), 'Newton FD');
add('l6b', newtonBT(1e-4), 'Newton undamped');
add('l6b', newtonShift(2), 'Newton + 2I');
add('l7', gdBT(1e-4), 'GD + backtrack');
add('l7', bfgsBT(1e-4, 'grad_central'), 'BFGS central');
add('l7', bfgsBT(1e-4, 'grad_fwd'), 'BFGS forward h=1e-4');
add('l7', bfgsBT(1e-5, 'grad_fwd'), 'BFGS forward h=1e-5');
add('l7', newtonBT(1e-3), 'Newton FD');
add('l8', bfgsBT(1e-4, 'grad_fwd'), 'BFGS forward');
add('l8', bfgsBT(1e-4, 'grad_analytic'), 'BFGS analytic a0=1');
add('l8', bfgsBT(1e-4, 'grad_analytic', 1.5), 'BFGS analytic a0=1.5');
add('l8', newtonBT(1e-3, 'grad_analytic'), 'Newton analytic-grad');
add('l9', newtonBT(1e-3, 'grad_analytic'), 'Newton FD Hessian');
add('l9', newtonExact(1), 'Newton exact Hessian');
add('l10', starterGraph(LEVEL_BY_ID.l10), 'trust starter');

function newtonExact(alpha = 1, grad = 'grad_analytic') {
  id = 0;
  return {
    nodes: [
      src(),
      N(grad, 0, 0, {}, 'g'),
      N('eval_hess', 0, 0, {}, 'H'),
      N('mat_inv', 0, 0, {}, 'inv'),
      N('mat_vec', 0, 0, {}, 'mv'),
      N('step_const', 0, 0, { alpha }, 's'),
      N('update', 0, 0, { sign: 1 }, 'u'),
      sink(),
    ],
    edges: [
      E('src', 'x', 'g', 'x'),
      E('src', 'x', 'H', 'x'),
      E('H', 'H', 'inv', 'M'),
      E('inv', 'Minv', 'mv', 'M'),
      E('g', 'g', 'mv', 'v'),
      E('mv', 'y', 'u', 'd'),
      E('s', 'alpha', 'u', 'a'),
      E('src', 'x', 'u', 'x'),
      E('u', 'xnew', 'sink', 'x'),
    ],
  };
}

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
