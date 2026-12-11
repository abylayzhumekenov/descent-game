// Named recipes are sugar at the optimizer layer. Recognition is behavioural:
// a candidate definition is run in a sandbox for several steps and compared to
// the canonical definition. Structural layout, node ids and wiring style do not
// matter, only the transition function.

import { BLOCKS } from './blocks.js';
import { runDefinition } from './engine.js';

const VEC_STEPS = [
  [1, 2],
  [0.5, -1],
  [-2, 0.3],
  [3, -0.7],
  [-1.5, 1.2],
];

export const RECIPES = [
  {
    id: 'momentum',
    blockId: 'momentum',
    name: 'Momentum',
    layer: 'Optimizer',
    lesson:
      'Reuse the previous direction as a velocity. The step keeps moving through flat and curved regions instead of restarting from the gradient each iteration.',
    variants: [{ beta: 0.8 }, { beta: 0.9 }, { beta: 0.95 }],
  },
  {
    id: 'nesterov',
    blockId: 'nesterov',
    name: 'Nesterov momentum',
    layer: 'Optimizer',
    lesson:
      'Look ahead before measuring the gradient: g + βv. The correction reduces overshoot on curved valleys.',
    variants: [{ beta: 0.8 }, { beta: 0.9 }, { beta: 0.95 }],
  },
  {
    id: 'cg',
    blockId: 'cg',
    name: 'Conjugate gradient',
    layer: 'Optimizer',
    lesson:
      'Combine the new gradient with the previous direction. A restart keeps the direction descending when curvature changes.',
    variants: [{}],
  },
  {
    id: 'adagrad',
    blockId: 'adagrad',
    name: 'AdaGrad',
    layer: 'Optimizer',
    lesson:
      'Divide each coordinate by the square root of its accumulated squared gradient. Coordinates that have moved a lot take smaller steps.',
    variants: [{ eps: 1e-8 }],
  },
  {
    id: 'rmsprop',
    blockId: 'rmsprop',
    name: 'RMSProp',
    layer: 'Optimizer',
    lesson:
      'Replace the full accumulation with a decaying average of squared gradients, so old curvature is slowly forgotten.',
    variants: [
      { beta: 0.9, eps: 1e-8 },
      { beta: 0.8, eps: 1e-8 },
    ],
  },
  {
    id: 'adam',
    blockId: 'adam',
    name: 'Adam',
    layer: 'Optimizer',
    lesson:
      'Combine momentum with a decaying second moment, then bias-correct both. It behaves like a normalized momentum step.',
    variants: [{ beta1: 0.9, beta2: 0.999, eps: 1e-8 }],
  },
  {
    id: 'backtrack',
    blockId: 'backtrack',
    name: 'Backtracking line search',
    layer: 'Step',
    lesson:
      'Shrink the step until the trial improves. A line search trades evaluations for stability and adapts the step to the local slope.',
    inputSets: [
      [
        [1, 1],
        [2, 2],
      ],
      [
        [1, -1],
        [1, -1],
      ],
      [
        [0.5, 0.2],
        [-1, 0.5],
      ],
      [
        [-0.7, 1.3],
        [1.2, 0.4],
      ],
    ],
    oracle: ([x, y]) => 0.5 * (x * x + y * y),
    variants: [
      { alpha0: 1, rho: 0.5, c: 1e-4, maxIter: 20 },
      { alpha0: 0.5, rho: 0.5, c: 1e-4, maxIter: 20 },
      { alpha0: 1, rho: 0.8, c: 1e-4, maxIter: 20 },
    ],
  },
];

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

function sameTypes(a, b) {
  return a.length === b.length && a.every((p, i) => p.type === b[i].type);
}

function makeSteps(keys) {
  return VEC_STEPS.map((v) => {
    const step = {};
    for (const key of keys) step[key] = [...v];
    return step;
  });
}

function makeInputSteps(def, recipe) {
  const inputs = def.inputs.map((p) => p.key);
  if (recipe.inputSets) {
    return recipe.inputSets.map((values) => {
      const step = {};
      inputs.forEach((key, i) => {
        step[key] = Array.isArray(values[i]) ? [...values[i]] : values[i];
      });
      return step;
    });
  }
  if (inputs.length !== 1) return null;
  return makeSteps(inputs);
}

function close(a, b, tol = 1e-4) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => close(v, b[i], tol));
  }
  if (typeof a === 'number' && typeof b === 'number') {
    const scale = Math.max(1, Math.abs(a), Math.abs(b));
    return Math.abs(a - b) <= tol * scale;
  }
  return Object.is(a, b);
}

/**
 * Returns the matching recipe for a custom definition, or null. A definition
 * is the shape produced by groupSelection/makeLoopBlock: { channels, nodes,
 * edges, inputs, outputs, control? }. Recognition is behavioural and covers
 * both DAG recipes and loop/control recipes.
 */
export function detectRecipe(def) {
  if (!def || !Array.isArray(def.inputs) || !Array.isArray(def.outputs)) return null;
  for (const recipe of RECIPES) {
    const block = BLOCKS[recipe.blockId];
    if (!block) continue;
    const canonical = block.composite || (block.control ? block : null);
    if (!canonical) continue;
    if (!sameTypes(def.inputs, block.inputs)) continue;
    if (!sameTypes(def.outputs, block.outputs)) continue;

    const candidateSteps = makeInputSteps(def, recipe);
    const canonSteps = makeInputSteps(block, recipe);
    if (!candidateSteps || !canonSteps) continue;
    const defaults = Object.fromEntries((block.params || []).map((p) => [p.key, p.default]));
    const options = recipe.oracle ? { oracle: { f: recipe.oracle } } : {};

    try {
      const candidateOut = runDefinition(def, candidateSteps, {}, options);
      for (const variant of recipe.variants || [{}]) {
        const canonOut = runDefinition(canonical, canonSteps, { ...defaults, ...variant }, options);
        const ok = candidateOut.every((step, i) =>
          def.outputs.every((p, j) =>
            close(step[p.key], canonOut[i][block.outputs[j].key]),
          ),
        );
        if (ok) return recipe;
      }
    } catch {
      /* unsupported oracle mode or malformed candidate */
    }
  }
  return null;
}
