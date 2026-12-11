// Headless check: campaign vs sandbox tool availability.
import assert from 'node:assert/strict';
import { LEVEL_BY_ID, FULL_BLOCKS } from '../js/levels.js';
import { isSandboxLevel, availableBlockIds } from '../js/unlocks.js';

const l1 = LEVEL_BY_ID.l1;
const l5 = LEVEL_BY_ID.l5;
const f1 = LEVEL_BY_ID.f1;
const f5 = LEVEL_BY_ID.f5;

assert.equal(isSandboxLevel(l1), false);
assert.equal(isSandboxLevel(f1), true);

// Campaign: Essentials only, plus discovered recipes.
{
  const bare = availableBlockIds(l1);
  assert.ok(bare.has('compass'));
  assert.ok(!bare.has('adam'), 'campaign must not include undiscovered recipes');
  const withRecipe = availableBlockIds(l1, { recipes: ['adam'] });
  assert.ok(withRecipe.has('adam'), 'campaign must include discovered recipes');
  assert.ok(!withRecipe.has('bfgs'), 'campaign must not pull arbitrary Library blocks');
}
{
  const bare = availableBlockIds(l5, { custom: ['my_block'] });
  assert.ok(!bare.has('momentum'), 'l5 must not ship Momentum by default');
  assert.ok(!bare.has('my_block'), 'custom blocks are sandbox-only');
  const withRecipe = availableBlockIds(l5, { recipes: ['momentum'] });
  assert.ok(withRecipe.has('momentum'));
}

// Sandbox: full Library + custom blocks + recipes.
{
  const sandbox = availableBlockIds(f1, { custom: ['my_block'], recipes: ['adam'] });
  for (const id of FULL_BLOCKS) assert.ok(sandbox.has(id), `${id} missing from sandbox`);
  assert.ok(sandbox.has('my_block'));
  assert.ok(sandbox.has('adam'));
}
{
  const unplugged = availableBlockIds(f5);
  assert.ok(!unplugged.has('bfgs'), 'f5 removes BFGS from the sandbox library');
}

console.log('  ok  campaign is Essentials + discovered recipes');
console.log('  ok  sandbox has the full Library, customs and recipes');
console.log('  ok  per-level sandbox exclusions are respected\n');
