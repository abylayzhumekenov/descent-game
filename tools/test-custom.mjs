// Headless check: group primitive momentum / BFGS into custom blocks, then run.
import { LEVEL_BY_ID, starterGraph } from '../js/levels.js';
import { Engine, validateGraph } from '../js/engine.js';
import { decomposeBfgs } from '../js/decompose.js';
import { groupSelection, registerCustomBlock, initCustomBlocks, getBlockDef, unpackCustomBlock } from '../js/custom.js';

initCustomBlocks();

let edge = 0;
const E = (from, fromPort, to, toPort) => ({ id: `tc${edge++}`, from, fromPort, to, toPort });

function addChannelNodes(graph, channel) {
  const id = channel.id;
  graph.channels.push(channel);
  graph.nodes.push(
    { id: `src_${id}`, block: `state_src_${channel.type}`, x: 0, y: 0, params: { channel: id } },
    { id: `sink_${id}`, block: `state_sink_${channel.type}`, x: 0, y: 0, params: { channel: id } },
  );
  return { src: `src_${id}`, sink: `sink_${id}` };
}

function momentumGraph() {
  const g = starterGraph(LEVEL_BY_ID.l5);
  if (!g.channels) g.channels = [];
  const { src, sink } = addChannelNodes(g, { id: 'v', type: 'vec', init: [0, 0] });
  g.nodes.push(
    { id: 'beta', block: 'num_const', x: 0, y: 0, params: { v: 0.9 } },
    { id: 'scalev', block: 'vec_scale', x: 0, y: 0, params: {} },
    { id: 'addv', block: 'vec_add', x: 0, y: 0, params: {} },
  );
  g.edges = g.edges.filter((e) => !(e.from === 'grad' && e.toPort === 'd'));
  g.edges.push(
    E(src, 'value', 'scalev', 'v'),
    E('beta', 'v', 'scalev', 's'),
    E('scalev', 'v', 'addv', 'a'),
    E('grad', 'g', 'addv', 'b'),
    E('addv', 'v', sink, 'next'),
    E('addv', 'v', 'bt', 'd'),
    E('addv', 'v', 'update', 'd'),
  );
  return g;
}

function bfgsGraph() {
  const g = starterGraph(LEVEL_BY_ID.l7);
  const dec = decomposeBfgs({ id: 'bfgsx', block: 'bfgs', x: 0, y: 0, params: {} }, { channels: [] });
  g.channels = dec.channels;
  g.nodes.push(...dec.nodes);
  g.edges.push(...dec.edges);
  g.edges = g.edges.filter((e) => !(e.from === 'grad' && e.toPort === 'd'));
  for (const t of dec.boundary.inputs.x) g.edges.push(E('src', 'x', t.node, t.port));
  for (const t of dec.boundary.inputs.g) g.edges.push(E('grad', 'g', t.node, t.port));
  g.edges.push(E(dec.boundary.outputs.d.node, dec.boundary.outputs.d.port, 'bt', 'd'));
  g.edges.push(E(dec.boundary.outputs.d.node, dec.boundary.outputs.d.port, 'update', 'd'));
  return { graph: g, ids: dec.nodes.map((n) => n.id) };
}

function run(name, graph, level) {
  const problems = validateGraph(graph);
  if (problems.length) {
    console.log(name, 'INVALID', problems.map((p) => p.message));
    return;
  }
  const eng = new Engine(level, graph);
  eng.runAll();
  const r = eng.result();
  console.log(
    name,
    r.status,
    `${r.evals}/${level.budget}`,
    'it',
    r.iterations,
    'f',
    r.finalF.toExponential(3),
  );
}

// Momentum grouped: five primitive nodes become one custom block.
{
  const graph = momentumGraph();
  const res = groupSelection(graph, ['src_v', 'sink_v', 'beta', 'scalev', 'addv'], 'Momentum', 'v = beta v + g');
  if (res.error) {
    console.log('momentum group error', res.error);
  } else {
    registerCustomBlock(res.def);
    console.log('momentum custom ports', getBlockDef(res.def.id)?.inputs.map((p) => p.label), getBlockDef(res.def.id)?.outputs.map((p) => p.label));
    run('momentum custom', graph, LEVEL_BY_ID.l5);
    const u = unpackCustomBlock(graph, res.node.id);
    if (u.error) console.log('momentum unpack error', u.error);
    else run('momentum unpacked', graph, LEVEL_BY_ID.l5);
  }
}

// BFGS grouped: all decomposed internals become one custom block.
{
  const { graph, ids } = bfgsGraph();
  const res = groupSelection(graph, ids, 'BFGS', 'quasi-Newton direction');
  if (res.error) {
    console.log('bfgs group error', res.error);
  } else {
    registerCustomBlock(res.def);
    console.log('bfgs custom ports', getBlockDef(res.def.id)?.inputs.map((p) => p.label), getBlockDef(res.def.id)?.outputs.map((p) => p.label));
    run('bfgs custom', graph, LEVEL_BY_ID.l7);
    const u = unpackCustomBlock(graph, res.node.id);
    if (u.error) console.log('bfgs unpack error', u.error);
    else run('bfgs unpacked', graph, LEVEL_BY_ID.l7);
  }
}

// Errors: single node and x boundary.
{
  const g = momentumGraph();
  console.log('single error:', groupSelection(g, ['beta'], 'x', '').error);
}
{
  const g = momentumGraph();
  console.log('x error:', groupSelection(g, ['src', 'sink'], 'x', '').error);
}
