# Curriculum design

Chapter 1 is implemented. Chapters 2–3 and the Workshop are the target
sequence. The goal is a sequence where each level teaches exactly one
fundamental intuition, even when that level is small.

## Design rules

1. **One new intuition per level.** The level may reuse everything already
   taught, but it introduces one idea.
2. **The starter is the previous level's solved idea.** It should work until
   the new map makes its limitation visible.
3. **The target makes the old rule fail in a specific way.** The failure is the
   question; the new idea is the answer.
4. **The palette delta is the new vocabulary.** Named sugar appears when the
   idea needs it, not before.
5. **The hint states the intuition, not the recipe.** The player constructs the
   mechanism from blocks.
6. **Small levels are allowed.** A level can be one edit or one new block.

## Fundamental intuitions

1. An evaluation is the unit of cost.
2. A probe is an evaluation at a nearby point.
3. A move is kept only if it improves.
4. A direction is a vector; a step is a scalar.
5. Axes are a convenient, structured choice of directions.
6. Step size trades progress against overshoot.
7. A fixed rule eventually fails; feedback or a schedule adapts it.
8. Random directions are another probe policy; scale matters.
9. A line search adapts the step along a chosen direction.
10. Reusing history (state) changes the dynamics: momentum, conjugate
    directions.
11. A derivative is a local slope estimated from probes; cost and bias matter.
12. A descent direction plus a step rule is a first-order optimizer.
13. Curvature changes the geometry; second-order methods use it directly.
14. Scaling, conditioning and noise determine which method is appropriate.
15. Robustness is about the path from a cold start to the basin, not just the
    local step.

## Chapter 1 — Order Zero

No derivatives. Learn where to evaluate.

| # | Level | Intuition | Starter / failure | The edit | New tools |
|---|-------|-----------|-------------------|----------|-----------|
| 1 | First Probe | A probe is `f(x+d)`; keep it only if it improves. | Scaffold evaluates a probe; the sink is identity and it stalls. | Wire compare + select. | `probe`, `vec_add`, `vec_const`, `num_cmp`, `vec_select` |
| 2 | Both Signs | A direction has a sign; try `+d` and `-d`. | Probes only `+d`; an uphill start stalls. | Flip the direction sign, or add the opposite probe. | `vec_const`, `num_cmp`, `vec_select` |
| 3 | Other Axis | An axis probe is a magnitude and a basis direction. | The probe is aimed at an axis with no slope. | Change `h·eᵢ` from x to y. | `vec_basis` |
| 4 | Both Axes | A coordinate step probes both axes. | Probes one axis; the other coordinate stays. | Wire the accepted point of a two-axis scaffold. | `vec_basis` |
| 5 | Step Size | The step trades progress for overshoot. | A large step overshoots or oscillates. | Lower `h`. | scalar step |
| 6 | Shrink on Failure | A fixed step must eventually shrink. | A good early step is too large near the optimum. | Add `step_decay` and negate it. | `step_decay` |
| 7 | Random Probe | Random directions are another policy; scale matters. | Random search with the wrong scale stalls. | Replace axes with `rand_vec`; tune `δ`. | `rand_vec`, `num_rand` |
| 8 | Line Search | Given a direction, shrink the step until `f` decreases. | A fixed step along a direction overshoots. | Add `backtrack` along the direction. | `backtrack` |
| 9 | Pattern Search | Axes plus shrink are a robust zero-order method. | Axes alone zig-zag on a rotated ridge. | Combine the axis probes with the decaying step. | composition |
| 10 | Stochastic Acceptance | Accept a worse move with a temperature; escape a local minimum. | Greedy search is trapped. | Add `exp(-Δ/T)` and a random accept. | `num_exp`, `randn_vec` |

Compass is a **discovery**, not a starting block. The player earns it by
building a coordinate search with shrink. The discovery recipe is a later
addition; the current Pattern Search level is the composition step.

## Chapter 2 — First Order

