# Descent

A small browser game about **2D numerical optimization**. Each level is a 2D
objective drawn as a contour map. You assemble a solver out of typed blocks —
finite differences, line searches, momentum, Hessians, BFGS, and cruder
0th-order probes — and try to reach the target before your **function
evaluation budget** runs out.

The only resource that costs anything is a query to the objective. Arithmetic,
memory, and wiring are free. That single rule makes the game about real
trade-offs: a cheap compass step versus a 3-eval finite-difference gradient, a
9-eval Hessian versus a quasi-Newton update, a fixed step versus a line search.

**Play online:** <https://abylayzhumekenov.github.io/descent-game/>

For the layer model, modes and scope, see [VISION.md](VISION.md).

## Run it

No installs, no dependencies, no virtualenv.

```bash
python3 run.py
```

This serves the folder on `http://127.0.0.1:8000/` and opens your browser. If
port 8000 is busy it picks the next free one. Add `--lan` to bind all
interfaces and print the address for a phone on the same network:

```bash
python3 run.py --lan
```

You can also use any static file server:

```bash
python3 -m http.server 8000
```

Then open <http://127.0.0.1:8000/>.

> ES modules need to be served over HTTP; opening `index.html` directly with
> `file://` will not work in current browsers.

## How to play

- **Read the map.** The terrain is `f(x, y)`. The amber path is your solver.
  The green dashed contour is the target.
- **Wire a solver.** Drag from an output port (right) to a matching input port
  (left). Ports are typed: amber = number, teal = vector, violet = matrix.
  Click a wire to remove it.
- **Spend evaluations.** Oracle blocks cost budget. Every unique `f` evaluation
  in an iteration is charged once (the same point is memoised).
- **Beat the par.** Reaching the target earns one star; fewer evaluations earn
  two or three. Each level ships with its own starter scaffold; it may be
  incomplete or fail outright — making it cheaper, or replacing it with a
  stronger method, is the game.
- **Inspect a block.** Selecting a node opens the inspector with descriptions
  for every input, output, and parameter.
- **Reuse your work.** Solvers autosave per level in `localStorage`. Shift-click
  several blocks and press **⊞ group** to save them as a custom block for the
  Workshop; in campaign levels, grouping also discovers named recipes. Undo/redo
  and duplicate are in the graph toolbar and keyboard.

## State channels and reimplementable blocks

State is explicit. A channel has a name, a type (`number`, `vector`,
`matrix`), and an initial value. Each channel gets one source node (reads the
value from the previous iteration) and one sink node (writes the next value).
The graph is therefore a pure transition function:

```
(x, v, H, ...)  →  (x', v', H', ...)
```

`x` is the built-in channel that the map and score use. Use **+ channel** in
the solver header to add another. Momentum needs one vector channel; BFGS
needs three vectors and a number.

Every budget charge is an **evaluation request**. Order 0 is the plain function
value (cost 1); order 1 is the exact gradient (cost 2); order 2 is the exact
Hessian (cost 4). The oracle memoises each order separately. There is no
separate derivative budget — gradients and Hessians are either evaluation
orders or compositions of order-0 evaluations.

Some blocks are **composites**: they are defined by a subgraph template rather
than by bespoke code. Momentum, Nesterov, conjugate gradient, AdaGrad, RMSProp,
Adam, BFGS, the forward/central finite-difference gradients, the
finite-difference Hessian, the analytic gradient, and the decaying step are all
composites. Select one and press **Decompose into primitives** to replace it
with its template, ready to inspect and edit. The expansion costs exactly the
same number of evaluations because the engine executes the same template
directly.

Derivatives are stencils over `f(x)` evaluations, so they are fully composable.
A forward gradient is three evaluations, a central gradient is four, a Hessian
is nine — and `[a, b]`, `[[a,b],[c,d]]` and `a − b` let you build one-sided,
higher-order, or mixed-partial variants. The exact gradient is a one-node
definition over a single `∇f(x)` order-1 query.

The basic layer is deliberately small: scalar field operations, comparison and
selection, vector/matrix constructors and component extraction, the ordered
evaluation blocks, state, and control flow. Shorthands are definitions over that
layer: `Probe` is vector addition plus `f(x)`; `Move` is scalar multiply,
`s·v` and `a − b`; subtraction, negation, `min(a,b)` and `max(a,b)` are sugar
over add/multiply/compare/select; `y + s·x` is the fused linear update used by
updates, momentum, stencils and matrix accumulation. `v/‖v‖` is `‖v‖`, `a / b`
and `s·v`; `h·eᵢ` turns an axis and magnitude into a basis step from
`if(c, a, b)` and `[a, b]`. Axis-aligned stencils use it to build `x + h·e₁` or
`x + h·e₂` without a dedicated `e₁` primitive.

