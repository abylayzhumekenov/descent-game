// Pure tool-availability rules. Kept out of the DOM shell so they can be tested
// headlessly: campaign levels are Essentials plus their own introduced blocks;
// Workshop levels have a full Library plus custom blocks and discovered recipes.

import { FULL_BLOCKS } from './palettes.js';

export function isWorkshopLevel(level) {
  return !!level?.sandbox;
}

export function availableBlockIds(level, { recipes = [], custom = [] } = {}) {
  const ids = new Set();
  if (!level) return ids;
  if (isWorkshopLevel(level)) {
    for (const id of level.libraryBlocks || FULL_BLOCKS) ids.add(id);
    for (const id of custom) ids.add(id);
    for (const id of recipes) ids.add(id);
  } else {
    // Campaign is Essentials plus the blocks the level itself introduces.
    // Discovered recipes and custom blocks live in the Workshop.
    for (const id of level.blocks || []) ids.add(id);
  }
  return ids;
}
