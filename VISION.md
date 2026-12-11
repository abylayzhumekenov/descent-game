# Vision

Descent is a 2D optimization playground. The player builds solvers from typed
blocks and watches them descend a terrain. The game is organised so that the
underlying system, the rules of play and the curriculum can change
independently.

## Layers

```
kernel  ←  content  ←  mechanics  ←  curriculum  ←  presentation
```

- **Kernel** — data types, the evaluation ledger, graph execution, state
  channels, composition, control flow, authoring and validation. It does not
  know about levels or modes.
- **Content** — objectives, primitive blocks, sugar, composites and recipes.
  Content is data in the kernel's schema.
- **Mechanics** — run rules, modes, availability, progression, scoring,
  discovery and persistence. Mechanics is policy over content.
- **Curriculum** — the chapter and level sequence. A level is a data record:
  objective, start, target, budget, starter template, palette and hint.
- **Presentation** — the DOM, editor, map, palette and inspector.

The kernel is complete when a new mechanism, level, recipe or mode can be added
as data without editing the kernel. `tools/test-architecture.mjs` checks the
parts that can be checked headlessly.

## Bottom-up construction

The space is built from the bottom up:

```
evaluation → probe → compare/select → move → step size → line search →
first order → adaptive → second order → stochastic → workshop
```

The curriculum is a **linear extension** of this dependency graph. A level may
introduce only a concept whose prerequisites are already available. This keeps
the game and the implementation pointed in the same direction: simple
mechanisms first, composition later.

The starter for a teaching level is deliberately incomplete. The target
requires the new idea; clearing a level means building the mechanism, not
tuning a black box. Hints are a ladder: an observation, then a direction, then
a concrete recipe.

## Modes

- **Campaign** — a guided ascent through the dependency graph. A small working
  grammar is always available; named sugar is introduced by levels, with extra
  primitives under a fold. A clear is the reward; stars are not a gate.
- **Workshop** — free play on every map with the full library, custom blocks and
  discovered recipes. Workshop maps re-seed on each attempt, so the optimum,
  rotation and start move. Levels are always open and keep a personal best.

Discovery is behavioural. Group or author a body that computes a known
transition and a short lesson explains the method. The method is recorded for
the Workshop library; the campaign does not silently gain it.

## Scope

The current scope is deliberately narrow:

- two dimensions, one objective, no constraints;
- deterministic seeded randomness, re-seeded per Workshop attempt;
- point-based state, not populations;
- typed scalar, vector and 2×2 matrix values.

These are scope choices, not accidents. Widening them would be a kernel
change, so they are documented before more content is added.

## Stability

The kernel and the schemas are the invariant. The curriculum, palettes,
recipes, level data and presentation are the variable. A change to the big
picture is a data edit; a change to the space is a kernel or content change.
Keeping those two kinds of change separate is the main architectural rule.
