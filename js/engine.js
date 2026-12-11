// Oracle (evaluation accounting), graph execution, and the iteration driver.

import { getBlockDef, getCustomDef } from './custom.js';
import { materializeChannels, materializeNodes } from './composite.js';
import { makeRng, norm, norm2, sub } from './math.js';

export class BudgetError extends Error {
  constructor() {
    super('evaluation budget exhausted');
    this.name = 'BudgetError';
  }
}

const pointKey = (p) => `${p[0]}|${p[1]}`;

// What an evaluation returns, and what it costs. There is one ledger; every
// budget-touching block goes through `query`. Order 0 is the plain function
// evaluation; orders 1 and 2 are the oracle's exact derivative modes.
export const EVAL_ORDER = { value: 0, gradient: 1, hessian: 2 };
export const EVAL_COST = [1, 2, 4];

function cloneInit(init, type) {
  if (type === 'vec') return Array.isArray(init) ? [...init] : [0, 0];
  if (type === 'mat') return Array.isArray(init) ? init.map((r) => [...r]) : [[1, 0], [0, 1]];
  return typeof init === 'number' ? init : 0;
}

export class Oracle {
  constructor(level, budget) {
    this.level = level;
    this.budget = budget;
    this.used = 0;
    this.memo = new Map();
    this.probes = [];
  }

  reset() {
    this.used = 0;
    this.memo = new Map();
    this.probes = [];
  }

  beginIteration() {
    this.memo = new Map();
    this.probes = [];
  }

  _charge(n) {
    if (this.used + n > this.budget) throw new BudgetError();
    this.used += n;
  }

  /**
   * One evaluation request. `order` selects value / gradient / Hessian; each
   * is memoised separately because each is a distinct oracle query.
   */
  query(point, order = 0, kind = 'f') {
    const o =
      order === EVAL_ORDER.gradient || order === EVAL_ORDER.hessian ? order : EVAL_ORDER.value;
    const cost = EVAL_COST[o];
    const finite = point && Number.isFinite(point[0]) && Number.isFinite(point[1]);
    if (!finite) {
      this._charge(cost);
      if (o === 1) return [NaN, NaN];
      if (o === 2) return [[NaN, NaN], [NaN, NaN]];
      return NaN;
    }
    const key = `e${o}:${pointKey(point)}`;
    const hit = this.memo.get(key);
    if (hit) return hit.value;
    this._charge(cost);
    let value;
    if (o === 1) value = this.level.objective.grad(point[0], point[1]);
    else if (o === 2) value = this.level.objective.hess(point[0], point[1]);
    else value = this.level.objective.f(point[0], point[1]);
    this.memo.set(key, { value });
    if (o === 0) this.probes.push({ x: point[0], y: point[1], f: value, kind });
    return value;
  }

  /** Compatibility shorthands for the order-0 evaluation. */
  eval(point, kind = 'f') {
    return this.query(point, 0, kind);
  }
}

/* ------------------------------------------------------------------ */
/* Graph helpers                                                       */
/* ------------------------------------------------------------------ */

export function nodeMap(graph) {
  return new Map(graph.nodes.map((n) => [n.id, n]));
}

export function portExists(node, side, portKey) {
  const def = getBlockDef(node?.block);
  if (!def) return false;
  const list = side === 'in' ? def.inputs || [] : def.outputs || [];
  return list.some((p) => p.key === portKey);
}

/** Kahn topological sort. Returns { order, error }. */
export function topoSort(graph) {
  const ids = new Set(graph.nodes.map((n) => n.id));
  for (const ed of graph.edges) {
    if (!ids.has(ed.from) || !ids.has(ed.to)) {
      return { order: [], error: 'Edge references a missing node.' };
    }
  }
  const indeg = new Map(graph.nodes.map((n) => [n.id, 0]));
  const outs = new Map(graph.nodes.map((n) => [n.id, []]));
  for (const ed of graph.edges) {
    indeg.set(ed.to, (indeg.get(ed.to) || 0) + 1);
    outs.get(ed.from).push(ed.to);
  }
  const queue = [...indeg.entries()].filter(([, d]) => d === 0).map(([id]) => id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const to of outs.get(id) || []) {
      indeg.set(to, indeg.get(to) - 1);
      if (indeg.get(to) === 0) queue.push(to);
    }
  }
  if (order.length !== graph.nodes.length) {
    return { order: [], error: 'The graph contains a cycle.' };
  }
  return { order, error: null };
}