| # | Level | Intuition | Starter / failure | The edit | New tools |
|---|-------|-----------|-------------------|----------|-----------|
| 11 | First Gradient | A slope is a ratio of function changes. | Probe search crawls on a bowl; no slope yet. | Add forward FD and move opposite it. | `grad_fwd` |
| 12 | Central Difference | Central FD removes first-order bias at one extra eval. | Forward FD stalls on a tight target. | Swap forward for central. | `grad_central` |
| 13 | Gradient Step | The gradient gives a direction; step size still matters. | A fixed step is too large or too small. | Tune `α`. | `step_const` |
| 14 | Gradient Line Search | A descent direction plus a line search. | A fixed step fails on a valley. | Add backtrack with the gradient. | `backtrack` |
| 15 | Conditioning | One scalar step cannot serve all directions. | GD zig-zags or crawls on a 40:1 bowl. | Diagnose; try diagonal scaling. | diagnostic |
| 16 | Momentum | Reuse the previous direction; state is memory. | GD bounces in a curved valley. | Add a vector channel `v ← βv + g`. | state channel, `vec_axpy` |
| 17 | Lookahead | Evaluate at a lookahead point. | Momentum overshoots on a curve. | Use `g + βv`. | Nesterov discovery |
| 18 | Conjugate Directions | Combine the new gradient with the previous direction. | Momentum and Nesterov still crawl on a valley. | Add `βp`; restart on non-descent. | CG discovery |
| 19 | Per-coordinate Scaling | Divide each coordinate by its accumulated magnitude. | A global step fails on anisotropic curvature. | Add a second-moment channel. | `vec_mul`, `vec_sqrt`, `vec_div` |
| 20 | Decaying Moments | Forget old curvature. | AdaGrad's step vanishes over time. | Decay the second moment. | RMSProp discovery |
| 21 | Bias Correction | Moments start at zero; correct the early bias. | Early steps are biased toward zero. | Add bias correction. | Adam discovery |
| 22 | Scaling vs Momentum | Conditioning and oscillation are different problems. | A mixed map where the wrong tool plateaus. | Choose the right mechanism. | diagnostic |

## Chapter 3 — Second Order

| # | Level | Intuition | Starter / failure | The edit | New tools |
|---|-------|-----------|-------------------|----------|-----------|
| 23 | FD Hessian | Curvature from second differences; it costs evals. | First-order crawls on a corridor. | Add `hess_fd`; solve `H p = g`. | `hess_fd`, `mat_inv`, `mat_vec` |
| 24 | Newton Step | Curvature turns a long valley into a short walk. | GD crawls; Newton jumps. | Invert the Hessian and move. | matrix blocks |
| 25 | Damped Newton | Indefinite curvature needs `λI`. | Newton stalls at a saddle. | Form `H + λI`. | `mat_add`, `mat_scale` |
| 26 | Quasi-Newton | Learn curvature from gradient differences; no extra evals. | Newton's Hessian is expensive or noisy. | Add BFGS. | `bfgs` |
| 27 | Exact Gradient | An order-1 query costs 2 instead of 3 or 4. | A tight budget; FD eats evaluations. | Swap to `eval_grad`. | `eval_grad` |
| 28 | Exact Hessian | An order-2 query costs 4 instead of 9. | A tight budget; the Hessian stencil eats evaluations. | Swap to `eval_hess`. | `eval_hess` |
| 29 | Trust Region | Clamp the step; score it against the model; adapt the radius. | Newton overshoots outside the model's validity. | Add `trust_step`. | `quad_form`, `rank1_update` |
| 30 | Rank-1 Curvature | Curvature can be updated by rank-1 corrections. | A quasi-Newton method needs a cheaper model update. | Add an SR1-style update. | `rank1_update` |

## Workshop

Workshop maps are randomized and combine regimes. They do not teach a new
mechanism; they test whether the player can diagnose and compose one.

Classes of obstacle:

- smooth basin inside a rough or noisy exterior (phase transition);
- plateau, vanishing gradient, cliff and unstable slope;
- local minima and double wells;
- random rotations and ill-conditioned troughs;
- spiral and curved valleys;
- training-loss-like shoulders;
- saddle passes and PDE-like mode fields;
- cold starts far from the basin.

Each attempt re-seeds the map, so the player cannot one-shot a memorized point.

## Mapping the current build

- Chapter 1 (#1–#10) is implemented as `l1`, `l1b`, `l2a`, `l2b`, `l2t`, `l2s`, `l2r`, `l2l`, `l2p`, `l2x`.
- `l3 First Gradient` → #11; `l3c Central Difference` → #12.
- `l4 Gradient Line Search` → #14; #13 Gradient Step is not implemented yet.
- `l5 Curved Valley` → #16; split `v1` into #17 and #18.
- `a1` → #19; split `a2` into #20 and #21.
- `l6` → #23/#24; `l6b` → #25; `l7` → #26; `l8` → #27; `l9` → #28; `l10` → #29.
- Not implemented yet: #13 Gradient Step, #15 Conditioning, #22 Scaling vs Momentum, #30 Rank-1 Curvature.
- Compass becomes a discovery/unlock; the recipe is not implemented yet.

## Implementation order

1. Agree on the sequence and the one-idea-per-level rule.
2. Build Chapter 1 first, with tests that:
   - the starter is the previous level's solution;
   - the starter fails the new target in the expected way;
   - the intended edit clears it.
3. Then split Chapter 2 and Chapter 3.
4. Keep Workshop maps randomized and diagnostic.
5. Only then tune stars/par and presentation.
