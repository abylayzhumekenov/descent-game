// Workshop map variants. A variant factory takes a seeded RNG and a level
// record and returns a concrete objective, start, optimum and target. Campaign
// levels are deterministic; Workshop levels can re-instantiate per attempt.

import { makeRng } from './math.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function clampPoint(p, bounds) {
  return [clamp(p[0], bounds.x[0], bounds.x[1]), clamp(p[1], bounds.y[0], bounds.y[1])];
}

function frame(rng, bounds, margin = 0.22) {
  const [x0, x1] = bounds.x;
  const [y0, y1] = bounds.y;
  const mx = (x1 - x0) * margin;
  const my = (y1 - y0) * margin;
  const cx = x0 + mx + rng() * (x1 - x0 - 2 * mx);
  const cy = y0 + my + rng() * (y1 - y0 - 2 * my);
  const theta = rng() * Math.PI * 2;
  return { cx, cy, C: Math.cos(theta), S: Math.sin(theta) };
}

function toLocal(f, x, y) {
  const dx = x - f.cx;
  const dy = y - f.cy;
  return [f.C * dx + f.S * dy, -f.S * dx + f.C * dy];
}

function toGlobal(f, u, v) {
  return [f.cx + f.C * u - f.S * v, f.cy + f.S * u + f.C * v];
}

function numericObjective(f, h = 1e-4) {
  return {
    f,
    grad: (x, y) => [
      (f(x + h, y) - f(x - h, y)) / (2 * h),
      (f(x, y + h) - f(x, y - h)) / (2 * h),
    ],
    hess: (x, y) => {
      const h2 = h * h;
      const fxx = (f(x + h, y) - 2 * f(x, y) + f(x - h, y)) / h2;
      const fyy = (f(x, y + h) - 2 * f(x, y) + f(x, y - h)) / h2;
      const fxy =
        (f(x + h, y + h) - f(x + h, y - h) - f(x - h, y + h) + f(x - h, y - h)) / (4 * h2);
      return [
        [fxx, fxy],
        [fxy, fyy],
      ];
    },
  };
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/* ---------------- factories ---------------- */

function bowl(rng, level) {
  const f = frame(rng, level.bounds);
  const a = 0.5 + rng();
  const b = a * (1.5 + 3 * rng());
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    return 0.5 * (a * u * u + b * v * v);
  });
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 2.6, (rng() < 0.5 ? -1 : 1) * 2.1), level.bounds);
  return {
    objective,
    start,
    xstar: [f.cx, f.cy],
    target: (level.target ?? 1e-2) * ((a + b) / 2),
  };
}

function illConditioned(rng, level) {
  const f = frame(rng, level.bounds, 0.15);
  const a = 0.4 + 0.4 * rng();
  const b = a * (40 + 160 * rng());
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    return 0.5 * (a * u * u + b * v * v);
  });
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 3.0, (rng() < 0.5 ? -1 : 1) * 0.15), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 1e-4 };
}

function rosenbrock(rng, level) {
  const f = frame(rng, level.bounds, 0.3);
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    const a = 1 - u;
    const b = v - u * u;
    return a * a + 100 * b * b;
  });
  const start = clampPoint(toGlobal(f, -1.2, 1), level.bounds);
  const xstar = clampPoint(toGlobal(f, 1, 1), level.bounds);
  return { objective, start, xstar, target: level.target ?? 1e-4 };
}

function needle(rng, level) {
  const f = frame(rng, level.bounds, 0.3);
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    const d = v - u * u;
    return d * d + 0.001 * u * u;
  });
  const start = clampPoint(toGlobal(f, -1.5, 2.25), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 1e-4 };
}

function rastrigin(rng, level) {
  const f = frame(rng, level.bounds, 0.3);
  const objective = numericObjective(
    (x, y) => {
      const [u, v] = toLocal(f, x, y);
      return 20 + u * u - 10 * Math.cos(2 * Math.PI * u) + v * v - 10 * Math.cos(2 * Math.PI * v);
    },
    1e-3,
  );
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 3.2, (rng() < 0.5 ? -1 : 1) * 2.6), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 6 };
}