/** Returns a list of human-readable problems; empty means the graph can run. */
export function validateGraph(graph) {
  const problems = [];
  const byId = nodeMap(graph);
  if (!byId.has('src')) problems.push({ type: 'missing', message: 'Missing "Current x" source node.' });
  if (!byId.has('sink')) problems.push({ type: 'missing', message: 'Missing "Next x" sink node.' });

  for (const n of graph.nodes) {
    const def = getBlockDef(n.block);
    if (!def) {
      problems.push({ type: 'block', node: n.id, message: `Unknown block "${n.block}".` });
      continue;
    }
    if (def.custom && !getCustomDef(n.block)) {
      problems.push({ type: 'block', node: n.id, message: `Missing custom block "${n.block}".` });
      continue;
    }
    for (const port of def.inputs || []) {
      if (port.optional) continue;
      const ed = graph.edges.find((e) => e.to === n.id && e.toPort === port.key);
      if (!ed) {
        problems.push({
          type: 'input',
          node: n.id,
          port: port.key,
          message: `${def.name}: input "${port.label}" is unconnected.`,
        });
      } else if (!portExists(byId.get(ed.from), 'out', ed.fromPort)) {
        problems.push({ type: 'edge', node: n.id, message: `${def.name}: invalid source port.` });
      }
    }
    for (const port of def.outputs || []) {
      const ed = graph.edges.find((e) => e.from === n.id && e.fromPort === port.key);
      if (!ed && !def.special) {
        // Unused outputs are fine; nothing to report.
      }
    }
  }

  const sink = byId.get('sink');
  if (sink) {
    const connected = graph.edges.some((e) => e.to === 'sink' && e.toPort === 'x');
    if (!connected) problems.push({ type: 'sink', message: 'Connect something to "Next x".' });
  }

  const { error } = topoSort(graph);
  if (error) problems.push({ type: 'cycle', message: error });
  return problems;
}

const compoundStack = new Set();

// One executor for both custom blocks and built-in composite blocks. A
// definition is plain data: { channels, nodes, edges, inputs, outputs }.
function executeCompoundBlock(def, ctx, inputValues, node, guardKey) {
  if (compoundStack.has(guardKey)) throw new Error(`Recursive composite block "${def.name || guardKey}".`);
  if (compoundStack.size > 8) throw new Error('Composite block nesting is too deep.');
  compoundStack.add(guardKey);
  try {
    const scope = `cb:${node.id}:`;
    const channels = materializeChannels(def.channels, node.params);
    const nodes = materializeNodes(def.nodes, node.params);
    const subCtx = {
      ...ctx,
      f: def.probeKind ? (p, kind) => ctx.f(p, kind || def.probeKind) : ctx.f,
      getState: (key, init) => ctx.getState(scope + key, init),
      setState: (key, value) => ctx.setState(scope + key, value),
      channel: (id) => {
        const ch = channels.find((c) => c.id === id);
        return ctx.getState(scope + 'ch:' + id, cloneInit(ch?.init, ch?.type));
      },
    };

    const seeds = {};
    for (const p of def.inputs || []) {
      for (const t of p.targets || []) {
        if (!seeds[t.node]) seeds[t.node] = {};
        seeds[t.node][t.port] = inputValues[p.key];
      }
    }

    const values = executeGraph({ nodes, edges: def.edges || [], channels }, subCtx, { seeds });

    for (const ch of channels) {
      const sink = nodes.find(
        (n) => n.block === `state_sink_${ch.type}` && n.params?.channel === ch.id,
      );
      const v = sink ? values[sink.id]?.value : undefined;
      if (v !== undefined) ctx.setState(scope + 'ch:' + ch.id, v);
    }

    const out = {};
    for (const p of def.outputs || []) {
      out[p.key] = values[p.source.node]?.[p.source.port];
    }
    return out;
  } finally {
    compoundStack.delete(guardKey);
  }
}

const CONTROL_MAX_ITER = 64;

/**
 * Control blocks own a body graph and run it with local state. `loop` runs the
 * body until its `done` output is positive or `maxIterParam` is reached;
 * `setup`, if present, runs once and its outputs are added to the body inputs.
 * `if` runs one of two bodies based on `cond`.
 */
