// Starter graph builders. A level selects a template and supplies params;
// adding a level that reuses a template needs no builder changes.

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
  if (level.template === 'probe_scaffold' || level.template === 'probe_fixed') {
    const f = n('f', 200, 60, {}, 'f');
    const d = n(
      'vec_const',
      200,
      160,
      { x: level.starterDirX ?? -0.5, y: level.starterDirY ?? 0 },
      'd',
    );
    const add = n('vec_add', 420, 160, {}, 'add');
    const probe = n('probe', 640, 160, {}, 'probe');
    const nodes = [n('x_src', 20, 200, {}, 'src'), f, d, add, probe];
    const edges = [
      e('src', 'x', 'f', 'x'),
      e('src', 'x', 'add', 'a'),
      e('d', 'v', 'add', 'b'),
      e('src', 'x', 'probe', 'x'),
      e('d', 'v', 'probe', 'd'),
    ];
    if (level.template === 'probe_scaffold') {
      // The probe is evaluated but not used yet: the player wires the accept.
      nodes.push(n('x_sink', 860, 200, {}, 'sink'));
      edges.push(e('src', 'x', 'sink', 'x'));
    } else {
      const cmp = n('num_cmp', 860, 60, {}, 'cmp');
      const sel = n('vec_select', 1080, 160, {}, 'sel');
      nodes.push(cmp, sel, n('x_sink', 1300, 160, {}, 'sink'));
      edges.push(
        e('probe', 'f', 'cmp', 'a'),
        e('f', 'f', 'cmp', 'b'),
        e('cmp', 'v', 'sel', 'c'),
        e('add', 'v', 'sel', 'a'),
        e('src', 'x', 'sel', 'b'),
        e('sel', 'v', 'sink', 'x'),
      );
    }
    return { nodes, edges };
  }

  if (level.template === 'probe_axes') {
    const f = n('f', 220, 40, {}, 'f');
    const hx = n('num_const', 220, 140, { v: -(level.starterStep ?? 0.5) }, 'hx');
    const hy = n('num_const', 220, 240, { v: -(level.starterStep ?? 0.5) }, 'hy');
    const bx = n('vec_basis', 420, 140, { axis: 0 }, 'bx');
    const by = n('vec_basis', 420, 240, { axis: 1 }, 'by');
    const ax = n('vec_add', 620, 100, {}, 'ax');
    const ay = n('vec_add', 620, 240, {}, 'ay');
    const px = n('probe', 820, 100, {}, 'px');
    const py = n('probe', 820, 240, {}, 'py');
    const cmp = n('num_cmp', 1020, 170, {}, 'cmp');
    const selX = n('vec_select', 1220, 100, {}, 'selX');
    const selF = n('num_select', 1220, 240, {}, 'selF');
    const cmpF = n('num_cmp', 1420, 170, {}, 'cmpF');
    const accX = n('vec_select', 1620, 100, {}, 'accX');
    return {
      nodes: [
        n('x_src', 20, 200, {}, 'src'),
        f,
        hx,
        hy,
        bx,
        by,
        ax,
        ay,
        px,
        py,
        cmp,
        selX,
        selF,
        cmpF,
        accX,
        n('x_sink', 1860, 400, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'f', 'x'),
        e('hx', 'v', 'bx', 'h'),
        e('hy', 'v', 'by', 'h'),
        e('src', 'x', 'ax', 'a'),
        e('bx', 'v', 'ax', 'b'),
        e('src', 'x', 'ay', 'a'),
        e('by', 'v', 'ay', 'b'),
        e('ax', 'v', 'px', 'x'),
        e('bx', 'v', 'px', 'd'),
        e('ay', 'v', 'py', 'x'),
        e('by', 'v', 'py', 'd'),
        e('px', 'f', 'cmp', 'a'),
        e('py', 'f', 'cmp', 'b'),
        e('cmp', 'v', 'selX', 'c'),
        e('ax', 'v', 'selX', 'a'),
        e('ay', 'v', 'selX', 'b'),
        e('cmp', 'v', 'selF', 'c'),
        e('px', 'f', 'selF', 'a'),
        e('py', 'f', 'selF', 'b'),
        e('selF', 'v', 'cmpF', 'a'),
        e('f', 'f', 'cmpF', 'b'),
        e('cmpF', 'v', 'accX', 'c'),
        e('selX', 'v', 'accX', 'a'),
        e('src', 'x', 'accX', 'b'),
        level.starterAcceptUnwired
          ? e('src', 'x', 'sink', 'x')
          : e('accX', 'v', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'probe_axis') {
    const f = n('f', 220, 60, {}, 'f');
    const h = n('num_const', 220, 160, { v: -(level.starterStep ?? 0.5) }, 'h');
    const b = n('vec_basis', 420, 160, { axis: level.starterAxis ?? 0 }, 'b');
    const add = n('vec_add', 620, 120, {}, 'add');
    const probe = n('probe', 820, 120, {}, 'probe');
    const cmp = n('num_cmp', 1020, 120, {}, 'cmp');
    const sel = n('vec_select', 1220, 80, {}, 'sel');
    return {
      nodes: [
        n('x_src', 20, 200, {}, 'src'),
        f,
        h,
        b,
        add,
        probe,
        cmp,
        sel,
        n('x_sink', 1440, 80, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'f', 'x'),
        e('h', 'v', 'b', 'h'),
        e('src', 'x', 'add', 'a'),
        e('b', 'v', 'add', 'b'),
        e('src', 'x', 'probe', 'x'),
        e('b', 'v', 'probe', 'd'),
        e('probe', 'f', 'cmp', 'a'),
        e('f', 'f', 'cmp', 'b'),
        e('cmp', 'v', 'sel', 'c'),
        e('add', 'v', 'sel', 'a'),
        e('src', 'x', 'sel', 'b'),
        e('sel', 'v', 'sink', 'x'),
      ],
    };
  }

  if (level.template === 'line_search') {
    const dir = n('vec_const', 220, 160, { x: level.starterDirX ?? 1, y: level.starterDirY ?? 0 }, 'dir');
    const step = n('step_const', 440, 220, { alpha: level.starterAlpha ?? 3 }, 'step');
    const update = n('update', 660, 140, { sign: 1 }, 'update');
    return {
      nodes: [
        n('x_src', 20, 200, {}, 'src'),
        dir,
        step,
        update,
        n('x_sink', 900, 140, {}, 'sink'),
      ],
      edges: [
        e('src', 'x', 'update', 'x'),
        e('dir', 'v', 'update', 'd'),
        e('step', 'alpha', 'update', 'a'),
        e('update', 'xnew', 'sink', 'x'),
      ],
    };
  }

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
    const grad = n(level.starterGrad || 'grad_central', 210, 170, { h: level.starterH ?? 1e-4 }, 'grad');
    const bt = n('backtrack', 430, 40, { alpha0: level.starterAlpha ?? 1, rho: level.starterRho ?? 0.5 }, 'bt');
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

/** Stable identity for a level's starter, used to invalidate stale saved solvers. */
export function starterKey(level) {
  const params = Object.keys(level || {})
    .filter((k) => k.startsWith('starter') && k !== 'starterVersion')
    .sort()
    .map((k) => `${k}=${level[k]}`)
    .join(',');
  return `${level?.template || 'none'}|${level?.starterVersion ?? 1}|${params}`;
}

