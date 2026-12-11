// Palette policy. Tiers are content metadata; the full library is derived from
// the block registry so a new non-internal block appears automatically.

import { BLOCKS } from './blocks.js';

// The zero-order essentials every campaign level can rely on.
export const BASE_BLOCKS = [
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

// The default zero-order palette for Workshop levels.
export const SANDBOX_ESSENTIALS = [
  ...BASE_BLOCKS,
  'compass',
  'grad_fwd',
  'grad_central',
  'backtrack',
  'step_decay',
];

// Everything the player can ever place. Internal helpers, managed state nodes
// and the x boundary are engine plumbing, not palette items.
export const FULL_BLOCKS = Object.keys(BLOCKS).filter((id) => {
  const def = BLOCKS[id];
  if (!def || def.special || def.internal) return false;
  if (id.startsWith('state_src_') || id.startsWith('state_sink_')) return false;
  return true;
});
