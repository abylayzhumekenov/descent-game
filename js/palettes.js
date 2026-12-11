// Palette policy. The working grammar is always available; named sugar and
// composites are introduced by levels. The Workshop library is derived from the
// block registry so a new non-internal block appears automatically.

import { BLOCKS } from './blocks.js';

// The minimal working grammar for probe / compare / accept / move. These are
// always available in campaign levels.
export const CORE_BLOCKS = [
  'f',
  'probe',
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
  'vec_select',
  'vec_from',
  'vec_component',
  'step_const',
  'update',
];

// Primitive extensions that are always reachable, but do not clutter the
// intro palette. They are shown under a foldable "More primitives" section.
export const EXTRA_PRIMITIVES = [
  'iter_num',
  'num_sqrt',
  'num_abs',
  'num_exp',
  'vec_axpy',
  'vec_dot',
  'vec_norm',
  'vec_normalize',
];

// Backwards-compatible name: campaign levels used to spread BASE_BLOCKS.
export const BASE_BLOCKS = CORE_BLOCKS;

// The default palette for Workshop levels. The rest is the Library.
export const SANDBOX_ESSENTIALS = [
  ...CORE_BLOCKS,
  ...EXTRA_PRIMITIVES,
  'compass',
  'grad_fwd',
  'grad_central',
  'backtrack',
  'step_decay',
  // Stochastic search is core to the Workshop, so the random sources are
  // visible in the Essentials tier rather than buried in the Library.
  'rand_vec',
  'randn_vec',
  'num_rand',
  'num_randn',
];

// Everything the player can ever place. Internal helpers, managed state nodes
// and the x boundary are engine plumbing, not palette items.
export const FULL_BLOCKS = Object.keys(BLOCKS).filter((id) => {
  const def = BLOCKS[id];
  if (!def || def.special || def.internal) return false;
  if (id.startsWith('state_src_') || id.startsWith('state_sink_')) return false;
  return true;
});
