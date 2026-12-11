// Expand composite blocks into their template graphs. The template itself
// lives on the block definition and is also what the engine executes, so there
// are no per-block decomposition cases.

import { BLOCKS } from './blocks.js';
import { instantiateComposite } from './composite.js';

/** Returns an instantiated expansion for a node, or null if it is not composite. */
export function buildDecomposition(node, graph) {
  const def = BLOCKS[node.block];
  if (!def?.composite) return null;
  return instantiateComposite(def.composite, node, graph);
}

/**
 * Replace a composite node in `graph` with its template, reconnecting the
 * boundary edges and placing the expansion below the existing solver.
 * Mutates `graph`. Returns { nodes, channels } or null.
 */
export function decomposeNodeInGraph(graph, nodeId) {
  const node = (graph.nodes || []).find((n) => n.id === nodeId);
  if (!node) return null;
  const result = buildDecomposition(node, graph);
  if (!result) return null;

  const oldEdges = graph.edges.filter((e) => e.from === nodeId || e.to === nodeId);
  const remaining = graph.nodes.filter((n) => n.id !== nodeId);

  if (remaining.length) {
    const top = Math.min(...result.nodes.map((n) => n.y));
    const maxY = Math.max(...remaining.map((n) => n.y));
    const dy = maxY + 140 - top;
    for (const n of result.nodes) n.y += dy;
  }

  graph.nodes = remaining;
  graph.edges = graph.edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
  if (!graph.channels) graph.channels = [];
  for (const ch of result.channels) {
    if (!graph.channels.some((c) => c.id === ch.id)) graph.channels.push(ch);
  }
  graph.nodes.push(...result.nodes);
  graph.edges.push(...result.edges);

  let k = 0;
  const addEdge = (from, fromPort, to, toPort) => {
    graph.edges.push({ id: `de_${nodeId}_${k++}`, from, fromPort, to, toPort });
  };
  for (const ed of oldEdges) {
    if (ed.to === nodeId) {
      for (const t of result.boundary.inputs[ed.toPort] || []) {
        addEdge(ed.from, ed.fromPort, t.node, t.port);
      }
    }
    if (ed.from === nodeId) {
      const out = result.boundary.outputs[ed.fromPort];
      if (out) addEdge(out.node, out.port, ed.to, ed.toPort);
    }
  }

  return { nodes: result.nodes, channels: result.channels };
}