function executeControlBlock(def, ctx, inputValues, node) {
  const control = def.control;
  const actx = def.probeKind
    ? { ...ctx, f: (p, kind) => ctx.f(p, kind || def.probeKind) }
    : ctx;

  if (control.kind === 'if') {
    const branch = (inputValues[control.condKey || 'cond'] || 0) > 0 ? control.then : control.else;
    if (!branch) return {};
    return executeCompoundBlock(
      branch,
      actx,
      inputValues,
      { ...node, id: `${node.id}:if` },
      `${def.id}:if`,
    );
  }

  if (control.kind !== 'loop') throw new Error(`Unknown control kind "${control.kind}".`);

  const vars = { ...inputValues };
  if (control.setup) {
    const setupOut = executeCompoundBlock(
      control.setup,
      actx,
      inputValues,
      { ...node, id: `${node.id}:setup` },
      `${def.id}:setup`,
    );
    Object.assign(vars, setupOut);
  }

  const rawMax = control.maxIterParam ? node.params?.[control.maxIterParam] : control.maxIter;
  const fallback = control.maxIter ?? 20;
  const maxIter = Math.min(
    CONTROL_MAX_ITER,
    Math.max(1, Math.round(Number.isFinite(rawMax) ? rawMax : fallback)),
  );

  const local = {};
  const bodyNode = { ...node, id: `${node.id}:body` };
  const loopCtx = {
    ...actx,
    getState: (key, init) => (key in local ? local[key] : init),
    setState: (key, value) => {
      local[key] = value;
    },
  };

  let out = {};
  for (let k = 0; k < maxIter; k++) {
    out = executeCompoundBlock(control.body, loopCtx, vars, bodyNode, `${def.id}:body`);
    if (out.done !== undefined && out.done > 0) break;
  }
  const result = { ...out };
  delete result.done;
  return result;
}

/**
 * Runs a definition-like object (composite/custom body) for several steps with
 * persistent local state. This is the sandbox used for recipe recognition; it
 * never touches the level budget or the oracle.
 */
export function runDefinition(def, inputSteps, params = {}, options = {}) {
  const state = {};
  const oracle = options.oracle || null;
  const unsupported = () => {
    throw new Error('recipe recognition does not evaluate this oracle mode');
  };
  const ctx = {
    getState: (key, init) => (key in state ? state[key] : init),
    setState: (key, value) => {
      state[key] = value;
    },
    query: (p, order) => {
      if (order === 0 && oracle?.f) return oracle.f(p);
      if (order === 1 && oracle?.grad) return oracle.grad(p);
      if (order === 2 && oracle?.hess) return oracle.hess(p);
      return unsupported();
    },
    f: (p) => (oracle?.f ? oracle.f(p) : unsupported()),
    grad: (p) => (oracle?.grad ? oracle.grad(p) : unsupported()),
    hess: (p) => (oracle?.hess ? oracle.hess(p) : unsupported()),
    random: makeRng(0x5eed),
  };
  const node = { id: 'recipe', params };
  const out = [];
  for (const inputs of inputSteps) {
    if (def.control) {
      out.push(executeControlBlock({ ...def, id: def.id || 'recipe' }, ctx, inputs, node));
    } else {
      out.push(executeCompoundBlock(def, ctx, inputs, node, `recipe:${def.id || 'anon'}`));
    }
  }
  return out;
}

/** Executes the DAG once. `values[nodeId][port]` is the result. */
export function executeGraph(graph, ctx, options = {}) {
  const { order, error } = topoSort(graph);
  if (error) throw new Error(error);
  const byId = nodeMap(graph);
  const inputsByNode = new Map();
  for (const ed of graph.edges) {
    if (!inputsByNode.has(ed.to)) inputsByNode.set(ed.to, new Map());
    inputsByNode.get(ed.to).set(ed.toPort, ed);
  }
  const seeds = options.seeds || null;
  const values = {};
  for (const id of order) {
    const node = byId.get(id);
    const def = getBlockDef(node.block);
    if (!def) throw new Error(`Unknown block "${node.block}".`);
    const inp = {};
    const edgeMap = inputsByNode.get(id);
    if (edgeMap) {
      for (const [portKey, ed] of edgeMap) {
        const srcVals = values[ed.from];
        inp[portKey] = srcVals ? srcVals[ed.fromPort] : undefined;
      }
    }
    if (seeds && seeds[id]) Object.assign(inp, seeds[id]);
    let out;
    if (def.custom) {
      const customDef = getCustomDef(def.id);
      if (!customDef) throw new Error(`Missing custom block "${def.id}".`);
      if (customDef.control) {
        out = executeControlBlock({ ...customDef, id: def.id }, ctx, inp, node);
      } else {
        out = executeCompoundBlock(customDef, ctx, inp, node, def.id);
      }
    } else if (def.control) {
      out = executeControlBlock(def, ctx, inp, node);
    } else if (def.composite) {
      out = executeCompoundBlock(def.composite, ctx, inp, node, def.id);
    } else {
      out = def.compute ? def.compute(ctx, inp, node.params || {}, node) || {} : {};
    }
    values[id] = out;
  }
  return values;
}

/* ------------------------------------------------------------------ */
/* Iteration driver                                                    */
/* ------------------------------------------------------------------ */

export class Engine {
  constructor(level, graph) {
    this.level = level;
    this.graph = graph;
    this.channels = graph.channels || [];
    this.oracle = new Oracle(level, level.budget);
    this.reset();
  }

