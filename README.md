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

## Run it

No installs, no dependencies, no virtualenv.

```bash
python3 run.py
```

This serves the folder on `http://127.0.0.1:8000/` and opens your browser. If
port 8000 is busy it picks the next free one. You can also use any static file
server:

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
  two or three. Every level ships with a working starter solver — making it
  cheaper, or replacing it with a stronger method, is the game.
- **Inspect a block.** Selecting a node opens the inspector with descriptions
  for every input, output, and parameter.
- **Reuse your work.** Solvers autosave per level in `localStorage`. Shift-click
  several blocks and press **⊞ group** to turn them into one reusable custom
  block. Undo/redo and duplicate are in the graph toolbar and keyboard.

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

The **Momentum** and **BFGS** blocks are shortcuts. Select one and press
**Decompose into primitives** to replace it with the equivalent channel graph,
ready to inspect and edit. The primitive graph costs exactly the same number
of evaluations.

Missing pieces for writing BFGS yourself are provided: `Divide · scalar` and
`Select · matrix`, alongside the existing vector/matrix arithmetic, dot and
outer products, and memory-free state channels.

## The maps

| # | Map | Tool it teaches |
|---|-----|-----------------|
| 1 | Gentle Bowl | probe, compare, move (0th order) |
| 2 | Tilted Ridge | why axis-aligned search zig-zags |
| 3 | First Gradient | forward finite differences |
| 4 | Rotated Valley | backtracking line search |
| 5 | Curved Valley | momentum |
| 6 | Narrow Corridor | Newton step (FD Hessian) |
| 7 | Rosenbrock | BFGS quasi-Newton |
| 8 | The Tight Budget | exact analytic gradients |

The **Field Tests** chapter is optional and hint-free: Saddle, Rough Bowl,
Nonsmooth V, Needle, and Rosenbrock Unplugged. The full toolbox is available;
diagnosis is the puzzle.

Levels unlock linearly. Stars, per-level solvers, and the custom block library
are stored in `localStorage`.

## Custom blocks and local persistence

Shift-click two or more blocks and press **⊞ group**. The selection becomes one
custom block with derived boundary ports. Its internal state channels are scoped
per instance, so two copies keep independent momentum/BFGS state. The library is
stored in `localStorage` and appears under **Custom** in the palette; use the ×
on a custom palette item to remove it (referenced blocks are protected).

Nothing is sent anywhere. Progress, per-level solvers, and the custom block
library are all local to the browser. Clearing site data loses them.

## Project layout

```
index.html            app shell
css/style.css         all styling
js/main.js            boot
js/app.js             screens, playback, scoring, palette
js/editor.js          hand-rolled node graph editor
js/contour.js         terrain heatmap + marching-squares isolines + trace
js/engine.js          oracle ledger, DAG execution, iteration driver
js/custom.js          custom compound blocks: grouping, registry, scoped execution
js/storage.js         localStorage: progress, solvers, custom library
js/blocks.js          block registry (the actual algorithm pieces)
js/decompose.js       expand Momentum/BFGS shortcuts into primitive graphs
js/levels.js          the eight objectives and starter graphs
js/math.js            tiny 2D linear algebra
run.py                stdlib static server + browser opener
tools/                headless tests and solver calibration
```

## Development

The simulation core is pure ES modules, so it runs in Node too:

```bash
node tools/test.mjs            # smoke tests: oracle accounting, graph validation, starters
node tools/test-channels.mjs   # primitive Momentum and BFGS built from channels
node tools/test-custom.mjs     # group primitives into custom blocks and run them
node tools/calibrate.mjs       # starter + reference solver calibration
node tools/calibrate-field.mjs # Field Tests calibration
```

To add a level, append an entry to `js/levels.js` with an `objective`
(`f`, `grad`, `hess`), bounds, start, target, budget, par thresholds, block
list, and a starter template. To add a block, add an entry to `js/blocks.js`
with typed ports, params, an eval-cost label, and a `compute` function.

The game is intentionally dependency-free: no npm, no bundler, no framework.