function diminishing(rng, level) {
  const f = frame(rng, level.bounds, 0.15);
  const a = 0.2 + rng();
  const b = 0.2 + rng();
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    return 0.25 * a * u ** 4 + 0.25 * b * v ** 4 + 0.02 * (u * u + v * v);
  });
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 3.0, (rng() < 0.5 ? -1 : 1) * 2.5), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 1e-3 };
}

function plateau(rng, level) {
  const f = frame(rng, level.bounds, 0.2);
  const v0 = (rng() * 2 - 1) * 1.2;
  const A = 0.6 + 0.8 * rng();
  const k = 3 + 3 * rng();
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    return 0.5 * (u * u + 0.04 * v * v) + A * sigmoid(k * (v - v0));
  });
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 2.8, v0 + 3), level.bounds);
  return { objective, start, xstar: clampPoint(toGlobal(f, 0, v0), level.bounds), target: level.target ?? 1e-2 };
}

function cliff(rng, level) {
  const f = frame(rng, level.bounds, 0.2);
  const u0 = (rng() * 2 - 1) * 0.8;
  const H = 1.5 + 2 * rng();
  const k = 2.5 + 2 * rng();
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    return 0.5 * (u * u + 0.15 * v * v) + H * Math.tanh(k * (u - u0));
  });
  const start = clampPoint(toGlobal(f, u0 + 3 * (rng() < 0.5 ? -1 : 1), (rng() * 2 - 1) * 2), level.bounds);
  return { objective, start, xstar: clampPoint(toGlobal(f, u0, 0), level.bounds), target: level.target ?? 1e-2 };
}

function noisyBowl(rng, level) {
  const f = frame(rng, level.bounds, 0.2);
  const A = 0.08 + 0.18 * rng();
  const kx = 5 + 7 * rng();
  const ky = 5 + 7 * rng();
  const ph = rng() * Math.PI * 2;
  const objective = numericObjective(
    (x, y) => {
      const [u, v] = toLocal(f, x, y);
      return 0.5 * (u * u + v * v) + A * Math.sin(kx * u + ph) * Math.sin(ky * v + ph);
    },
    1e-4,
  );
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 2.8, (rng() < 0.5 ? -1 : 1) * 2.2), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 0.05 };
}

function basinRough(rng, level) {
  const f = frame(rng, level.bounds, 0.2);
  const A = 0.15 + 0.2 * rng();
  const kx = 6 + 6 * rng();
  const ky = 6 + 6 * rng();
  const r0 = 1.2 + 0.8 * rng();
  const gateK = 4 + 3 * rng();
  const ph = rng() * Math.PI * 2;
  const objective = numericObjective(
    (x, y) => {
      const [u, v] = toLocal(f, x, y);
      const r = Math.hypot(u, v);
      const gate = sigmoid(gateK * (r - r0));
      return 0.5 * (u * u + v * v) + A * gate * (Math.sin(kx * u + ph) ** 2 + Math.sin(ky * v + ph) ** 2);
    },
    5e-4,
  );
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 3.2, (rng() < 0.5 ? -1 : 1) * 2.8), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 1e-2 };
}

function doubleWell(rng, level) {
  const f = frame(rng, level.bounds, 0.25);
  const tilt = 0.1 + 0.12 * rng();
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    return (u * u - 1) ** 2 + 0.12 * v * v + tilt * u;
  });
  // Minimum of (u^2-1)^2 + tilt*u on the negative side.
  let lo = -1.4;
  let hi = -0.6;
  for (let i = 0; i < 60; i++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    const g = (u) => (u * u - 1) ** 2 + tilt * u;
    if (g(m1) < g(m2)) hi = m2;
    else lo = m1;
  }
  const ustar = (lo + hi) / 2;
  const start = clampPoint(toGlobal(f, 1.05, (rng() * 2 - 1) * 0.35), level.bounds);
  const xstar = clampPoint(toGlobal(f, ustar, 0), level.bounds);
  return { objective, start, xstar, target: level.target ?? 0.02 };
}

