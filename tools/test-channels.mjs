// Headless check: build Momentum and BFGS from primitives using state channels.
import { LEVEL_BY_ID, starterGraph } from '../js/levels.js';
import { Engine, validateGraph } from '../js/engine.js';
import { decomposeBfgs } from '../js/decompose.js';

function addChannelNodes(graph, channel) {
  const id = channel.id;
  graph.channels.push(channel);
  graph.nodes.push(
    { id: `src_${id}`, block: `state_src_${channel.type}`, x: 0, y: 0, params: { channel: id } },
    { id: `sink_${id}`, block: `state_sink_${channel.type}`, x: 0, y: 0, params: { channel: id } },
  );
  return { src: `src_${id}`, sink: `sink_${id}` };
}

let edge = 0;
const E = (from, fromPort, to, toPort) => ({ id: `t${edge++}`, from, fromPort, to, toPort });

function momentumGraph() {
  const g = starterGraph(LEVEL_BY_ID.l5);
  if (!g.channels) g.channels = [];
  const { src, sink } = addChannelNodes(g, { id: 'v', type: 'vec', init: [0, 0] });
  const beta = { id: 'beta', block: 'num_const', x: 0, y: 0, params: { v: 0.9 } };
  const scale = { id: 'scalev', block: 'vec_scale', x: 0, y: 0, params: {} };
  const addv = { id: 'addv', block: 'vec_add', x: 0, y: 0, params: {} };
  g.nodes.push(beta, scale, addv);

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
  return g;
}

for (const [name, graph, level] of [
  ['primitive momentum', momentumGraph(), LEVEL_BY_ID.l5],
  ['primitive bfgs', bfgsGraph(), LEVEL_BY_ID.l7],
]) {
  const problems = validateGraph(graph);
  if (problems.length) {
    console.log(name, 'INVALID', problems.map((p) => p.message));
    continue;
  }
  const eng = new Engine(level, graph);
  eng.runAll();
  const r = eng.result();
  console.log(name, r.status, `${r.evals}/${level.budget}`, 'it', r.iterations, 'f', r.finalF.toExponential(3));
}
