// Headless check: campaign vs Workshop tool availability.
import assert from 'node:assert/strict';
import { LEVEL_BY_ID, FULL_BLOCKS } from '../js/levels.js';
import { isWorkshopLevel, availableBlockIds } from '../js/unlocks.js';

const l1 = LEVEL_BY_ID.l1;
const l5 = LEVEL_BY_ID.l5;
const f1 = LEVEL_BY_ID.f1;
const f10 = LEVEL_BY_ID.f10;

assert.equal(isWorkshopLevel(l1), false);
assert.equal(isWorkshopLevel(f1), true);

// Campaign: Essentials only, plus discovered recipes.
{
  const bare = availableBlockIds(l1);
  assert.ok(bare.has('probe'));
  assert.ok(bare.has('vec_dot'), 'primitive extensions are reachable in campaign');
  assert.ok(!bare.has('compass'), 'Compass is a Workshop block, not a campaign default');
  assert.ok(!bare.has('adam'), 'campaign must not include undiscovered recipes');
  const withRecipe = availableBlockIds(l1, { recipes: ['adam'] });
  assert.ok(!withRecipe.has('adam'), 'discovered recipes are Workshop-only');
  assert.ok(!withRecipe.has('bfgs'), 'campaign must not pull arbitrary Library blocks');
}
{
  const bare = availableBlockIds(l5, { custom: ['my_block'] });
  assert.ok(!bare.has('momentum'), 'l5 must not ship Momentum by default');
  assert.ok(!bare.has('my_block'), 'custom blocks are Workshop-only');
  const withRecipe = availableBlockIds(l5, { recipes: ['momentum'] });
  assert.ok(!withRecipe.has('momentum'), 'discovered recipes are Workshop-only');
}

// Workshop: full Library + custom blocks + recipes.
{
  const sandbox = availableBlockIds(f1, { custom: ['my_block'], recipes: ['adam'] });
  for (const id of FULL_BLOCKS) assert.ok(sandbox.has(id), `${id} missing from Workshop`);
  assert.ok(sandbox.has('my_block'));
  assert.ok(sandbox.has('adam'));
}
{
  const unplugged = availableBlockIds(f10);
  assert.ok(!unplugged.has('bfgs'), 'f10 removes BFGS from the Workshop library');
}

console.log('  ok  campaign is Essentials plus its own blocks');
console.log('  ok  Workshop has the full Library, customs and recipes');
console.log('  ok  per-level Workshop exclusions are respected\n');
