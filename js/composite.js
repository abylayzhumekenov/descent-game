// Composite templates have one definition path. `materialize*` is used by the
// engine when it executes a template; `instantiateComposite` is used by the
// editor when it expands the same template into a graph. Both consume the
// declarative `composite` object on a block definition.

function uniqueChannelId(used, base) {
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}${i}`)) i += 1;
  return `${base}${i}`;
}

/** Resolve `bind: { templateParam: outerParamKey }` against an instance. */
export function resolveBind(bind, params) {
  const out = {};
  for (const [key, outer] of Object.entries(bind || {})) {
    const v = params?.[outer];
    if (v !== undefined) out[key] = v;
  }
  return out;
}

/** Resolve a channel's initial value from `initBind`, falling back to `init`. */
export function resolveChannelInit(channel, params) {
  if (channel.initBind === undefined) return channel.init;
  return params?.[channel.initBind] ?? channel.init;
}

/** Template nodes with their bound params resolved for this instance. */
export function materializeNodes(nodes, params) {
  return (nodes || []).map((n) =>
    n.bind ? { ...n, params: { ...(n.params || {}), ...resolveBind(n.bind, params) } } : n,
  );
}

/** Template channels with their initial values resolved for this instance. */
export function materializeChannels(channels, params) {
  return (channels || []).map((ch) =>
    ch.initBind === undefined ? ch : { ...ch, init: resolveChannelInit(ch, params) },
  );
}

/**
 * Turn a composite template into concrete nodes/edges/channels for one node.
 * Channel ids are made unique against `graph.channels` without mutating it.
 */
export function instantiateComposite(def, node, graph = {}) {
  const prefix = `dc_${node.id}_`;
  const idMap = new Map();

  const nodes = (def.nodes || []).map((n, i) => {
    const id = `${prefix}n${i}`;
    idMap.set(n.id, id);
    const params = { ...(n.params || {}), ...resolveBind(n.bind, node.params) };
    return { id, block: n.block, x: n.x, y: n.y, params };
  });

  const used = new Set((graph.channels || []).map((c) => c.id));
  const channels = (def.channels || []).map((ch) => {
    const id = uniqueChannelId(used, ch.id);
    used.add(id);
    return { id, type: ch.type, init: resolveChannelInit(ch, node.params) };
  });
  const channelMap = new Map((def.channels || []).map((ch, i) => [ch.id, channels[i].id]));

  for (const n of nodes) {
    if (n.params?.channel && channelMap.has(n.params.channel)) {
      n.params.channel = channelMap.get(n.params.channel);
    }
  }

  const edges = (def.edges || []).map((e, i) => ({
    id: `${prefix}e${i}`,
    from: idMap.get(e.from),
    fromPort: e.fromPort,
    to: idMap.get(e.to),
    toPort: e.toPort,
  }));

  const boundary = { inputs: {}, outputs: {} };
  for (const p of def.inputs || []) {
    boundary.inputs[p.key] = (p.targets || []).map((t) => ({
      node: idMap.get(t.node),
      port: t.port,
    }));
  }
  for (const p of def.outputs || []) {
    boundary.outputs[p.key] = { node: idMap.get(p.source.node), port: p.source.port };
  }

  return { nodes, edges, channels, boundary };
}
