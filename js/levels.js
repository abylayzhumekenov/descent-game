// The eight maps. Each level is a pure 2D objective plus presentation metadata,
// a budget of function evaluations, and a starter solver graph.

import { rotatedQuad } from './math.js';

export const CHAPTERS = [
  {
    id: 1,
    title: 'Order Zero',
    subtitle: 'Sample, compare, move.',
    blurb: 'No derivatives. Just probe the terrain and follow it downhill.',
  },
  {
    id: 2,
    title: 'First Order',
    subtitle: 'Find the slope.',
    blurb: 'Finite differences reveal a direction. It costs evals — spend them well.',
  },
  {
    id: 3,
    title: 'Adaptive',
    subtitle: 'Scale each coordinate.',
    blurb: 'When one step size cannot serve every direction, build a per-coordinate preconditioner.',
  },
  {
    id: 4,
    title: 'Second Order',
    subtitle: 'Feel the curvature.',
    blurb: 'Hessians and quasi-Newton updates turn long valleys into short walks.',
  },
  {
    id: 5,
    title: 'Field Tests',
    subtitle: 'No instructions.',
    blurb: 'Full toolbox. Diagnose the terrain and choose the method yourself.',
  },
];

const bowl = {
  f: (x, y) => 0.5 * (x * x + y * y),
  grad: (x, y) => [x, y],
  hess: () => [
    [1, 0],
    [0, 1],
  ],
};

const ridge = rotatedQuad(1, 20, 25);
const valley = rotatedQuad(1, 8, 35);
const corridor = rotatedQuad(1, 400, 20);
const adaptiveBowl = rotatedQuad(1, 40, 20);

const curvedValley = {
  f: (x, y) => {
    const d = y - x * x;
    return d * d + 0.05 * x * x;
  },
  grad: (x, y) => {
    const d = y - x * x;
    return [-4 * x * d + 0.1 * x, 2 * d];
  },
  hess: (x, y) => {
    const d = y - x * x;
    return [
      [-4 * d + 8 * x * x + 0.1, -4 * x],
      [-4 * x, 2],
    ];
  },
};

const saddle = {
  f: (x, y) => x * x - y * y + 0.05 * (x ** 4 + y ** 4),
  grad: (x, y) => [2 * x + 0.2 * x ** 3, -2 * y + 0.2 * y ** 3],
  hess: (x, y) => [
    [2 + 0.6 * x * x, 0],
    [0, -2 + 0.6 * y * y],
  ],
};

const rough = {
  f: (x, y) => 0.5 * (x * x + y * y) + 0.02 * (Math.sin(10 * x) ** 2 + Math.sin(10 * y) ** 2),
  grad: (x, y) => [x + 0.5 * Math.sin(20 * x), y + 0.5 * Math.sin(20 * y)],
  hess: (x, y) => [
    [1 + 10 * Math.cos(20 * x), 0],
    [0, 1 + 10 * Math.cos(20 * y)],
  ],
};

