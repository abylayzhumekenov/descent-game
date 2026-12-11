// Pure objective functions. Each exposes f, grad and hess for the oracle.

import { rotatedQuad } from './math.js';

export const bowl = {
  f: (x, y) => 0.5 * (x * x + y * y),
  grad: (x, y) => [x, y],
  hess: () => [
    [1, 0],
    [0, 1],
  ],
};

export const ridge = rotatedQuad(1, 20, 25);
export const valley = rotatedQuad(1, 8, 35);
export const corridor = rotatedQuad(1, 400, 20);
export const adaptiveBowl = rotatedQuad(1, 40, 20);

export const curvedValley = {
  f: (x, y) => {
    const d = y - x * x;
    return d * d + 0.05 * x * x;
  },
  grad: (x, y) => {
    const d = y - x * x;
    return [-4 * x * d + 0.1 * x, 2 * d];
  },
  hess: (x, y) => {
    const d = y - x * x;
    return [
      [-4 * d + 8 * x * x + 0.1, -4 * x],
      [-4 * x, 2],
    ];
  },
};

export const saddle = {
  f: (x, y) => x * x - y * y + 0.05 * (x ** 4 + y ** 4),
  grad: (x, y) => [2 * x + 0.2 * x ** 3, -2 * y + 0.2 * y ** 3],
  hess: (x, y) => [
    [2 + 0.6 * x * x, 0],
    [0, -2 + 0.6 * y * y],
  ],
};

export const rough = {
  f: (x, y) => 0.5 * (x * x + y * y) + 0.02 * (Math.sin(10 * x) ** 2 + Math.sin(10 * y) ** 2),
  grad: (x, y) => [x + 0.5 * Math.sin(20 * x), y + 0.5 * Math.sin(20 * y)],
  hess: (x, y) => [
    [1 + 10 * Math.cos(20 * x), 0],
    [0, 1 + 10 * Math.cos(20 * y)],
  ],
};

export const nonsmooth = (() => {
  const t = (30 * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return {
    f: (x, y) => {
      const u = c * x + s * y;
      const v = -s * x + c * y;
      return Math.abs(u) + 2 * Math.abs(v);
    },
    grad: (x, y) => {
      const u = c * x + s * y;
      const v = -s * x + c * y;
      const su = Math.sign(u);
      const sv = Math.sign(v);
      return [c * su - 2 * s * sv, s * su + 2 * c * sv];
    },
    hess: () => [
      [0, 0],
      [0, 0],
    ],
  };
})();

export const needle = {
  f: (x, y) => {
    const d = y - x * x;
    return d * d + 0.001 * x * x;
  },
  grad: (x, y) => {
    const d = y - x * x;
    return [-4 * x * d + 0.002 * x, 2 * d];
  },
  hess: (x, y) => {
    const d = y - x * x;
    return [
      [-4 * d + 8 * x * x + 0.002, -4 * x],
      [-4 * x, 2],
    ];
  },
};

export const rastrigin = {
  f: (x, y) =>
    20 + (x * x - 10 * Math.cos(2 * Math.PI * x)) + (y * y - 10 * Math.cos(2 * Math.PI * y)),
  grad: (x, y) => [
    2 * x + 20 * Math.PI * Math.sin(2 * Math.PI * x),
    2 * y + 20 * Math.PI * Math.sin(2 * Math.PI * y),
  ],
  hess: (x, y) => [
    [2 + 40 * Math.PI * Math.PI * Math.cos(2 * Math.PI * x), 0],
    [0, 2 + 40 * Math.PI * Math.PI * Math.cos(2 * Math.PI * y)],
  ],
};

export const rosenbrock = {
  f: (x, y) => {
    const a = 1 - x;
    const b = y - x * x;
    return a * a + 100 * b * b;
  },
  grad: (x, y) => {
    const b = y - x * x;
    return [-2 * (1 - x) - 400 * x * b, 200 * b];
  },
  hess: (x, y) => {
    const b = y - x * x;
    return [
      [2 - 400 * b + 800 * x * x, -400 * x],
      [-400 * x, 200],
    ];
  },
};

