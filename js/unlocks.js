// Pure tool-availability rules. Kept out of the DOM shell so they can be tested
// headlessly: campaign levels are Essentials + discovered recipes; Field Tests
// are Sandbox levels with a full Library plus custom blocks and recipes.

import { FULL_BLOCKS } from './levels.js';

export function isSandboxLevel(level) {
  return !!level?.sandbox;
}

export function availableBlockIds(level, { recipes = [], custom = [] } = {}) {
  const ids = new Set();
  if (!level) return ids;
  if (isSandboxLevel(level)) {
    for (const id of level.libraryBlocks || FULL_BLOCKS) ids.add(id);
    for (const id of custom) ids.add(id);
  } else {
    for (const id of level.blocks || []) ids.add(id);
  }
  for (const id of recipes) ids.add(id);
  return ids;
}