The elementwise layer is what makes adaptive methods composable:
`a ⊙ b`, `a ⊘ b`, `√v`, `|v|`, `Σv`, `[s, s]` and `clip(v, lo, hi)`. AdaGrad,
RMSProp and Adam use them to maintain per-coordinate moments; `xᵀAx` and
`A + s·xyᵀ` support Newton and quasi-Newton recipes.

Randomness is a small source layer too: `U(0,1)` is a seeded uniform sample,
`N(0,1)` is Box–Muller, and `U[−1,1]²` / `N(0,1)²` are definitions over them.
`eᵃ` supports simulated-annealing acceptance and exponential schedules.

Control flow is compositional too. A block can be a **control** with a body
graph: `loop` runs the body until a `done` output is positive (or a parameter
cap is reached), and `if` runs exactly one of two bodies. `setup`, when
present, runs once before the loop and its outputs become body inputs.
Backtracking is defined this way: a setup evaluation of `f(x)`, then a loop of
one trial evaluation per iteration. Only the executed branch or iterations
are charged.

The trust-region step is a composite with a radius channel. It forms `H + λI`
with two rank-1 updates (`A + s·xyᵀ`), inverts it, clamps the Newton step to the
current radius, evaluates one trial, and scores it with the model decrease
`g·p + ½pᵀ(H+λI)p` (`xᵀAx`). The radius doubles when the ratio is high and
halves when it is low. The whole loop is a graph; decompose it to see the
state.

Compass is a definition as well: explicit channels for axis, step, failure
streak and a cached `f(x)`; a two-phase probe loop (`compass_probe`); and a
lazy `if` (`eval_if_missing`) that re-evaluates `f(x)` only when the cache is
empty. It keeps the native 1–2 evaluation cost per iteration. Both blocks can
be decomposed/opened instead of being native algorithms.

The decaying step is a state update, not a function of the iteration counter:
its channel starts at `α₀` and is multiplied by `γ` each iteration. Decompose
it to see the recurrence.

Missing pieces for writing BFGS yourself are provided: `Divide · scalar` and
`Select · matrix`, alongside the existing vector/matrix arithmetic, dot and
outer products, and memory-free state channels.

## The maps

| # | Map | Tool it teaches |
|---|-----|-----------------|
| 1 | First Probe | probe, compare, accept |
| 2 | Both Signs | a direction has a sign |
| 3 | Other Axis | choosing the basis axis |
| 4 | Both Axes | coordinate search |
| 5 | Step Size | probe magnitude |
| 6 | Shrink on Failure | a decaying probe schedule |
| 7 | Random Probe | random directions and scale |
| 8 | Line Search | shrinking a step along a direction |
| 9 | Pattern Search | axes plus a shrinking step |
| 10 | Stochastic Acceptance | escaping a local basin with a temperature |
| 11 | First Gradient | forward finite differences |
| 12 | Central Difference | removing forward-difference bias |
| 13 | Gradient Line Search | backtracking with a descent direction |
| 14 | Curved Valley | momentum |
| 15 | Variant Valley | Nesterov and conjugate gradient |
| 16 | Anisotropic Bowl | per-coordinate scaling; AdaGrad, RMSProp, Adam |
| 17 | Rippled Bowl | smoothed per-coordinate moments |
| 18 | Narrow Corridor | Newton step (FD Hessian) |
| 19 | Damped Newton | Hessian damping for indefinite curvature |
| 20 | Rosenbrock | BFGS quasi-Newton |
| 21 | The Tight Budget | exact analytic gradients |
| 22 | Exact Curvature | exact Hessian sensor |
| 23 | Trust Radius | trust-region step: radius, model ratio, rank-1 damping |

The **Workshop** is free play and challenge maps. Each attempt re-instantiates
the map with a fresh seed, so the optimum, rotation and start move. The maps
stress different obstacles: rough exteriors around smooth basins, plateaus,
vanishing gradients, cliffs, local minima, noisy bowls, spiral valleys,
training-loss shoulders, saddles, ill-conditioned troughs and PDE-like mode
fields. The full toolbox and custom blocks are available; diagnosis is the
puzzle. Workshop levels are always open and keep a personal best. Use **⤨** in
the play header to reroll a Workshop map.

Campaign levels unlock linearly. Stars are a Workshop efficiency badge, not a
campaign gate. Per-level solvers, discovered recipes, and the custom block
library are stored in `localStorage`.

## Custom blocks and local persistence