const nonsmooth = (() => {
  const t = (30 * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return {
    f: (x, y) => {
      const u = c * x + s * y;
      const v = -s * x + c * y;
      return Math.abs(u) + 2 * Math.abs(v);
    },
    grad: (x, y) => {
      const u = c * x + s * y;
      const v = -s * x + c * y;
      const su = Math.sign(u);
      const sv = Math.sign(v);
      return [c * su - 2 * s * sv, s * su + 2 * c * sv];
    },
    hess: () => [
      [0, 0],
      [0, 0],
    ],
  };
})();

const needle = {
  f: (x, y) => {
    const d = y - x * x;
    return d * d + 0.001 * x * x;
  },
  grad: (x, y) => {
    const d = y - x * x;
    return [-4 * x * d + 0.002 * x, 2 * d];
  },
  hess: (x, y) => {
    const d = y - x * x;
    return [
      [-4 * d + 8 * x * x + 0.002, -4 * x],
      [-4 * x, 2],
    ];
  },
};

const rastrigin = {
  f: (x, y) =>
    20 + (x * x - 10 * Math.cos(2 * Math.PI * x)) + (y * y - 10 * Math.cos(2 * Math.PI * y)),
  grad: (x, y) => [
    2 * x + 20 * Math.PI * Math.sin(2 * Math.PI * x),
    2 * y + 20 * Math.PI * Math.sin(2 * Math.PI * y),
  ],
  hess: (x, y) => [
    [2 + 40 * Math.PI * Math.PI * Math.cos(2 * Math.PI * x), 0],
    [0, 2 + 40 * Math.PI * Math.PI * Math.cos(2 * Math.PI * y)],
  ],
};

const rosenbrock = {
  f: (x, y) => {
    const a = 1 - x;
    const b = y - x * x;
    return a * a + 100 * b * b;
  },
  grad: (x, y) => {
    const b = y - x * x;
    return [-2 * (1 - x) - 400 * x * b, 200 * b];
  },
  hess: (x, y) => {
    const b = y - x * x;
    return [
      [2 - 400 * b + 800 * x * x, -400 * x],
      [-400 * x, 200],
    ];
  },
};

/* ------------------------------------------------------------------ */
/* Graph construction helpers                                          */
/* ------------------------------------------------------------------ */

let autoId = 0;
function n(block, x, y, params = {}, id) {
  return { id: id || `n${autoId++}`, block, x, y, params };
}
function e(from, fromPort, to, toPort) {
  return { id: `e${autoId++}`, from, fromPort, to, toPort };
}

function buildStarter(level) {
  autoId = 0;
  if (level.template === 'compass') {
    const compass = n('compass', 240, 170, { delta0: 0.5 }, 'compass');
    return {
      nodes: [n('x_src', 20, 200, {}, 'src'), compass, n('x_sink', 520, 200, {}, 'sink')],
      edges: [e('src', 'x', 'compass', 'x'), e('compass', 'xnew', 'sink', 'x')],
    };
  }

  if (level.template === 'random_search') {
    const f = n('f', 200, 60, {}, 'f');
    const rand = n('rand_vec', 200, 160, {}, 'rand');
    const delta = n('num_const', 200, 260, { v: level.starterDelta ?? 0.5 }, 'delta');
    const scale = n('vec_scale', 400, 160, {}, 'scale');
    const add = n('vec_add', 400, 260, {}, 'add');
    const probe = n('probe', 600, 160, {}, 'probe');
    const cmp = n('num_cmp', 800, 160, {}, 'cmp');
    const sel = n('vec_select', 1000, 100, {}, 'sel');
    return {
      nodes: [
        n('x_src', 20, 200, {}, 'src'),
        f,
        rand,
        delta,
        scale,
        add,
        probe,
        cmp,
        sel,
        n('x_sink', 1220, 100, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'f', 'x'),
        e('rand', 'v', 'scale', 'v'),
        e('delta', 'v', 'scale', 's'),
        e('src', 'x', 'add', 'a'),
        e('scale', 'v', 'add', 'b'),
        e('src', 'x', 'probe', 'x'),
        e('scale', 'v', 'probe', 'd'),
        e('probe', 'f', 'cmp', 'a'),
        e('f', 'f', 'cmp', 'b'),
        e('cmp', 'v', 'sel', 'c'),
        e('add', 'v', 'sel', 'a'),
        e('src', 'x', 'sel', 'b'),
        e('sel', 'v', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'annealing') {
    const f = n('f', 200, 60, {}, 'f');
    const rnd = n('randn_vec', 200, 160, {}, 'rnd');
    const sigma = n('num_const', 200, 260, { v: level.starterDelta ?? 2 }, 'sigma');
    const scale = n('vec_scale', 400, 160, {}, 'sc');
    const xc = n('vec_add', 400, 260, {}, 'xc');
    const probe = n('probe', 600, 160, {}, 'p');
    const delta = n('num_sub', 800, 160, {}, 'delta');
    const neg = n('num_neg', 1000, 160, {}, 'neg');
    const temp = n(
      'step_decay',
      600,
      300,
      { alpha0: level.starterTemp ?? 2, gamma: level.starterGamma ?? 0.99 },
      'temp',
    );
    const ratio = n('num_div', 1200, 160, {}, 'ratio');
    const prob = n('num_exp', 1400, 160, {}, 'prob');
    const u = n('num_rand', 1400, 280, {}, 'u');
    const worse = n('num_cmp', 1600, 160, {}, 'worse');
    const better = n('num_cmp', 1000, 60, {}, 'better');
    const acc = n('num_max', 1800, 100, {}, 'acc');
    const sel = n('vec_select', 2000, 100, {}, 'sel');
    return {
      nodes: [
        n('x_src', 20, 200, {}, 'src'),
        f,
        rnd,
        sigma,
        scale,
        xc,
        probe,
        delta,
        neg,
        temp,
        ratio,
        prob,
        u,
        worse,
        better,
        acc,
        sel,
        n('x_sink', 2220, 100, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'f', 'x'),
        e('rnd', 'v', 'sc', 'v'),
        e('sigma', 'v', 'sc', 's'),
        e('src', 'x', 'xc', 'a'),
        e('sc', 'v', 'xc', 'b'),
        e('src', 'x', 'p', 'x'),
        e('sc', 'v', 'p', 'd'),
        e('p', 'f', 'delta', 'a'),
        e('f', 'f', 'delta', 'b'),
        e('delta', 'v', 'neg', 'a'),
        e('neg', 'v', 'ratio', 'a'),
        e('temp', 'alpha', 'ratio', 'b'),
        e('ratio', 'v', 'prob', 'a'),
        e('u', 'v', 'worse', 'a'),
        e('prob', 'v', 'worse', 'b'),
        e('p', 'f', 'better', 'a'),
        e('f', 'f', 'better', 'b'),
        e('better', 'v', 'acc', 'a'),
        e('worse', 'v', 'acc', 'b'),
        e('acc', 'v', 'sel', 'c'),
        e('xc', 'v', 'sel', 'a'),
        e('src', 'x', 'sel', 'b'),
        e('sel', 'v', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'gd') {
    const grad = n(level.starterGrad || 'grad_fwd', 210, 70, { h: level.starterH ?? 1e-3 }, 'grad');
    const step = n('step_const', 210, 220, { alpha: level.starterAlpha ?? 0.3 }, 'step');
    const update = n('update', 430, 140, { sign: 1 }, 'update');
    return {
      nodes: [
        n('x_src', 20, 170, {}, 'src'),
        grad,
        step,
        update,
        n('x_sink', 650, 140, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'grad', 'x'),
        e('src', 'x', 'update', 'x'),
        e('grad', 'g', 'update', 'd'),
        e('step', 'alpha', 'update', 'a'),
        e('update', 'xnew', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'gd_bt') {
    const grad = n('grad_central', 210, 170, { h: 1e-4 }, 'grad');
    const bt = n('backtrack', 430, 40, { alpha0: 1, rho: 0.5 }, 'bt');
    const update = n('update', 430, 300, { sign: 1 }, 'update');
    return {
      nodes: [
        n('x_src', 20, 210, {}, 'src'),
        grad,
        bt,
        update,
        n('x_sink', 650, 300, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'grad', 'x'),
        e('src', 'x', 'bt', 'x'),
        e('grad', 'g', 'bt', 'd'),
        e('src', 'x', 'update', 'x'),
        e('grad', 'g', 'update', 'd'),
        e('bt', 'alpha', 'update', 'a'),
        e('update', 'xnew', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'momentum') {
    const grad = n('grad_central', 200, 180, { h: 1e-4 }, 'grad');
    const mom = n('momentum', 400, 50, { beta: 0.9 }, 'mom');
    const bt = n('backtrack', 600, 50, { alpha0: 1, rho: 0.5 }, 'bt');
    const update = n('update', 600, 300, { sign: 1 }, 'update');
    return {
      nodes: [
        n('x_src', 20, 220, {}, 'src'),
        grad,
        mom,
        bt,
        update,
        n('x_sink', 800, 300, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'grad', 'x'),
        e('src', 'x', 'mom', 'x'),
        e('src', 'x', 'bt', 'x'),
        e('grad', 'g', 'mom', 'g'),
        e('mom', 'v', 'bt', 'd'),
        e('src', 'x', 'update', 'x'),
        e('mom', 'v', 'update', 'd'),
        e('bt', 'alpha', 'update', 'a'),
        e('update', 'xnew', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'newton') {
    const grad = n('grad_central', 200, 150, { h: 1e-3 }, 'grad');
    const hess = n('hess_fd', 200, 320, { h: 1e-3 }, 'hess');
    const inv = n('mat_inv', 400, 320, {}, 'inv');
    const bt = n('backtrack', 600, 40, { alpha0: 1, rho: 0.5 }, 'bt');
    const mv = n('mat_vec', 600, 300, {}, 'mv');
    const update = n('update', 600, 460, { sign: 1 }, 'update');
    return {
      nodes: [
        n('x_src', 20, 260, {}, 'src'),
        grad,
        hess,
        inv,
        mv,
        bt,
        update,
        n('x_sink', 800, 460, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'grad', 'x'),
        e('src', 'x', 'hess', 'x'),
        e('hess', 'H', 'inv', 'M'),
        e('inv', 'Minv', 'mv', 'M'),
        e('grad', 'g', 'mv', 'v'),
        e('src', 'x', 'bt', 'x'),
        e('mv', 'y', 'bt', 'd'),
        e('src', 'x', 'update', 'x'),
        e('mv', 'y', 'update', 'd'),
        e('bt', 'alpha', 'update', 'a'),
        e('update', 'xnew', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'trust') {
    const grad = n(level.starterGrad || 'grad_central', 200, 150, { h: level.starterH ?? 1e-4 }, 'grad');
    const hess = n(level.starterHess || 'hess_fd', 200, 320, { h: level.starterH ?? 1e-4 }, 'hess');
    const fx = n('f', 200, 480, {}, 'fx');
    const tr = n(
      'trust_step',
      420,
      220,
      {
        delta0: level.starterDelta ?? 1,
        damp: level.starterDamp ?? 1e-6,
        eta: level.starterEta ?? 0.1,
        cap: level.starterCap ?? 8,
      },
      'tr',
    );
    return {
      nodes: [
        n('x_src', 20, 250, {}, 'src'),
        grad,
        hess,
        fx,
        tr,
        n('x_sink', 700, 220, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'grad', 'x'),
        e('src', 'x', 'hess', 'x'),
        e('src', 'x', 'fx', 'x'),
        e('src', 'x', 'tr', 'x'),
        e('grad', 'g', 'tr', 'g'),
        e('hess', 'H', 'tr', 'H'),
        e('fx', 'f', 'tr', 'fcur'),
        e('tr', 'xnew', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'bfgs') {
    const grad = n(level.starterGrad || 'grad_fwd', 200, 190, { h: level.starterH ?? 1e-4 }, 'grad');
    const bfgs = n('bfgs', 400, 190, {}, 'bfgs');
    const step = n('step_const', 600, 60, { alpha: level.starterAlpha ?? 1 }, 'step');
    const update = n('update', 600, 310, { sign: 1 }, 'update');
    return {
      nodes: [
        n('x_src', 20, 230, {}, 'src'),
        grad,
        bfgs,
        step,
        update,
        n('x_sink', 800, 310, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'grad', 'x'),
        e('src', 'x', 'bfgs', 'x'),
        e('grad', 'g', 'bfgs', 'g'),
        e('src', 'x', 'update', 'x'),
        e('bfgs', 'd', 'update', 'd'),
        e('step', 'alpha', 'update', 'a'),
        e('update', 'xnew', 'sink', 'x'),
      ],
    };
  }

  // Fallback: identity loop so something always runs.
  return {
    nodes: [n('x_src', 20, 200, {}, 'src'), n('x_sink', 300, 200, {}, 'sink')],
    edges: [e('src', 'x', 'sink', 'x')],
  };
}

export function starterGraph(level) {
  const g = buildStarter(level);
  return { channels: [], ...g, channels: g.channels || [] };
}

/* ------------------------------------------------------------------ */
/* Level data                                                          */
/* ------------------------------------------------------------------ */

// The zero-order essentials. Every level includes these; later levels add
// sensors, matrix blocks, recipes, and process tools.
const BASE_BLOCKS = [
  'f',
  'probe',
  'iter_num',
  'num_const',
  'num_add',
  'num_sub',
  'num_neg',
  'num_mul',
  'num_div',
  'num_min',
  'num_max',
  'num_cmp',
  'num_select',
  'vec_const',
  'vec_add',
  'vec_sub',
  'vec_scale',
  'vec_axpy',
  'vec_dot',
  'vec_norm',
  'vec_normalize',
  'vec_select',
  'vec_from',
  'vec_component',
  'vec_basis',
  'step_const',
  'update',
];

const SANDBOX_ESSENTIALS = [
  ...BASE_BLOCKS,
  'compass',
  'grad_fwd',
  'grad_central',
  'backtrack',
  'step_decay',
];

export const FULL_BLOCKS = [
  ...BASE_BLOCKS,
  'num_sqrt',
  'num_abs',
  'num_exp',
  'num_rand',
  'num_randn',
  'vec_mul',
  'vec_div',
  'vec_sqrt',
  'vec_abs',
  'vec_sum',
  'vec_fill',
  'vec_clip',
  'rand_vec',
  'randn_vec',
  'compass',
  'loop_done',
  'grad_fwd',
  'grad_central',
  'grad_analytic',
  'eval_grad',
  'eval_hess',
  'hess_fd',
  'backtrack',
  'step_decay',
  'trust_step',
  'mat_eye',
  'mat_inv',
  'mat_vec',
  'mat_mul',
  'mat_outer',
  'mat_add',
  'mat_sub',
  'mat_scale',
  'mat_axpy',
  'mat_transpose',
  'mat_select',
  'mat_from',
  'quad_form',
  'rank1_update',
  'momentum',
  'nesterov',
  'cg',
  'adagrad',
  'rmsprop',
  'adam',
  'bfgs',
];

export const LEVELS = [
  {
    id: 'l1',
    chapter: 1,
    name: 'Gentle Bowl',
    blurb: 'A smooth convex bowl. No derivatives required — probe, compare, descend.',
    hint: 'The starter uses Compass Search. Tune its starting step, or wire your own probe-and-move loop.',
    objective: bowl,
    bounds: { x: [-4, 4], y: [-4, 4] },
    start: [2.5, 2],
    xstar: [0, 0],
    target: 1e-3,
    budget: 80,
    maxIters: 400,
    par: [80, 35, 18],
    template: 'compass',
    blocks: [...BASE_BLOCKS, 'compass'],
    newBlocks: ['compass', 'probe', 'update'],
    note: 'Only objective evaluations cost budget. Wires and arithmetic are free.',
  },
  {
    id: 'l2',
    chapter: 1,
    name: 'Tilted Ridge',
    blurb: 'The same bowl, stretched and rotated. Axis-aligned probing starts to zig-zag.',
    hint: 'Coordinate-style search pays for its blindness here. Shrink the step and be patient — or bring slopes next chapter.',
    objective: ridge,
    bounds: { x: [-3, 3], y: [-3, 3] },
    start: [2, 2],
    xstar: [0, 0],
    target: 2e-2,
    budget: 120,
    maxIters: 500,
    par: [120, 70, 50],
    template: 'compass',
    blocks: [...BASE_BLOCKS, 'compass', 'rand_vec', 'num_rand'],
    newBlocks: ['rand_vec', 'num_rand'],
    note: 'Curvature, not distance, is the enemy. Random probing is another blind search; slopes come next chapter.',
  },
  {
    id: 'l2r',
    chapter: 1,
    name: 'Blind Search',
    blurb: 'No slope, no axes: sample a random offset and keep it only if it improves.',
    hint: 'Random search pays two evals per iteration. Tune the offset scale: too small crawls, too large thrashes.',
    objective: bowl,
    bounds: { x: [-4, 4], y: [-4, 4] },
    start: [2.5, 2],
    xstar: [0, 0],
    target: 1e-2,
    budget: 300,
    maxIters: 900,
    par: [300, 150, 120],
    template: 'random_search',
    starterDelta: 0.1,
    blocks: [...BASE_BLOCKS, 'rand_vec', 'num_rand'],
    newBlocks: ['rand_vec', 'num_rand'],
    note: 'A random probe is just f(x + d). Compare with f(x), keep the better point, repeat.',
  },
  {
    id: 'l3',
    chapter: 2,
    name: 'First Gradient',
    blurb: 'Finite differences turn three function values into a direction. Spend them wisely.',
    hint: 'Forward FD costs 3 evals per gradient. On this bowl, a step of 1.0 lands exactly at the bottom — try it.',
    objective: bowl,
    bounds: { x: [-4, 4], y: [-4, 4] },
    start: [3, 3],
    xstar: [0, 0],
    target: 1e-4,
    budget: 120,
    maxIters: 300,
    par: [120, 45, 12],
    template: 'gd',
    blocks: [...BASE_BLOCKS, 'grad_fwd'],
    newBlocks: ['grad_fwd'],
    note: 'The gradient node shares f(x) with any other node in the same iteration.',
  },
  {
    id: 'l4',
    chapter: 2,
    name: 'Rotated Valley',
    blurb: 'A long diagonal trough. A fixed step either crawls along it or explodes across it.',
    hint: 'Backtracking line search adapts the step for you. It costs evals — but far fewer than a diverging run.',
    objective: valley,
    bounds: { x: [-3.5, 3.5], y: [-3.5, 3.5] },
    start: [2.5, -1.5],
    xstar: [0, 0],
    target: 1e-4,
    budget: 240,
    maxIters: 500,
    par: [240, 95, 55],
    template: 'gd_bt',
    blocks: [...BASE_BLOCKS, 'grad_fwd', 'grad_central', 'backtrack', 'step_decay'],
    newBlocks: ['grad_central', 'backtrack', 'step_decay'],
    note: 'Central differences cost one extra eval but are far more accurate than forward differences.',
  },
  {
    id: 'l5',
    chapter: 2,
    name: 'Curved Valley',
    blurb: 'A banana-shaped basin. Plain gradient steps bounce between the walls.',
    hint: 'Add a vector channel v. Each iteration set v ← βv + g with s·v and a + b (try β ≈ 0.9), then move along v instead of g. Group a matching body to unlock Momentum.',
    objective: curvedValley,
    bounds: { x: [-2.2, 2.2], y: [-0.6, 3.2] },
    start: [-1.5, 2.25],
    xstar: [0, 0],
    target: 1e-3,
    budget: 400,
    maxIters: 900,
    par: [400, 280, 200],
    template: 'gd',
    starterAlpha: 0.1,
    blocks: [...BASE_BLOCKS, 'grad_fwd', 'grad_central', 'backtrack', 'step_decay'],
    newBlocks: [],
    note: 'State channels persist between iterations and cost nothing. Momentum is one vector channel, s·v and a + b.',
  },
  {
    id: 'v1',
    chapter: 2,
    name: 'Variant Valley',
    blurb: 'Momentum is not the only first-order upgrade. Past gradients can be reused without extra evaluations.',
    hint: 'Build Nesterov (g + βv) or conjugate gradient (g + βp). Both need vector state channels; group a matching body to unlock the recipe.',
    objective: curvedValley,
    bounds: { x: [-2.2, 2.2], y: [-0.6, 3.2] },
    start: [-1.5, 2.25],
    xstar: [0, 0],
    target: 1e-4,
    budget: 400,
    maxIters: 900,
    par: [400, 300, 240],
    template: 'gd',
    starterAlpha: 0.1,
    blocks: [...BASE_BLOCKS, 'grad_fwd', 'grad_central', 'backtrack', 'step_decay'],
    newBlocks: [],
    note: 'Nesterov looks ahead with g + βv. Conjugate gradient combines the gradient with the previous direction and restarts if it stops descending.',
  },
  {
    id: 'a1',
    chapter: 3,
    name: 'Anisotropic Bowl',
    blurb: 'Curvature differs by 40:1. One scalar step serves neither coordinate.',
    hint: 'Add a vector channel for a running second moment. Update it with g⊙g each iteration, take its square root, and divide the gradient before moving. Try β ≈ 0.9; Adam needs β₁ ≈ 0.9, β₂ ≈ 0.999, ε ≈ 1e−8.',
    objective: adaptiveBowl,
    bounds: { x: [-3.5, 3.5], y: [-3.5, 3.5] },
    start: [2.5, -1.5],
    xstar: [0, 0],
    target: 1e-4,
    budget: 400,
    maxIters: 900,
    par: [400, 320, 220],
    template: 'gd',
    starterAlpha: 0.04,
    starterGrad: 'grad_central',
    starterH: 1e-3,
    blocks: [
      'f',
      'num_const',
      'num_add',
      'num_sub',
      'num_neg',
      'num_mul',
      'num_div',
      'num_min',
      'num_max',
      'num_cmp',
      'num_select',
      'num_sqrt',
      'num_abs',
      'vec_const',
      'vec_add',
      'vec_sub',
      'vec_scale',
      'vec_dot',
      'vec_norm',
      'vec_normalize',
      'vec_select',
      'vec_from',
      'vec_component',
      'vec_basis',
      'vec_mul',
      'vec_div',
      'vec_sqrt',
      'vec_abs',
      'vec_sum',
      'vec_fill',
      'vec_clip',
      'vec_axpy',
      'grad_fwd',
      'grad_central',
      'step_const',
      'step_decay',
      'update',
    ],
    newBlocks: ['vec_mul', 'vec_div', 'vec_sqrt', 'vec_fill'],
    note: 'Per-coordinate scaling is a mechanism: add a vector channel, accumulate g⊙g, take √, divide. Group a matching body to unlock AdaGrad, RMSProp or Adam.',
  },
  {
    id: 'a2',
    chapter: 3,
    name: 'Rippled Bowl',
    blurb: 'Fine ripples ride on a badly scaled bowl. A scalar step serves one scale and chases the other.',
    hint: 'Use the same per-coordinate machinery, but smooth the moment: RMSProp or Adam with β ≈ 0.9 and ε ≈ 1e−8. Tune the global step separately.',
    objective: rough,
    bounds: { x: [-2, 2], y: [-2, 2] },
    start: [0.28, 0.28],
    xstar: [0, 0],
    target: 1e-4,
    budget: 300,
    maxIters: 900,
    par: [300, 60, 30],
    template: 'gd',
    starterAlpha: 0.02,
    starterGrad: 'grad_central',
    starterH: 1e-3,
    blocks: [
      'f',
      'num_const',
      'num_add',
      'num_sub',
      'num_neg',
      'num_mul',
      'num_div',
      'num_min',
      'num_max',
      'num_cmp',
      'num_select',
      'num_sqrt',
      'num_abs',
      'vec_const',
      'vec_add',
      'vec_sub',
      'vec_scale',
      'vec_dot',
      'vec_norm',
      'vec_normalize',
      'vec_select',
      'vec_from',
      'vec_component',
      'vec_basis',
      'vec_mul',
      'vec_div',
      'vec_sqrt',
      'vec_abs',
      'vec_sum',
      'vec_fill',
      'vec_clip',
      'vec_axpy',
      'grad_fwd',
      'grad_central',
      'step_const',
      'step_decay',
      'update',
    ],
    newBlocks: [],
    note: 'Ripples reward smoothing as well as scaling. A decaying or smoothed second moment beats a raw accumulation here.',
  },
  {
    id: 'l6',
    chapter: 4,
    name: 'Narrow Corridor',
    blurb: 'Curvature ratio 400:1. Gradient descent spends its whole budget crossing the valley.',
    hint: 'Build a Newton step: FD Hessian → 2×2 Inverse → Matrix × vector (feed it the gradient). Send that direction to Backtracking and Move in place of the raw gradient.',
    objective: corridor,
    bounds: { x: [-3, 3], y: [-3, 3] },
    start: [2, 2],
    xstar: [0, 0],
    target: 1e-6,
    budget: 110,
    maxIters: 200,
    par: [110, 40, 20],
    template: 'gd',
    starterAlpha: 0.002,
    blocks: [
      ...BASE_BLOCKS,
      'grad_fwd',
      'grad_central',
      'backtrack',
      'hess_fd',
      'mat_eye',
      'mat_inv',
      'mat_vec',
      'mat_mul',
      'mat_outer',
      'mat_add',
      'mat_sub',
      'mat_scale',
      'mat_axpy',
      'mat_transpose',
      'mat_select',
      'mat_from',
    ],
    newBlocks: ['hess_fd', 'mat_inv', 'mat_vec'],
    note: 'The FD Hessian costs 9 evals. On a quadratic it is exact, so one step reaches the bottom.',
  },
  {
    id: 'l7',
    chapter: 4,
    name: 'Rosenbrock',
    blurb: 'The classic banana valley. First-order methods crawl; curvature-aware methods walk.',
    hint: 'BFGS is a quasi-Newton block: it learns a curvature estimate from successive gradients at zero extra eval cost.',
    objective: rosenbrock,
    bounds: { x: [-2, 2], y: [-1, 3] },
    start: [-1.2, 1],
    xstar: [1, 1],
    target: 1e-4,
    budget: 400,
    maxIters: 900,
    par: [400, 250, 160],
    template: 'gd',
    starterAlpha: 0.001,
    blocks: [
      ...BASE_BLOCKS,
      'grad_fwd',
      'grad_central',
      'backtrack',
      'hess_fd',
      'mat_eye',
      'mat_inv',
      'mat_vec',
      'mat_mul',
      'mat_outer',
      'mat_add',
      'mat_sub',
      'mat_scale',
      'mat_axpy',
      'mat_transpose',
      'mat_select',
      'mat_from',
      'bfgs',
    ],
    newBlocks: ['bfgs'],
    note: 'BFGS needs a gradient and the current point. It keeps the rest in its own memory.',
  },
  {
    id: 'l8',
    chapter: 4,
    name: 'The Tight Budget',
    blurb: 'Rosenbrock again, an order of magnitude more precise, with half the budget.',
    hint: 'An analytic gradient costs 2 evals instead of 4 and never suffers differencing error. Swap it in and let BFGS finish.',
    objective: rosenbrock,
    bounds: { x: [-2, 2], y: [-1, 3] },
    start: [-1.2, 1],
    xstar: [1, 1],
    target: 1e-6,
    budget: 230,
    maxIters: 900,
    par: [230, 150, 110],
    template: 'bfgs',
    starterAlpha: 1,
    blocks: [
      ...BASE_BLOCKS,
      'grad_fwd',
      'grad_central',
      'grad_analytic',
      'eval_grad',
      'backtrack',
      'hess_fd',
      'mat_eye',
      'mat_inv',
      'mat_vec',
      'mat_mul',
      'mat_outer',
      'mat_add',
      'mat_sub',
      'mat_scale',
      'mat_axpy',
      'mat_transpose',
      'mat_select',
      'mat_from',
      'bfgs',
    ],
    newBlocks: ['grad_analytic'],
    note: 'Exactness is a resource. Analytic derivatives trade budget for precision and stability.',
  },
  {
    id: 'l9',
    chapter: 4,
    name: 'Exact Curvature',
    blurb: 'The finite-difference Hessian is a nine-evaluation stencil. The oracle can answer curvature directly.',
    hint: 'Swap the FD Hessian for Evaluate · ∇²f and the central gradient for ∇f(x). One exact Newton step costs 6 evals instead of a stencil.',
    objective: rosenbrock,
    bounds: { x: [-2, 2], y: [-1, 3] },
    start: [-1.2, 1],
    xstar: [1, 1],
    target: 1e-6,
    budget: 200,
    maxIters: 300,
    par: [200, 80, 45],
    template: 'newton',
    blocks: [
      ...BASE_BLOCKS,
      'grad_fwd',
      'grad_central',
      'grad_analytic',
      'eval_grad',
      'eval_hess',
      'hess_fd',
      'backtrack',
      'step_decay',
      'mat_eye',
      'mat_inv',
      'mat_vec',
      'mat_mul',
      'mat_outer',
      'mat_add',
      'mat_sub',
      'mat_scale',
      'mat_axpy',
      'mat_transpose',
      'mat_select',
      'mat_from',
      'bfgs',
    ],
    newBlocks: ['eval_hess'],
    note: 'Exact Hessian: 4 evals. FD Hessian: 9. Exact gradient: 2. FD central gradient: 4.',
  },
  {
    id: 'l10',
    chapter: 4,
    name: 'Trust Radius',
    blurb: 'A clamped Newton step with a model test. The radius decides how far the quadratic model can be trusted.',
    hint: 'Use the trust-region step: it damps and clamps the Newton direction, evaluates one trial, and grows or shrinks the radius from the model ratio. Swap in exact derivatives to save the stencils.',
    objective: needle,
    bounds: { x: [-2, 2], y: [-1, 3.2] },
    start: [-1.5, 2.25],
    xstar: [0, 0],
    target: 1e-3,
    budget: 200,
    maxIters: 900,
    par: [200, 140, 110],
    template: 'trust',
    starterDelta: 1,
    starterDamp: 1e-6,
    starterEta: 0.1,
    starterCap: 8,
    blocks: [
      ...BASE_BLOCKS,
      'grad_fwd',
      'grad_central',
      'grad_analytic',
      'eval_grad',
      'eval_hess',
      'hess_fd',
      'backtrack',
      'step_decay',
      'trust_step',
      'mat_eye',
      'mat_inv',
      'mat_vec',
      'quad_form',
      'rank1_update',
    ],
    newBlocks: ['trust_step', 'quad_form', 'rank1_update'],
    note: 'The trust step builds H + λI with two rank-1 updates, then uses xᵀAx to score the trial against the model.',
  },
  {
    id: 'f1',
    chapter: 5,
    name: 'Saddle',
    blurb: 'A stationary point that is not a minimum. The obvious descent may be the wrong one.',
    hint: null,
    objective: saddle,
    bounds: { x: [-2.5, 2.5], y: [-4, 4] },
    start: [0, 0],
    xstar: [0, 3.1623],
    target: -4.9,
    budget: 250,
    maxIters: 900,
    par: [250, 120, 40],
    template: 'gd',
    starterAlpha: 0.3,
    starterGrad: 'grad_central',
    sandbox: true,
    blocks: SANDBOX_ESSENTIALS,
    newBlocks: [],
    allowCustom: true,
    note: 'No hint. Diagnose the terrain and choose the method yourself.',
  },
  {
    id: 'f2',
    chapter: 5,
    name: 'Rough Bowl',
    blurb: 'A bowl covered in fine ripples. The step size decides whether you see the bowl or the noise.',
    hint: null,
    objective: rough,
    bounds: { x: [-2, 2], y: [-2, 2] },
    start: [0.28, 0.28],
    xstar: [0, 0],
    target: 1e-3,
    budget: 120,
    maxIters: 900,
    par: [120, 40, 12],
    template: 'gd',
    starterAlpha: 0.3,
    sandbox: true,
    blocks: SANDBOX_ESSENTIALS,
    newBlocks: [],
    allowCustom: true,
    note: 'No hint. Diagnose the terrain and choose the method yourself.',
  },
  {
    id: 'f3',
    chapter: 5,
    name: 'Nonsmooth V',
    blurb: 'A kink at the bottom. Derivatives are piecewise at best.',
    hint: null,
    objective: nonsmooth,
    bounds: { x: [-3, 3], y: [-3, 3] },
    start: [2, 2],
    xstar: [0, 0],
    target: 1e-3,
    budget: 400,
    maxIters: 900,
    par: [400, 320, 260],
    template: 'compass',
    sandbox: true,
    blocks: SANDBOX_ESSENTIALS,
    newBlocks: [],
    allowCustom: true,
    note: 'No hint. Diagnose the terrain and choose the method yourself.',
  },
  {
    id: 'f4',
    chapter: 5,
    name: 'Needle',
    blurb: 'A 200:1 valley and a very tight precision target. Cheap directions will not be enough.',
    hint: null,
    objective: needle,
    bounds: { x: [-2, 2], y: [-1, 3.2] },
    start: [-1.5, 2.25],
    xstar: [0, 0],
    target: 1e-8,
    budget: 300,
    maxIters: 900,
    par: [300, 230, 175],
    template: 'gd',
    starterAlpha: 0.01,
    sandbox: true,
    blocks: SANDBOX_ESSENTIALS,
    newBlocks: [],
    allowCustom: true,
    note: 'No hint. Diagnose the terrain and choose the method yourself.',
  },
  {
    id: 'f5',
    chapter: 5,
    name: 'Rosenbrock, Unplugged',
    blurb: 'The banana valley again, with the quasi-Newton block removed from the toolbox.',
    hint: null,
    objective: rosenbrock,
    bounds: { x: [-2, 2], y: [-1, 3] },
    start: [-1.2, 1],
    xstar: [1, 1],
    target: 1e-4,
    budget: 320,
    maxIters: 900,
    par: [320, 250, 160],
    template: 'gd',
    starterAlpha: 0.005,
    sandbox: true,
    blocks: SANDBOX_ESSENTIALS,
    libraryBlocks: FULL_BLOCKS.filter((id) => id !== 'bfgs'),
    newBlocks: [],
    allowCustom: true,
    note: 'No hint. The BFGS block is missing; build the method yourself or use a different one.',
  },
  {
    id: 'f6',
    chapter: 5,
    name: 'Rastrigin',
    blurb: 'A field of local minima. Blunt descent gets trapped; stochastic search may escape.',
    hint: null,
    objective: rastrigin,
    bounds: { x: [-4, 4], y: [-4, 4] },
    start: [3.5, -2.5],
    xstar: [0, 0],
    target: 5,
    budget: 400,
    maxIters: 900,
    par: [400, 220, 120],
    template: 'annealing',
    starterDelta: 3,
    starterTemp: 10,
    starterGamma: 0.99,
    sandbox: true,
    blocks: [...SANDBOX_ESSENTIALS, 'rand_vec', 'num_rand', 'num_exp', 'num_randn', 'randn_vec'],
    libraryBlocks: FULL_BLOCKS,
    newBlocks: [],
    allowCustom: true,
    note: 'No hint. Random and stochastic search; this map is a field of basins.',
  },
];

export const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

export function levelIndex(id) {
  return LEVELS.findIndex((l) => l.id === id);
}