function spiral(rng, level) {
  const f = frame(rng, level.bounds, 0.2);
  const A = 0.12 + 0.12 * rng();
  const k = 2 + 2 * rng();
  const m = 1.5 + 1.5 * rng();
  const ph = rng() * Math.PI * 2;
  const objective = numericObjective(
    (x, y) => {
      const [u, v] = toLocal(f, x, y);
      const r = Math.hypot(u, v) + 1e-6;
      const th = Math.atan2(v, u);
      return 0.5 * r * r + A * (r / (r + 1)) * Math.sin(k * th - m * Math.log(r) + ph);
    },
    5e-4,
  );
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 3.0, (rng() < 0.5 ? -1 : 1) * 2.6), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 0.02 };
}

function dlLoss(rng, level) {
  const f = frame(rng, level.bounds, 0.2);
  const A = 0.8 + 0.8 * rng();
  const r0 = 1.8 + 0.8 * rng();
  const w = 0.6 + 0.4 * rng();
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    const r = Math.hypot(u, v);
    return 0.5 * (u * u + v * v) + A * Math.exp(-(((r - r0) / w) ** 2));
  });
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 3.2, (rng() < 0.5 ? -1 : 1) * 2.8), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 1e-2 };
}

function saddle(rng, level) {
  const f = frame(rng, level.bounds, 0.3);
  const objective = numericObjective((x, y) => {
    const [u, v] = toLocal(f, x, y);
    return u * u - v * v + 0.05 * (u ** 4 + v ** 4);
  });
  const start = clampPoint(toGlobal(f, 0, 0), level.bounds);
  const xstar = clampPoint(toGlobal(f, 0, 3.1623 * (rng() < 0.5 ? -1 : 1)), level.bounds);
  return { objective, start, xstar, target: level.target ?? -4.9 };
}

function pdeMode(rng, level) {
  const f = frame(rng, level.bounds, 0.2);
  const A = 0.3 + 0.4 * rng();
  const k = 2 + 3 * rng();
  const width = 1.1 + 0.9 * rng();
  const objective = numericObjective(
    (x, y) => {
      const [u, v] = toLocal(f, x, y);
      return 0.5 * (u * u + 0.15 * v * v) + A * Math.cos(k * v) * Math.exp(-(u * u) / (2 * width * width));
    },
    5e-4,
  );
  const start = clampPoint(toGlobal(f, (rng() < 0.5 ? -1 : 1) * 3.0, (rng() < 0.5 ? -1 : 1) * 2.8), level.bounds);
  return { objective, start, xstar: [f.cx, f.cy], target: level.target ?? 1e-2 };
}

export const VARIANTS = {
  bowl,
  illConditioned,
  rosenbrock,
  needle,
  rastrigin,
  diminishing,
  plateau,
  cliff,
  noisyBowl,
  basinRough,
  doubleWell,
  spiral,
  dlLoss,
  saddle,
  pdeMode,
};

/** Build a concrete instance from a variant spec. */
export function instantiateVariant(level, seed) {
  const factory = VARIANTS[level.variant];
  if (!factory) return { objective: level.objective, start: level.start, xstar: level.xstar, target: level.target };
  const rng = makeRng((seed >>> 0) || 1);
  return factory(rng, level);
}

/**
 * Resolve a level for play. Campaign levels are returned as-is; Workshop levels
 * with a `variant` get a fresh seeded instance.
 */
export function instantiateLevel(level, seed = 1) {
  if (!level?.variant) return level;
  const instance = instantiateVariant(level, seed);
  return { ...level, ...instance, seed: seed >>> 0, instanceSeed: seed >>> 0 };
}

/**
 * Build a deterministic preview instance at module load. The result is still a
 * normal level record, so thumbnails, tests and calibration can treat it as one.
 */
export function workshopLevel(data) {
  const previewSeed = data.previewSeed ?? 1;
  const preview = instantiateVariant(data, previewSeed);
  return { ...data, ...preview, previewSeed };
}
