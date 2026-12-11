// Headless check: behavioural recipe recognition.
import assert from 'node:assert/strict';
import { BLOCKS } from '../js/blocks.js';
import { instantiateComposite } from '../js/composite.js';
import { RECIPES, detectRecipe } from '../js/recipes.js';
import { groupSelection } from '../js/custom.js';

function structurallyDifferent(block, id) {
  const inst = instantiateComposite(block.composite, { id, params: {} }, { channels: [] });
  return {
    channels: inst.channels,
    nodes: inst.nodes,
    edges: inst.edges,
    inputs: block.composite.inputs.map((p) => ({ ...p, targets: inst.boundary.inputs[p.key] })),
    outputs: block.composite.outputs.map((p) => ({ ...p, source: inst.boundary.outputs[p.key] })),
  };
}

for (const recipe of RECIPES) {
  const block = BLOCKS[recipe.blockId];
  const canonical = block.composite || block;
  const direct = detectRecipe(canonical);
  assert.equal(direct?.id, recipe.id, `${recipe.id}: canonical not recognised`);

  if (block.composite) {
    const rewritten = structurallyDifferent(block, `copy_${recipe.id}`);
    const turned = detectRecipe(rewritten);
    assert.equal(turned?.id, recipe.id, `${recipe.id}: rewritten graph not recognised`);
  } else {
    const clone = JSON.parse(JSON.stringify(block));
    const turned = detectRecipe(clone);
    assert.equal(turned?.id, recipe.id, `${recipe.id}: control copy not recognised`);
  }
}

// End-to-end: group a hand-wired Momentum body and recognise the result.
{
  const graph = {
    channels: [{ id: 'v', type: 'vec', init: [0, 0] }],
    nodes: [
      { id: 'g', block: 'vec_const', x: 0, y: 0, params: { x: 1, y: 2 } },
      { id: 'src_v', block: 'state_src_vec', x: 0, y: 50, params: { channel: 'v' } },
      { id: 'sink_v', block: 'state_sink_vec', x: 300, y: 50, params: { channel: 'v' } },
      { id: 'beta', block: 'num_const', x: 0, y: 100, params: { v: 0.9 } },
      { id: 'scale', block: 'vec_scale', x: 100, y: 50, params: {} },
      { id: 'add', block: 'vec_add', x: 200, y: 50, params: {} },
      { id: 'sink', block: 'x_sink', x: 400, y: 50, params: {} },
    ],
    edges: [
      { id: 'e1', from: 'src_v', fromPort: 'value', to: 'scale', toPort: 'v' },
      { id: 'e2', from: 'beta', fromPort: 'v', to: 'scale', toPort: 's' },
      { id: 'e3', from: 'scale', fromPort: 'v', to: 'add', toPort: 'a' },
      { id: 'e4', from: 'g', fromPort: 'v', to: 'add', toPort: 'b' },
      { id: 'e5', from: 'add', fromPort: 'v', to: 'sink_v', toPort: 'next' },
      { id: 'e6', from: 'add', fromPort: 'v', to: 'sink', toPort: 'x' },
    ],
  };
  const res = groupSelection(graph, ['src_v', 'sink_v', 'beta', 'scale', 'add'], 'Momentum', '');
  assert.ok(res.def, res.error);
  assert.equal(detectRecipe(res.def)?.id, 'momentum');
}

// A non-recipe must not match.
assert.equal(detectRecipe(BLOCKS.update.composite), null);

// A near-miss with the wrong parameter must not match.
{
  const wrong = JSON.parse(JSON.stringify(BLOCKS.momentum.composite));
  const beta = wrong.nodes.find((n) => n.id === 'beta');
  beta.params = { v: 0.5 };
  delete beta.bind;
  assert.equal(detectRecipe(wrong), null);
}

console.log(`  ok  ${RECIPES.length} recipes recognised behaviourally`);
console.log('  ok  rewritten graphs recognised, wrong parameter rejected');
console.log('  ok  hand-wired Momentum body recognised\n');
