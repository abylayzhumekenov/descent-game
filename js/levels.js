// Public facade for level data. The implementation is split into objectives
// (pure math), palettes (tool tiers), starters (graph builders) and curriculum
// (chapter/level data). Import from here.

export { CHAPTERS, LEVELS, LEVEL_BY_ID, levelIndex } from './curriculum.js';
export { BASE_BLOCKS, CORE_BLOCKS, EXTRA_PRIMITIVES, SANDBOX_ESSENTIALS, FULL_BLOCKS } from './palettes.js';
export { starterGraph, starterKey } from './starters.js';