  reset() {
    this.x = [...this.level.start];
    this.iter = 0;
    this.state = {};
    for (const ch of this.channels) {
      this.state[`ch:${ch.id}`] = cloneInit(ch.init, ch.type);
    }
    this.steps = [];
    this.status = 'ready';
    this.stall = 0;
    this.rng = makeRng(this.level.seed ?? 0xc0ffee);
    this.error = null;
    this.oracle.reset();
    this.f = this.level.objective.f(this.x[0], this.x[1]);
  }

  get used() {
    return this.oracle.used;
  }

  get budget() {
    return this.level.budget;
  }

  get done() {
    return !(this.status === 'ready' || this.status === 'running');
  }

  step() {
    if (this.done) return false;
    if (this.iter >= this.level.maxIters) {
      this.status = 'maxiter';
      return false;
    }

    this.oracle.beginIteration();
    const usedBefore = this.oracle.used;
    const prevState = this.state;
    const nextState = { ...prevState };
    const self = this;
    const ctx = {
      x: this.x,
      iter: this.iter,
      query: (p, order, kind) => self.oracle.query(p, order, kind),
      f: (p, kind) => self.oracle.query(p, 0, kind),
      grad: (p) => self.oracle.query(p, 1),
      hess: (p) => self.oracle.query(p, 2),
      getState: (key, init) => (key in prevState ? prevState[key] : init),
      setState: (key, value) => {
        nextState[key] = value;
      },
      channel: (id) => prevState[`ch:${id}`],
      random: () => this.rng(),
    };

    let values;
    try {
      values = executeGraph(this.graph, ctx);
    } catch (err) {
      if (err instanceof BudgetError) {
        this.status = 'budget';
        this.steps.push({
          iter: this.iter,
          xBefore: [...this.x],
          xAfter: [...this.x],
          fAfter: this.f,
          evalsBefore: usedBefore,
          evalsAfter: this.oracle.used,
          probes: this.oracle.probes.slice(),
          values: null,
          stepLen: 0,
          error: 'budget',
        });
        this.error = 'budget';
        return false;
      }
      this.status = 'error';
      this.error = err?.message || String(err);
      return false;
    }

    // Collect state-channel sinks after the whole graph has run.
    for (const ch of this.channels) {
      const sink = this.graph.nodes.find(
        (n) => n.block === `state_sink_${ch.type}` && n.params?.channel === ch.id,
      );
      const v = sink ? values[sink.id]?.value : undefined;
      if (v !== undefined) nextState[`ch:${ch.id}`] = v;
    }

    const out = values['sink'];
    const nextX = out?.x;
    if (!nextX || !Number.isFinite(nextX[0]) || !Number.isFinite(nextX[1])) {
      this.status = 'diverged';
      this.error = 'Next x is not a finite point.';
      return false;
    }

    const fAfter = this.level.objective.f(nextX[0], nextX[1]);
    const stepLen = norm(sub(nextX, this.x));
    this.steps.push({
      iter: this.iter,
      xBefore: [...this.x],
      xAfter: [...nextX],
      fAfter,
      evalsBefore: usedBefore,
      evalsAfter: this.oracle.used,
      probes: this.oracle.probes.slice(),
      values,
      stepLen,
      error: null,
    });

    this.x = [...nextX];
    this.state = nextState;
    this.f = fAfter;
    this.iter += 1;

    if (!Number.isFinite(fAfter) || norm2(nextX) > 1e12) {
      this.status = 'diverged';
      this.error = 'The iterate left the map.';
      return true;
    }
    if (fAfter <= this.level.target) {
      this.status = 'target';
      return true;
    }
    if (stepLen < 1e-12) {
      this.stall += 1;
      if (this.stall >= 8) {
        this.status = 'stalled';
        this.error = 'The iterate stopped moving.';
        return true;
      }
    } else {
      this.stall = 0;
    }
    if (this.iter >= this.level.maxIters) {
      this.status = 'maxiter';
      return true;
    }
    this.status = 'running';
    return true;
  }

  runAll() {
    let guard = 0;
    while (!this.done && guard < this.level.maxIters + 5) {
      this.step();
      guard += 1;
    }
    return this;
  }

  result() {
    const steps = this.steps;
    const last = steps.length ? steps[steps.length - 1] : null;
    const finalX = last && !last.error ? last.xAfter : this.x;
    const finalF = this.level.objective.f(finalX[0], finalX[1]);
    const g = this.level.objective.grad(finalX[0], finalX[1]);
    return {
      status: this.status,
      target: this.level.target,
      reached: this.status === 'target' || finalF <= this.level.target,
      evals: this.oracle.used,
      budget: this.level.budget,
      iterations: steps.filter((s) => !s.error).length,
      finalX,
      finalF,
      gradNorm: norm(g),
      error: this.error,
      steps,
    };
  }
}
