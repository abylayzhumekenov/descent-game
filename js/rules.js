// Pure game rules: modes, availability and scoring. Kept out of the DOM so
// they can be tested and changed without touching presentation.

export function modeOf(level) {
  return level?.sandbox ? 'workshop' : 'campaign';
}

// Campaign levels are a guided ascent: a level opens when the previous one is
// cleared. Workshop levels are free play and are always open.
export function levelUnlocked(index, levels, progress = {}) {
  const level = levels?.[index];
  if (!level) return false;
  if (modeOf(level) === 'workshop') return true;
  if (index <= 0) return true;
  const prev = levels[index - 1];
  return !!progress?.[prev?.id]?.cleared || !!progress?.[level.id]?.cleared;
}

// Stars are an optional efficiency badge. They are shown for Workshop
// personal-best runs; campaign clears are about the mechanism, not the score.
export function showsStars(level) {
  return modeOf(level) === 'workshop';
}

export function starsFor(level, evals) {
  if (!level?.par) return 0;
  if (evals <= level.par[2]) return 3;
  if (evals <= level.par[1]) return 2;
  return 1;
}