Shift-click two or more blocks and press **⊞ group**. The selection becomes one
custom block with derived boundary ports. Its internal state channels are scoped
per instance, so two copies keep independent momentum/BFGS state. Custom blocks
are available in the **Workshop**, not in campaign levels; they are
stored in `localStorage` and appear under **Library** in the Workshop palette.
Use the × on a custom palette item to remove it (referenced blocks are
protected).

Grouping also acts as recipe discovery. If the selected graph behaves like a
known named method on a hidden recognition test — Momentum, Nesterov, conjugate
gradient, AdaGrad, RMSProp, Adam or Backtracking — the recipe is added to your
campaign pool. Recognition is behavioural, not structural: a different wiring
that computes the same updates counts.

The Workshop can also author **loop blocks**. Place one `Loop stop` block in the
body, wire the stop condition into it, select the body, and press **⟳ loop**.
The selection becomes a loop block: internal channels become loop state, the
stop value becomes `done`, and the remaining boundary values become ports. A
loop body that behaves like Backtracking unlocks that recipe. **View body**
inspects it read-only; **Unpack body** restores the body for editing.

The Workshop can also author **conditional blocks**. Select a body and press
**⑂ if**. The block gains a `cond` input: when it is positive the body runs,
otherwise each output passes through a matching fallback input. The selected
graph becomes the then body; internal channels become branch state. This is a
lazy `if` — the body is not evaluated when the condition is false.

Campaign levels use a small working grammar plus the blocks each level
introduces; extra primitives sit under a foldable **More primitives** section.
Workshop levels use an Essentials tier plus a foldable **Library** containing
the full toolbox, custom blocks, and recipes. Nothing is sent anywhere.
Progress, per-level solvers, recipes, and the custom block library are all
local to the browser. Clearing site data loses them.

## Project layout

```
index.html            app shell
css/style.css         all styling
js/main.js            boot
js/app.js             screens, playback, scoring, palette
js/editor.js          hand-rolled node graph editor
js/contour.js         terrain heatmap + marching-squares isolines + trace
js/engine.js          oracle ledger, DAG execution, iteration driver
js/custom.js          custom compound/loop blocks: grouping, authoring, registry
js/composite.js       composite templates: bindings, channels, instantiation
js/recipes.js         behavioural recipe recognition for discovery/unlocks
js/rules.js           pure modes, availability and scoring rules
js/unlocks.js         campaign Essentials vs Workshop Library rules
js/storage.js         localStorage: progress, solvers, custom library
js/blocks.js          block registry (the actual algorithm pieces)
js/decompose.js       instantiate composite templates as editable graphs
js/objectives.js      pure objective functions (f, grad, hess)
js/palettes.js        tool tiers; the full library is derived from blocks
js/starters.js        starter graph builders
js/curriculum.js      chapter and level data
js/levels.js          public facade for level data
js/math.js            tiny 2D linear algebra
run.py                stdlib static server + browser opener
tools/                headless tests and solver calibration
```

## Development

The simulation core is pure ES modules, so it runs in Node too:

```bash
node tools/test.mjs            # smoke tests: oracle accounting, graph validation, starters
node tools/test-channels.mjs   # primitive Momentum and BFGS built from channels
node tools/test-composite.mjs  # composite expansion is cost- and trajectory-identical
node tools/test-control.mjs    # loop/if control flow and the backtrack definition
node tools/test-optimizers.mjs # elementwise sugar and optimizer directions
node tools/test-random.mjs     # uniform/normal random sources and vector sugar
node tools/test-recipes.mjs    # behavioural recipe recognition
node tools/test-unlocks.mjs    # campaign vs Workshop tool availability
node tools/test-architecture.mjs # layer seams, derived palettes, data-only content
node tools/test-control-authoring.mjs # author and run loop/conditional blocks
node tools/test-app.mjs        # UI module/import smoke test
node tools/test-browser.mjs    # optional headless-Chrome map-select smoke test
node tools/test-browser-play.mjs # optional campaign + Workshop play-screen smoke test
node tools/test-custom.mjs     # group primitives into custom blocks and run them
node tools/calibrate.mjs       # starter + reference solver calibration
node tools/calibrate-field.mjs # Workshop calibration
```

To add a level, append an entry to `js/levels.js` with an `objective`
(`f`, `grad`, `hess`), bounds, start, target, budget, par thresholds, block
list, and a starter template. To add a block, add an entry to `js/blocks.js`
with typed ports, params, an eval-cost label, and either a `compute` function
or a composite/control template.

The game is intentionally dependency-free: no npm, no bundler, no framework.
