// Application shell: level select, play screen, palette, playback, scoring.

import { LEVELS, LEVEL_BY_ID, CHAPTERS, FULL_BLOCKS, EXTRA_PRIMITIVES, starterGraph, starterKey } from './levels.js';
import { levelUnlocked, starsFor, showsStars, modeOf } from './rules.js';
import { instantiateLevel } from './variants.js';
import { CATEGORY_ORDER } from './blocks.js';
import { getBlockDef, allCustomBlocks, initCustomBlocks, removeCustomBlock, loopSelectionInfo } from './custom.js';
import { RECIPES, detectRecipe } from './recipes.js';
import { isWorkshopLevel, availableBlockIds } from './unlocks.js';
import { Engine, validateGraph } from './engine.js';
import { ContourMap, renderThumbnail } from './contour.js';
import { GraphEditor } from './editor.js';
import { fmtNum } from './math.js';
import {
  initStorage,
  loadProgress,
  saveProgress,
  loadSolverRecord,
  loadSolvers,
  saveSolver,
  deleteSolver,
  hasSolver,
  loadSeen,
  saveSeen,
} from './storage.js';

const state = {
  levelId: null,
  level: null,
  progress: {},
  engine: null,
  editor: null,
  map: null,
  playback: 0,
  animating: false,
  animToken: 0,
  resultShown: false,
  resultDismissed: false,
  solverSaveTimer: null,
  dirty: false,
  restoredSaved: false,
  dom: {},
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function levelIndexOf(id) {
  return LEVELS.findIndex((l) => l.id === id);
}

function currentLevel() {
  return state.level || LEVEL_BY_ID[state.levelId];
}

function unlockedRecipes() {
  const flags = state.progress.recipes || {};
  return RECIPES.filter((r) => flags[r.id]);
}

function isRecipeUnlocked(id) {
  return !!state.progress.recipes?.[id];
}

function currentAvailableBlocks(level) {
  return availableBlockIds(level, {
    recipes: unlockedRecipes().map((r) => r.blockId),
    custom: allCustomBlocks().map((d) => d.id),
  });
}

function toast(message, actionLabel, onAction) {
  let root = document.getElementById('toast-root');
  if (!root) {
    root = h('div', 'toast-root');
    root.id = 'toast-root';
    document.body.append(root);
  }
  const el = h('div', 'toast');
  el.append(h('span', 'toast-msg', message));
  if (actionLabel && onAction) {
    const action = h('button', 'toast-action', actionLabel);
    action.type = 'button';
    action.addEventListener('click', () => {
      onAction();
      el.remove();
    });
    el.append(action);
  }
  root.append(el);
  setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 300);
  }, 5000);
}

function starRow(n, cls = '') {
  const row = h('span', `stars ${cls}`.trim());
  for (let i = 0; i < 3; i++) {
    const s = h('span', i < n ? 'on' : 'off', i < n ? '★' : '☆');
    row.append(s);
  }
  return row;
}

function contourLogo() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 44 44');
  svg.classList.add('brand-svg');
  for (const r of [18, 13, 8, 3.5]) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', '22');
    c.setAttribute('cy', '22');
    c.setAttribute('r', String(r));
    c.setAttribute('fill', 'none');
    c.setAttribute('stroke', 'currentColor');
    c.setAttribute('stroke-width', r === 3.5 ? '2' : '1');
    c.setAttribute('opacity', String(1 - r / 30));
    svg.append(c);
  }
  const dot = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('cx', '22');
  dot.setAttribute('cy', '22');
  dot.setAttribute('r', '1.8');
  dot.setAttribute('fill', 'currentColor');
  svg.append(dot);
  return svg;
}

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */

export function boot() {
  initStorage();
  initCustomBlocks();
  state.progress = loadProgress();
  // Dev hook: handy for headless tests and tinkering in the console.
  window.__descent = state;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeHelp();
  });
  window.addEventListener('beforeunload', () => flushSolverSave());
  render();
  if (!loadSeen()) {
    setTimeout(() => openHelp(), 400);
  }
}

function render() {
  state.editor?.destroy();
  state.map?.destroy();
  state.editor = null;
  state.map = null;
  const root = document.getElementById('app');
  root.textContent = '';
  if (state.levelId) renderPlay(root);
  else renderLevels(root);
}

/* ------------------------------------------------------------------ */
/* level select                                                        */
/* ------------------------------------------------------------------ */

function renderLevels(root) {
  state.levelId = null;
  state.level = null;
  state.engine = null;
  state.editor = null;
  state.map = null;
  state.dom = {};

  const page = h('div', 'page level-select-page');

  const head = h('header', 'site-head');
  const brand = h('div', 'brand');
  const mark = h('span', 'brand-mark');
  mark.append(contourLogo());
  const brandText = h('div', 'brand-text');
  brandText.append(h('h1', '', 'Descent'), h('p', '', 'a numerical optimization playground'));
  brand.append(mark, brandText);
  const headActions = h('div', 'head-actions');
  const helpBtn = h('button', 'btn ghost', 'How to play');
  helpBtn.type = 'button';
  helpBtn.addEventListener('click', () => openHelp());
  headActions.append(helpBtn);
  head.append(brand, headActions);

  const hero = h('section', 'hero');
  const heroText = h('div', 'hero-text');
  heroText.append(
    h('span', 'kicker', 'FIELD NOTES · 2D OPTIMIZATION'),
    h('h2', '', 'Build the optimizer.'),
    h('h2', 'accent', 'Spend your evaluations wisely.'),
  );
  const heroCopy = h('p', 'hero-copy', 'Every map is a 2D objective. Wire blocks into a solver, then watch it descend. Only function evaluations cost budget — everything else is free.');
  hero.append(heroText, heroCopy);

  page.append(head, hero);

  const thumbJobs = [];
  for (const chapter of CHAPTERS) {
    const levels = LEVELS.filter((l) => l.chapter === chapter.id);
    const section = h('section', 'chapter');
    const chead = h('div', 'chapter-head');
    chead.append(
      h('span', 'chapter-num', String(chapter.id).padStart(2, '0')),
      (() => {
        const d = h('div', 'chapter-copy');
        d.append(h('h3', '', chapter.title), h('p', '', chapter.subtitle));
        return d;
      })(),
      h('div', 'chapter-rule'),
      h('span', 'chapter-blurb', chapter.blurb),
    );
    const grid = h('div', 'level-grid');
    for (const level of levels) grid.append(levelCard(level, thumbJobs));
    section.append(chead, grid);
    page.append(section);
  }

  const footer = h('footer', 'site-foot');
  footer.append(h('span', '', 'Zero dependencies · runs entirely in your browser · no installs'));
  const resetBtn = h('button', 'link-btn', 'reset progress');
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => {
    if (!confirm('Reset all stars and unlocked maps?')) return;
    state.progress = {};
    saveProgress(state.progress);
    render();
  });
  footer.append(resetBtn);
  page.append(footer);

  root.append(page);

  requestAnimationFrame(() => {
    for (const job of thumbJobs) renderThumbnail(job.canvas, job.level, 320, 190);
  });
}

function levelCard(level, thumbJobs) {
  const idx = levelIndexOf(level.id);
  const unlocked = levelUnlocked(idx, LEVELS, state.progress);
  const saved = state.progress[level.id];
  const card = h('button', `level-card${unlocked ? '' : ' locked'}`);
  card.type = 'button';
  card.disabled = !unlocked;
  if (unlocked) card.addEventListener('click', () => startLevel(level.id));

  const map = h('div', 'card-map');
  const canvas = document.createElement('canvas');
  canvas.className = 'card-canvas';
  map.append(canvas);
  map.append(h('span', 'card-index', String(idx + 1).padStart(2, '0')));
  if (saved?.cleared) {
    if (showsStars(level)) map.append(starRow(saved.stars, 'small'));
    else map.append(h('span', 'card-cleared', '✓ cleared'));
  }
  if (!unlocked) {
    const lock = h('div', 'card-lock');
    lock.append(h('span', 'lock-icon', '⌁'), h('span', '', 'clear the previous map'));
    map.append(lock);
  }
  thumbJobs.push({ canvas, level });

  const body = h('div', 'card-body');
  body.append(h('h4', '', level.name), h('p', '', level.blurb));
  const meta = h('div', 'card-meta');
  meta.append(h('span', '', `${level.budget} evals`), h('span', '', `f ≤ ${fmtNum(level.target)}`));
  if (saved?.cleared) meta.append(h('span', 'best', `best ${saved.best}`));
  body.append(meta);

  card.append(map, body);
  return card;
}

/* ------------------------------------------------------------------ */
/* play screen                                                         */
/* ------------------------------------------------------------------ */

function startLevel(id) {
  if (state.levelId && state.editor) flushSolverSave();
  const base = LEVEL_BY_ID[id];
  const seed = modeOf(base) === 'workshop' ? (Math.random() * 0xffffffff) >>> 0 : (base.seed ?? 0xc0ffee);
  state.level = instantiateLevel(base, seed);
  state.levelId = id;
  state.engine = null;
  state.playback = 0;
  state.animating = false;
  state.animToken++;
  state.resultShown = false;
  state.resultDismissed = false;
  state.dirty = false;
  state.dom = {};
  clearTimeout(state.solverSaveTimer);
  render();
}

function renderPlay(root) {
  const level = currentLevel();
  const chapter = CHAPTERS.find((c) => c.id === level.chapter);
  const page = h('div', 'page play-page');

  /* top bar */
  const head = h('header', 'play-head');
  const back = h('button', 'btn ghost back-btn', '← Maps');
  back.type = 'button';
  back.addEventListener('click', () => {
    flushSolverSave();
    state.animToken++;
    state.levelId = null;
    state.level = null;
    render();
  });

  const title = h('div', 'play-title');
  title.append(
    h(
      'span',
      'chapter-tag',
      `CH ${level.chapter} · ${chapter.title.toUpperCase()}${modeOf(level) === 'workshop' ? ' · WORKSHOP' : ''}`,
    ),
    h('h1', '', level.name),
  );

  const topStars = h('div', 'play-stars');
  const savedMeta = state.progress[level.id];
  if (savedMeta?.cleared && !showsStars(level)) {
    topStars.append(h('span', 'stars top on', '✓ cleared'));
  } else {
    topStars.append(starRow(savedMeta?.stars || 0, 'top'));
  }

  const budget = h('div', 'budget');
  const budgetTop = h('div', 'budget-top');
  const budgetLabel = h('span', 'budget-label', `0 / ${level.budget}`);
  budgetTop.append(h('span', 'budget-cap', 'EVALUATIONS'), budgetLabel);
  const track = h('div', 'budget-track');
  const fill = h('div', 'budget-fill');
  track.append(fill);
  budget.append(budgetTop, track);

  const actions = h('div', 'play-actions');
  const runBtn = h('button', 'btn primary', '▶ Run');
  runBtn.id = 'btn-run';
  runBtn.type = 'button';
  runBtn.addEventListener('click', () => runAllAnimated());
  const stepBtn = h('button', 'btn', 'Step');
  stepBtn.id = 'btn-step';
  stepBtn.type = 'button';
  stepBtn.addEventListener('click', () => stepOnce());
  const resetBtn = h('button', 'btn icon', '↺');
  resetBtn.id = 'btn-reset';
  resetBtn.type = 'button';
  resetBtn.title = 'Reset run';
  resetBtn.addEventListener('click', () => resetRun());
  const rerollBtn = h('button', 'btn icon', '⤨');
  rerollBtn.type = 'button';
  rerollBtn.title = 'New random map (Workshop)';
  rerollBtn.addEventListener('click', () => startLevel(state.levelId));
  if (!isWorkshopLevel(currentLevel())) rerollBtn.classList.add('hidden');
  const helpBtn = h('button', 'btn icon', '?');
  helpBtn.type = 'button';
  helpBtn.title = 'How to play';
  helpBtn.addEventListener('click', () => openHelp());
  actions.append(runBtn, stepBtn, resetBtn, rerollBtn, helpBtn);

  head.append(back, title, topStars, budget, actions);

  /* map panel */
  const mapPanel = h('section', 'panel map-panel');
  const mapHead = h('div', 'panel-head');
  const mapHeadLeft = h('div', 'panel-head-left');
  mapHeadLeft.append(h('span', 'eyebrow', 'OBJECTIVE'), h('span', 'panel-title', 'f(x, y)'));
  const targetTag = h('div', 'target-tag');
  targetTag.append(h('span', 'target-dot'), h('span', '', `reach f ≤ ${fmtNum(level.target)}`));
  mapHead.append(mapHeadLeft, targetTag);

  const mapWrap = h('div', 'map-wrap');
  const canvas = document.createElement('canvas');
  canvas.className = 'map-canvas';
  canvas.id = 'map-canvas';
  mapWrap.append(canvas);
  const stats = h('div', 'map-stats');

  const mapFoot = h('div', 'map-foot');
  mapFoot.append(stats);

  mapPanel.append(mapHead, mapWrap, mapFoot);

  /* graph panel */
  const graphPanel = h('section', 'panel graph-panel');
  const graphHead = h('div', 'panel-head');
  graphHead.append(h('span', 'eyebrow', 'SOLVER'));
  const graphHeadRight = h('div', 'graph-head-right');
  const graphStatus = h('span', 'graph-status', '');
  const groupBtn = h('button', 'btn ghost group-btn', '⊞ group');
  groupBtn.type = 'button';
  groupBtn.title = 'Group selected blocks into a reusable custom block (shift-click to select)';
  groupBtn.addEventListener('click', () => {
    const ids = state.editor?.getSelection?.() || [];
    if (ids.length < 2) {
      alert('Shift-click two or more blocks to select them, then group.');
      return;
    }
    openGroupDialog();
  });
  if (level.allowCustom === false) groupBtn.classList.add('hidden');
  const loopBtn = h('button', 'btn ghost group-btn loop-btn', '⟳ loop');
  loopBtn.type = 'button';
  loopBtn.title = 'Create a loop block from the selected body (Workshop)';
  loopBtn.addEventListener('click', () => {
    const ids = state.editor?.getSelection() || [];
    if (ids.length < 2) {
      alert('Shift-click at least two blocks to form a loop body.');
      return;
    }
    const info = loopSelectionInfo(state.editor.getGraph(), ids);
    if (info.error) {
      alert(info.error);
      return;
    }
    if (!info.hasStop) {
      alert('Place one Loop stop block inside the body and wire the stop condition into it.');
      return;
    }
    openLoopDialog();
  });
  if (!level.sandbox || level.allowCustom === false) loopBtn.classList.add('hidden');
  const ifBtn = h('button', 'btn ghost group-btn branch-btn', '⑂ if');
  ifBtn.type = 'button';
  ifBtn.title = 'Create a conditional block from the selected body (Workshop)';
  ifBtn.addEventListener('click', () => {
    const ids = state.editor?.getSelection() || [];
    if (ids.length < 2) {
      alert('Shift-click at least two blocks to form a branch body.');
      return;
    }
    openBranchDialog();
  });
  if (!level.sandbox || level.allowCustom === false) ifBtn.classList.add('hidden');
  const starterBtn = h('button', 'btn ghost starter-btn', '↺ starter');
  starterBtn.type = 'button';
  starterBtn.title = 'Reset the solver to the starter graph';
  starterBtn.addEventListener('click', () => resetSolver());
  graphHeadRight.append(graphStatus, groupBtn, loopBtn, ifBtn, starterBtn);
  graphHead.append(graphHeadRight);
  const channelBar = h('div', 'channel-bar');
  const editorHost = h('div', 'editor-host');
  editorHost.id = 'editor-host';
  const inspector = h('div', 'inspector hidden');
  graphPanel.append(graphHead, channelBar, editorHost, inspector);

  /* palette */
  const palettePanel = h('aside', 'panel palette-panel');
  const palHead = h('div', 'panel-head');
  palHead.append(h('span', 'eyebrow', 'BLOCKS'));
  const palCount = h('span', 'pal-count', '');
  palHead.append(palCount);
  const palScroll = h('div', 'palette-scroll');
  const brief = h('div', 'brief map-brief');
  brief.append(h('p', 'brief-blurb', level.blurb));
  const hint = h('div', 'hint');
  hint.append(
    h('span', 'hint-tag', level.hint ? 'HINT' : 'NO HINT'),
    h('p', '', level.hint || 'Diagnose the terrain and choose the method yourself.'),
  );
  brief.append(hint);
  if (level.newBlocks?.length) {
    const newLine = h('div', 'new-line');
    newLine.append(h('span', 'hint-tag', 'NEW'), h('p', '', level.newBlocks.map((id) => getBlockDef(id)?.name || id).join(' · ')));
    brief.append(newLine);
  }
  brief.append(h('p', 'brief-note', level.note || ''));
  const parLine = h('div', 'par-line');
  parLine.append(h('span', 'hint-tag', 'PAR'));
  parLine.append(h('span', 'par-text', `★ ${level.par[0]} · ★★ ${level.par[1]} · ★★★ ${level.par[2]} evals`));
  brief.append(parLine);
  mapPanel.append(brief);
  palettePanel.append(palHead, palScroll);

  page.append(head, mapPanel, graphPanel, palettePanel);
  root.append(page);

  /* instantiate views */
  state.dom = {
    runBtn,
    stepBtn,
    resetBtn,
    budgetLabel,
    budgetFill: fill,
    budgetTrack: track,
    topStars,
    graphStatus,
    groupBtn,
    starterBtn,
    channelBar,
    inspector,
    palCount,
    mapWrap,
    mapFoot: stats,
    palette: palScroll,
    brief,
    resultHost: mapWrap,
  };

  state.map = new ContourMap(canvas);
  state.map.setLevel(level);

  state.editor = new GraphEditor(editorHost, {
    onChange: () => onGraphChange(),
    onSelect: (id) => showInspector(id),
    onLayout: () => scheduleSolverSave(),
  });
  updateAvailableBlocks();
  const record = loadSolverRecord(level.id);
  const saved = record?.graph;
  const expectedKey = starterKey(level);
  const stale =
    !!record &&
    (record.starterKey !== undefined
      ? record.starterKey !== expectedKey
      : (level.starterVersion ?? 1) > 1);
  state.graph = !stale && saved && validateGraph(saved).length === 0 ? saved : starterGraph(level);
  state.restoredSaved = !!saved && !stale;
  if (stale) {
    deleteSolver(level.id);
    toast('Starter updated; loaded the new starter for this level.');
  }
  state.editor.setGraph(state.graph);

  if (!isWorkshopLevel(level)) {
    const available = currentAvailableBlocks(level);
    const offModel = state.graph.nodes.some((n) => {
      const def = getBlockDef(n.block);
      return def && !def.special && !def.managed && !def.internal && !available.has(n.block);
    });
    if (offModel) {
      toast(
        'This saved solver uses Workshop blocks. Reset it for the Essentials-only challenge.',
        'Reset',
        resetSolver,
      );
    }
  }

  renderPalette();
  renderChannels();
  showInspector(null);
  resetRun();

  requestAnimationFrame(() => {
    state.map?.resize();
    state.editor?.fitView();
  });
}

/* ------------------------------------------------------------------ */
/* palette                                                             */
/* ------------------------------------------------------------------ */

function renderPalette() {
  const level = currentLevel();
  const host = state.dom.palette;
  if (!host) return;
  host.textContent = '';
  let count = 0;

  const addPaletteItem = (group, id, def, isCustom) => {
    const item = h('button', `pal-item${isCustom ? ' pal-custom' : ''}`);
    item.type = 'button';
    item.title = def.desc || def.name;
    const dot = h('span', 'pal-dot');
    dot.style.background = catColor(def.cat);
    const name = h('span', 'pal-name', def.name);
    if (!isCustom && level.newBlocks?.includes(id)) name.append(h('span', 'new-badge', 'NEW'));
    const cost = h('span', 'pal-cost', def.cost);
    item.append(dot, name, cost);
    if (isCustom) {
      const rm = h('span', 'pal-remove', '×');
      rm.title = `Remove custom block "${def.name}"`;
      rm.addEventListener('click', (e) => {
        e.stopPropagation();
        removeCustomBlockFlow(id);
      });
      item.append(rm);
    }
    item.addEventListener('click', () => state.editor?.addNode(id));
    group.append(item);
    count += 1;
  };

  const essential = new Set(level.blocks);
  host.append(h('div', 'pal-tier', 'Essentials'));
  for (const cat of CATEGORY_ORDER) {
    const ids = level.blocks.filter((id) => {
      const def = getBlockDef(id);
      return def && !def.special && !def.internal && def.cat === cat;
    });
    if (!ids.length) continue;
    const group = h('div', 'pal-group');
    group.append(h('h5', '', cat));
    for (const id of ids) {
      const def = getBlockDef(id);
      if (def) addPaletteItem(group, id, def, false);
    }
    host.append(group);
  }

  const sandbox = isWorkshopLevel(level);
  const available = currentAvailableBlocks(level);
  const recipeBlocks = new Set(unlockedRecipes().map((r) => r.blockId));
  const recipes = unlockedRecipes().filter((r) => !essential.has(r.blockId));

  if (sandbox) {
    const libraryGroups = [];
    for (const cat of CATEGORY_ORDER) {
      const ids = [...available].filter((id) => {
        if (essential.has(id) || recipeBlocks.has(id)) return false;
        const def = getBlockDef(id);
        return def && !def.special && !def.internal && def.cat === cat;
      });
      if (!ids.length) continue;
      const group = h('div', 'pal-group');
      group.append(h('h5', '', cat));
      for (const id of ids) addPaletteItem(group, id, getBlockDef(id), false);
      libraryGroups.push(group);
    }
    if (level.allowCustom !== false) {
      const customs = allCustomBlocks();
      if (customs.length) {
        const group = h('div', 'pal-group');
        group.append(h('h5', '', 'Custom'));
        for (const def of customs) {
          const bdef = getBlockDef(def.id);
          if (bdef) addPaletteItem(group, def.id, bdef, true);
        }
        libraryGroups.push(group);
      }
    }
    if (recipes.length) {
      const group = h('div', 'pal-group');
      group.append(h('h5', '', 'Recipes'));
      for (const recipe of recipes) {
        const bdef = getBlockDef(recipe.blockId);
        if (bdef) addPaletteItem(group, recipe.blockId, bdef, false);
      }
      libraryGroups.push(group);
    }
    if (libraryGroups.length) {
      const library = h('div', 'pal-library');
      library.hidden = true;
      const toggle = h('button', 'pal-tier-toggle', '▸ Library');
      toggle.type = 'button';
      toggle.addEventListener('click', () => {
        library.hidden = !library.hidden;
        toggle.textContent = `${library.hidden ? '▸' : '▾'} Library`;
      });
      library.append(...libraryGroups);
      host.append(toggle, library);
    }
  } else {
    const moreIds = EXTRA_PRIMITIVES.filter((id) => !essential.has(id) && getBlockDef(id));
    if (moreIds.length) {
      const groups = [];
      for (const cat of CATEGORY_ORDER) {
        const ids = moreIds.filter((id) => getBlockDef(id)?.cat === cat);
        if (!ids.length) continue;
        const group = h('div', 'pal-group');
        group.append(h('h5', '', cat));
        for (const id of ids) addPaletteItem(group, id, getBlockDef(id), false);
        groups.push(group);
      }
      if (groups.length) {
        const more = h('div', 'pal-library');
        more.hidden = true;
        const toggle = h('button', 'pal-more-toggle', '▸ More primitives');
        toggle.type = 'button';
        toggle.addEventListener('click', () => {
          more.hidden = !more.hidden;
          toggle.textContent = `${more.hidden ? '▸' : '▾'} More primitives`;
        });
        more.append(...groups);
        host.append(toggle, more);
      }
    }
  }

  const legend = h('div', 'pal-legend');
  for (const [label, color] of [
    ['number', '#f2b544'],
    ['vector', '#4fd1c5'],
    ['matrix', '#b39ddb'],
  ]) {
    const row = h('span', 'legend-row');
    const dot = h('span', 'legend-dot');
    dot.style.background = color;
    row.append(dot, h('span', '', label));
    legend.append(row);
  }
  host.append(legend);
  state.dom.palCount.textContent = `${count}`;
}

function updateAvailableBlocks() {
  const level = currentLevel();
  if (!level || !state.editor) return;
  state.editor.setAvailableBlocks([...currentAvailableBlocks(level)]);
}

function removeCustomBlockFlow(id) {
  const def = getBlockDef(id);
  if (!def) return;
  const graph = state.editor?.getGraph();
  if (graph?.nodes.some((n) => n.block === id)) {
    alert(`"${def.name}" is used in the current solver. Remove it there first.`);
    return;
  }
  const defNodes = (d) =>
    d.control
      ? [...(d.control.body?.nodes || []), ...(d.control.setup?.nodes || [])]
      : d.nodes || [];
  const usedInCustom = allCustomBlocks().some(
    (d) => d.id !== id && defNodes(d).some((n) => n.block === id),
  );
  if (usedInCustom) {
    alert(`"${def.name}" is used inside another custom block. Remove that block first.`);
    return;
  }
  for (const [levelId, record] of Object.entries(loadSolvers())) {
    if (record?.graph?.nodes?.some((n) => n.block === id)) {
      alert(
        `"${def.name}" is used in the saved solver for ${LEVEL_BY_ID[levelId]?.name || levelId}. Reset that solver first.`,
      );
      return;
    }
  }
  if (!confirm(`Remove custom block "${def.name}" from your library?`)) return;
  removeCustomBlock(id);
  updateAvailableBlocks();
  renderPalette();
  showInspector(null);
}

function openGroupDialog() {
  closeHelp();
  const sandbox = isWorkshopLevel(currentLevel());
  const root = document.getElementById('modal-root');
  const overlay = h('div', 'modal-overlay');
  const modal = h('div', 'modal channel-modal');

  const head = h('div', 'modal-head');
  head.append(
    h('span', 'kicker', 'COMPOSE'),
    h('h2', '', sandbox ? 'Group into a custom block' : 'Group / discover a lesson'),
  );
  const close = h('button', 'btn icon', '×');
  close.type = 'button';
  close.addEventListener('click', () => closeHelp());
  head.append(close);

  const body = h('div', 'modal-body');
  body.append(
    h(
      'p',
      'channel-help',
      sandbox
        ? 'The selected blocks become one reusable block. Inputs come from wires entering the selection; outputs go to wires leaving it. Internal state channels stay inside the block and are scoped per copy.'
        : 'The selected body is saved as a custom block for the Workshop. If it behaves like a known method, a short lesson explains it. Discovered methods are usable in the Workshop, not in this campaign level.',
    ),
  );

  const nameRow = h('div', 'form-row');
  const nameInput = h('input');
  nameInput.type = 'text';
  nameInput.value = 'Custom block';
  nameInput.placeholder = 'Momentum';
  nameRow.append(h('label', '', 'name'), nameInput);

  const descRow = h('div', 'form-row');
  const descInput = h('input');
  descInput.type = 'text';
  descInput.placeholder = 'v ← βv + g';
  descRow.append(h('label', '', 'note'), descInput);

  const error = h('p', 'form-error', '');
  const actions = h('div', 'modal-actions');
  const cancel = h('button', 'btn', 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', () => closeHelp());
  const add = h('button', 'btn primary', sandbox ? 'Create block' : 'Save to Workshop');
  add.type = 'button';
  actions.append(cancel, add);
  body.append(nameRow, descRow, error, actions);

  add.addEventListener('click', () => {
    const res = state.editor?.groupSelection(nameInput.value.trim() || 'Custom block', descInput.value.trim());
    if (!res) return;
    if (res.error) {
      error.textContent = res.error;
      return;
    }
    const recipe = detectRecipe(res.def);
    const fresh = recipe && !isRecipeUnlocked(recipe.id);
    if (fresh) {
      state.progress.recipes = { ...(state.progress.recipes || {}), [recipe.id]: true };
      saveProgress(state.progress);
    }
    closeHelp();
    renderPalette();
    updateAvailableBlocks();
    if (recipe) {
      openRecipeLesson(recipe, { fresh, workshop: sandbox });
    } else {
      toast(sandbox ? 'Custom block created' : 'Custom block saved to the Workshop library');
    }
  });

  modal.append(head, body);
  overlay.append(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeHelp();
  });
  root.append(overlay);
  setTimeout(() => nameInput.focus(), 30);
}

function openRecipeLesson(recipe, { fresh = false, workshop = false } = {}) {
  closeHelp();
  const root = document.getElementById('modal-root');
  const overlay = h('div', 'modal-overlay');
  const modal = h('div', 'modal channel-modal');

  const head = h('div', 'modal-head');
  head.append(h('span', 'kicker', fresh ? 'METHOD RECOGNISED' : 'METHOD'), h('h2', '', recipe.name));
  const close = h('button', 'btn icon', '×');
  close.type = 'button';
  close.addEventListener('click', () => closeHelp());
  head.append(close);

  const body = h('div', 'modal-body');
  body.append(h('p', 'channel-help', recipe.lesson || 'A recognised numerical method.'));
  body.append(
    h(
      'p',
      'channel-help',
      workshop
        ? fresh
          ? 'It is now available in the Workshop Library.'
          : 'It is available in the Workshop Library.'
        : 'This method is available in the Workshop, not in the current campaign level. The lesson is the point here.',
    ),
  );
  if (fresh && !workshop) {
    body.append(h('p', 'channel-help', 'The Workshop copy has been recorded.'));
  }

  const actions = h('div', 'modal-actions');
  const done = h('button', 'btn primary', 'Got it');
  done.type = 'button';
  done.addEventListener('click', () => closeHelp());
  actions.append(done);
  body.append(actions);

  modal.append(head, body);
  overlay.append(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeHelp();
  });
  root.append(overlay);
}

function openLoopDialog() {
  closeHelp();
  const root = document.getElementById('modal-root');
  const overlay = h('div', 'modal-overlay');
  const modal = h('div', 'modal channel-modal');

  const head = h('div', 'modal-head');
  head.append(h('span', 'kicker', 'COMPOSE'), h('h2', '', 'Create a loop block'));
  const close = h('button', 'btn icon', '×');
  close.type = 'button';
  close.addEventListener('click', () => closeHelp());
  head.append(close);

  const body = h('div', 'modal-body');
  body.append(
    h(
      'p',
      'channel-help',
      'The selected blocks become the loop body. Wire one Loop stop block to the condition that should end the loop; its value is used as done. The body’s internal channels become loop state and the block is available in the Workshop.',
    ),
  );

  const nameRow = h('div', 'form-row');
  const nameInput = h('input');
  nameInput.type = 'text';
  nameInput.value = 'Loop block';
  nameInput.placeholder = 'Line search body';
  nameRow.append(h('label', '', 'name'), nameInput);

  const iterRow = h('div', 'form-row');
  const iterInput = h('input');
  iterInput.type = 'number';
  iterInput.min = '1';
  iterInput.max = '64';
  iterInput.step = '1';
  iterInput.value = '20';
  iterRow.append(h('label', '', 'max iterations'), iterInput);

  const descRow = h('div', 'form-row');
  const descInput = h('input');
  descInput.type = 'text';
  descInput.placeholder = 'repeats a trial until done';
  descRow.append(h('label', '', 'note'), descInput);

  const error = h('p', 'form-error', '');
  const actions = h('div', 'modal-actions');
  const cancel = h('button', 'btn', 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', () => closeHelp());
  const add = h('button', 'btn primary', 'Create loop');
  add.type = 'button';
  actions.append(cancel, add);
  body.append(nameRow, iterRow, descRow, error, actions);

  add.addEventListener('click', () => {
    const res = state.editor?.createLoopBlock(
      nameInput.value.trim() || 'Loop block',
      descInput.value.trim(),
      parseFloat(iterInput.value),
    );
    if (!res) return;
    if (res.error) {
      error.textContent = res.error;
      return;
    }
    const recipe = detectRecipe(res.def);
    const fresh = recipe && !isRecipeUnlocked(recipe.id);
    if (fresh) {
      state.progress.recipes = { ...(state.progress.recipes || {}), [recipe.id]: true };
      saveProgress(state.progress);
    }
    closeHelp();
    renderPalette();
    updateAvailableBlocks();
    if (recipe) {
      openRecipeLesson(recipe, { fresh, workshop: true });
    } else {
      toast('Loop block created for the Workshop');
    }
  });

  modal.append(head, body);
  overlay.append(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeHelp();
  });
  root.append(overlay);
  setTimeout(() => nameInput.focus(), 30);
}

function openBranchDialog() {
  closeHelp();
  const root = document.getElementById('modal-root');
  const overlay = h('div', 'modal-overlay');
  const modal = h('div', 'modal channel-modal');

  const head = h('div', 'modal-head');
  head.append(h('span', 'kicker', 'COMPOSE'), h('h2', '', 'Create a conditional block'));
  const close = h('button', 'btn icon', '×');
  close.type = 'button';
  close.addEventListener('click', () => closeHelp());
  head.append(close);

  const body = h('div', 'modal-body');
  body.append(
    h(
      'p',
      'channel-help',
      'The selected blocks become the then body. The block gains a cond input: a positive value runs the body, otherwise each output passes through its fallback input. Internal channels become branch state. The block is available in the Workshop.',
    ),
  );

  const nameRow = h('div', 'form-row');
  const nameInput = h('input');
  nameInput.type = 'text';
  nameInput.value = 'Branch block';
  nameInput.placeholder = 'Guarded update';
  nameRow.append(h('label', '', 'name'), nameInput);

  const descRow = h('div', 'form-row');
  const descInput = h('input');
  descInput.type = 'text';
  descInput.placeholder = 'runs the body only when cond > 0';
  descRow.append(h('label', '', 'note'), descInput);

  const error = h('p', 'form-error', '');
  const actions = h('div', 'modal-actions');
  const cancel = h('button', 'btn', 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', () => closeHelp());
  const add = h('button', 'btn primary', 'Create branch');
  add.type = 'button';
  actions.append(cancel, add);
  body.append(nameRow, descRow, error, actions);

  add.addEventListener('click', () => {
    const res = state.editor?.createConditionalBlock(
      nameInput.value.trim() || 'Branch block',
      descInput.value.trim(),
    );
    if (!res) return;
    if (res.error) {
      error.textContent = res.error;
      return;
    }
    closeHelp();
    renderPalette();
    updateAvailableBlocks();
    toast('Conditional block created for the Workshop');
  });

  modal.append(head, body);
  overlay.append(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeHelp();
  });
  root.append(overlay);
  setTimeout(() => nameInput.focus(), 30);
}

function openControlBodyDialog(def) {
  const control = def.definition?.control || def.control;
  if (!control) return;
  const bodies =
    control.kind === 'if'
      ? [
          ['then', control.then],
          ['else', control.else],
        ].filter(([, b]) => b)
      : [['loop', control.body]].filter(([, b]) => b);
  if (!bodies.length) return;
  closeHelp();
  const root = document.getElementById('modal-root');
  const overlay = h('div', 'modal-overlay');
  const modal = h('div', 'modal channel-modal');
  const head = h('div', 'modal-head');
  head.append(h('span', 'kicker', 'CONTROL'), h('h2', '', `${def.name} body`));
  const close = h('button', 'btn icon', '×');
  close.type = 'button';
  close.addEventListener('click', () => closeHelp());
  head.append(close);

  const bodyEl = h('div', 'modal-body');
  const renderBody = (label, body) => {
    bodyEl.append(h('h3', '', label));
    bodyEl.append(
      h(
        'p',
        'channel-help',
        `${body.nodes.length} blocks, ${body.edges.length} wires, ${(body.channels || []).length} channels. This is a read-only view.`,
      ),
    );
    const nodeById = new Map(body.nodes.map((n) => [n.id, n]));
    const name = (id) => {
      const n = nodeById.get(id);
      if (!n) return id;
      const d = getBlockDef(n.block);
      return `${d?.name || n.block}${n.params?.channel ? ` (${n.params.channel})` : ''}`;
    };
    bodyEl.append(h('p', 'channel-help', `Blocks: ${body.nodes.map((n) => name(n.id)).join(' · ')}`));
    if ((body.channels || []).length) {
      bodyEl.append(
        h('p', 'channel-help', `Channels: ${body.channels.map((c) => `${c.id}:${c.type}`).join(' · ')}`),
      );
    }
    bodyEl.append(
      h(
        'p',
        'channel-help',
        `Inputs: ${(body.inputs || []).map((p) => p.label).join(', ') || 'none'} · Outputs: ${(body.outputs || []).map((p) => p.label).join(', ') || 'none'}`,
      ),
    );
    const wireList = h('div', 'channel-help');
    wireList.append(h('strong', '', 'Wires'));
    for (const e of body.edges) {
      wireList.append(h('div', '', `${name(e.from)}.${e.fromPort} → ${name(e.to)}.${e.toPort}`));
    }
    bodyEl.append(wireList);
  };
  for (const [label, body] of bodies) renderBody(label, body);
  modal.append(head, bodyEl);
  overlay.append(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeHelp();
  });
  root.append(overlay);
}

function catColor(cat) {
  return (
    {
      Custom: '#e6d7a8',
      Evaluation: '#4fd1c5',
      Scalar: '#f2b544',
      Vector: '#7dd3c0',
      Matrix: '#b39ddb',
      Context: '#8ab4f8',
      Step: '#f08a5d',
      Search: '#e06c9f',
      Optimizer: '#6ee7a8',
      State: '#e06c9f',
      Control: '#8498ad',
    }[cat] || '#8aa'
  );
}

/* ------------------------------------------------------------------ */
/* state channels                                                      */
/* ------------------------------------------------------------------ */

function typeColor(type) {
  return { num: '#f2b544', vec: '#4fd1c5', mat: '#b39ddb' }[type] || '#8aa';
}

function renderChannels() {
  const bar = state.dom.channelBar;
  if (!bar) return;
  bar.textContent = '';
  bar.append(h('span', 'channel-label', 'STATE'));

  const xChip = h('span', 'channel-chip builtin');
  const xDot = h('span', 'channel-dot');
  xDot.style.background = typeColor('vec');
  xChip.append(xDot, h('span', 'channel-name', 'x'), h('span', 'channel-type', 'vec'));
  xChip.title = 'The scored iterate. Initialised from the level start.';
  bar.append(xChip);

  const channels = (state.editor?.getGraph() || state.graph)?.channels || [];
  for (const ch of channels) {
    const chip = h('span', 'channel-chip');
    const dot = h('span', 'channel-dot');
    dot.style.background = typeColor(ch.type);
    chip.append(dot, h('span', 'channel-name', ch.id), h('span', 'channel-type', ch.type));
    chip.title = `init ${JSON.stringify(ch.init)}`;
    const rm = h('button', 'channel-remove', '×');
    rm.type = 'button';
    rm.title = `Remove channel ${ch.id}`;
    rm.addEventListener('click', () => removeChannel(ch.id));
    chip.append(rm);
    bar.append(chip);
  }

  const add = h('button', 'channel-add', '+ channel');
  add.type = 'button';
  add.title = 'Declare a new state channel';
  add.addEventListener('click', openChannelDialog);
  bar.append(add);
}

function removeChannel(id) {
  if (!confirm(`Remove state channel "${id}"? Its source/sink nodes will be removed.`)) return;
  const g = state.editor?.getGraph() || state.graph;
  state.editor?.checkpoint();
  g.channels = (g.channels || []).filter((c) => c.id !== id);
  state.editor?.removeChannelNodes(id);
  state.dirty = true;
  renderChannels();
  showInspector(null);
  onGraphChange();
}

function suggestChannelName() {
  const used = new Set(((state.editor?.getGraph() || state.graph)?.channels || []).map((c) => c.id));
  for (const base of ['v', 'u', 'w', 's', 'x_prev', 'g_prev', 'H']) {
    if (!used.has(base)) return base;
  }
  let i = 2;
  while (used.has(`v${i}`)) i += 1;
  return `v${i}`;
}

function openChannelDialog() {
  closeHelp();
  const root = document.getElementById('modal-root');
  const overlay = h('div', 'modal-overlay');
  const modal = h('div', 'modal channel-modal');

  const head = h('div', 'modal-head');
  head.append(h('span', 'kicker', 'STATE'), h('h2', '', 'New channel'));
  const close = h('button', 'btn icon', '×');
  close.type = 'button';
  close.addEventListener('click', () => closeHelp());
  head.append(close);

  const body = h('div', 'modal-body');
  body.append(
    h(
      'p',
      'channel-help',
      'A state channel is one value carried from iteration to iteration. A source node reads last iteration’s value; a sink node writes the next one. Momentum needs one vector channel; BFGS needs three vectors and a number.',
    ),
  );

  const nameRow = h('div', 'form-row');
  const nameInput = h('input');
  nameInput.type = 'text';
  nameInput.value = suggestChannelName();
  nameInput.placeholder = 'v';
  nameRow.append(h('label', '', 'name'), nameInput);

  const typeRow = h('div', 'form-row');
  const typeSelect = h('select');
  for (const t of ['vec', 'num', 'mat']) {
    const o = h('option');
    o.value = t;
    o.textContent = t;
    typeSelect.append(o);
  }
  typeRow.append(h('label', '', 'type'), typeSelect);

  const initRow = h('div', 'form-row init-row');
  const initHost = h('div', 'init-host');
  initRow.append(h('label', '', 'initial'), initHost);

  const error = h('p', 'form-error', '');
  const actions = h('div', 'modal-actions');
  const cancel = h('button', 'btn', 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', () => closeHelp());
  const add = h('button', 'btn primary', 'Add channel');
  add.type = 'button';
  actions.append(cancel, add);
  body.append(nameRow, typeRow, initRow, error, actions);

  const renderInit = () => {
    initHost.textContent = '';
    if (typeSelect.value === 'num') {
      const i = h('input');
      i.type = 'number';
      i.step = '0.1';
      i.value = '0';
      i.dataset.init = 'num';
      initHost.append(i);
    } else if (typeSelect.value === 'vec') {
      for (const [k, v] of [
        ['x', '0'],
        ['y', '0'],
      ]) {
        const i = h('input');
        i.type = 'number';
        i.step = '0.1';
        i.value = v;
        i.dataset.init = k;
        i.placeholder = k;
        initHost.append(i);
      }
    } else {
      const sel = h('select');
      for (const v of ['identity', 'zero']) {
        const o = h('option');
        o.value = v;
        o.textContent = v;
        sel.append(o);
      }
      sel.dataset.init = 'mat';
      initHost.append(sel);
    }
  };
  typeSelect.addEventListener('change', renderInit);
  renderInit();

  add.addEventListener('click', () => {
    const name = nameInput.value.trim();
    if (!name) {
      error.textContent = 'Give the channel a name.';
      return;
    }
    if (name === 'x') {
      error.textContent = 'x is built in and cannot be redeclared.';
      return;
    }
    const graph = state.editor?.getGraph() || state.graph;
    if ((graph.channels || []).some((c) => c.id === name)) {
      error.textContent = `A channel named "${name}" already exists.`;
      return;
    }
    const type = typeSelect.value;
    let init;
    if (type === 'num') {
      const i = initHost.querySelector('input');
      const v = parseFloat(i?.value ?? '0');
      init = Number.isFinite(v) ? v : 0;
    } else if (type === 'vec') {
      const [ix, iy] = initHost.querySelectorAll('input');
      const x = parseFloat(ix?.value ?? '0');
      const y = parseFloat(iy?.value ?? '0');
      init = [Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0];
    } else {
      const sel = initHost.querySelector('select');
      init = sel?.value === 'zero' ? [[0, 0], [0, 0]] : [[1, 0], [0, 1]];
    }
    const ch = { id: name, type, init };
    state.editor?.checkpoint();
    if (!graph.channels) graph.channels = [];
    graph.channels.push(ch);
    state.editor?.addChannelNodes(ch);
    closeHelp();
    state.dirty = true;
    renderChannels();
    onGraphChange();
  });

  modal.append(head, body);
  overlay.append(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeHelp();
  });
  root.append(overlay);
  setTimeout(() => nameInput.focus(), 30);
}

/* ------------------------------------------------------------------ */
/* block inspector                                                     */
/* ------------------------------------------------------------------ */

function showInspector(id) {
  const host = state.dom.inspector;
  if (!host) return;
  const node = id ? state.graph?.nodes?.find((n) => n.id === id) : null;
  const def = node ? getBlockDef(node.block) : null;
  if (!node || !def) {
    host.classList.add('hidden');
    host.textContent = '';
    return;
  }
  host.classList.remove('hidden');
  host.textContent = '';

  const head = h('div', 'inspector-head');
  const titleWrap = h('div', 'inspector-title');
  titleWrap.append(h('span', 'eyebrow', 'BLOCK'), h('h4', '', state.editor.nodeTitle(node, def)));
  const tags = h('div', 'inspector-tags');
  tags.append(h('span', 'inspector-tag', `cost ${def.cost}`));
  if (def.composite) tags.append(h('span', 'inspector-tag shortcut', 'composite'));
  if (def.control) tags.append(h('span', 'inspector-tag shortcut', 'control'));
  if (def.custom) tags.append(h('span', 'inspector-tag custom', 'custom'));
  if (def.managed) tags.append(h('span', 'inspector-tag', 'managed'));
  if (def.special && !def.managed) tags.append(h('span', 'inspector-tag', 'boundary'));
  const close = h('button', 'btn icon inspector-close', '×');
  close.type = 'button';
  close.title = 'Close inspector';
  close.addEventListener('click', () => showInspector(null));
  head.append(titleWrap, tags, close);

  const details = h('p', 'inspector-details', def.details || def.desc || '');

  const grid = h('div', 'inspector-grid');
  const section = (label, rows, cls = '') => {
    if (!rows.length) return null;
    const sec = h('div', `inspector-section ${cls}`.trim());
    sec.append(h('h5', '', label));
    for (const r of rows) sec.append(r);
    return sec;
  };

  const portRow = (p, direction) => {
    const row = h('div', 'inspector-row');
    const badge = h('span', 'inspector-type', p.type);
    badge.style.color = typeColor(p.type);
    badge.style.borderColor = typeColor(p.type);
    const name = h('strong', '', p.label);
    const desc = h('span', 'inspector-desc', p.desc || '');
    row.append(badge, name, desc);
    return row;
  };

  const inSec = section('inputs', (def.inputs || []).map((p) => portRow(p, 'in')));
  const outSec = section('outputs', (def.outputs || []).map((p) => portRow(p, 'out')));

  const paramRows = [];
  for (const p of def.params || []) {
    const row = h('div', 'inspector-row param');
    const val = node.params?.[p.key] ?? p.default;
    let text = String(val);
    if (p.type === 'select') {
      const opt = (p.options || []).find((o) => String(o.value) === String(val));
      if (opt) text = opt.label;
    }
    row.append(h('strong', '', p.label), h('code', 'inspector-value', text), h('span', 'inspector-desc', p.desc || ''));
    paramRows.push(row);
  }
  const paramSec = section('parameters', paramRows);

  const graph = state.editor?.getGraph() || state.graph;
  const channel = node.params?.channel
    ? (graph.channels || []).find((c) => c.id === node.params.channel)
    : null;
  let channelSec = null;
  if (channel) {
    const row = h('div', 'inspector-row');
    const dot = h('span', 'channel-dot');
    dot.style.background = typeColor(channel.type);
    row.append(dot, h('strong', '', channel.id), h('span', 'inspector-desc', `type ${channel.type} · init ${JSON.stringify(channel.init)}`));
    channelSec = section('channel', [row]);
  }

  const sections = [inSec, outSec, paramSec, channelSec].filter(Boolean);
  grid.append(...sections);
  grid.style.gridTemplateColumns = inSec && outSec ? '1fr 1fr' : '1fr';
  host.append(head, details, grid);

  const actions = h('div', 'inspector-actions');
  if (!def.special) {
    const dup = h('button', 'btn', 'Duplicate');
    dup.type = 'button';
    dup.title = 'Duplicate this block (Ctrl/Cmd+D)';
    dup.addEventListener('click', () => {
      state.editor.duplicateNode(node.id);
    });
    actions.append(dup);
  }
  if (def.control) {
    const view = h('button', 'btn', 'View body');
    view.type = 'button';
    view.addEventListener('click', () => openControlBodyDialog(def));
    actions.append(view);
  }
  if (def.custom && !def.control) {
    const unpack = h('button', 'btn', 'Unpack into blocks');
    unpack.type = 'button';
    unpack.addEventListener('click', () => {
      if (state.editor.unpackCustomBlock(node.id)) showInspector(null);
    });
    actions.append(unpack);
  }
  if (def.custom && def.control) {
    const unpack = h('button', 'btn', 'Unpack body');
    unpack.type = 'button';
    unpack.title = 'Remove the loop block and restore its body for editing';
    unpack.addEventListener('click', () => {
      if (state.editor.unpackControlBlock(node.id)) showInspector(null);
    });
    actions.append(unpack);
  }
  if (def.composite) {
    const dec = h('button', 'btn', 'Decompose into primitives');
    dec.type = 'button';
    dec.addEventListener('click', () => {
      const ok = state.editor.decomposeNode(node.id);
      if (ok) showInspector(null);
    });
    actions.append(dec);
  }
  if (actions.children.length) host.append(actions);
}

function resetSolver() {
  const level = currentLevel();
  if (!level || !state.editor) return;
  const saved = hasSolver(level.id);
  if ((state.dirty || saved) && !confirm('Reset the solver to the starter graph? Your edits will be lost.')) return;
  clearTimeout(state.solverSaveTimer);
  state.solverSaveTimer = null;
  deleteSolver(level.id);
  state.graph = starterGraph(level);
  state.editor.setGraph(state.graph);
  state.dirty = false;
  state.restoredSaved = false;
  renderChannels();
  showInspector(null);
  resetRun();
}

/* ------------------------------------------------------------------ */
/* run lifecycle                                                       */
/* ------------------------------------------------------------------ */

function onGraphChange() {
  state.animToken++;
  state.animating = false;
  state.resultShown = false;
  state.resultDismissed = false;
  state.dirty = true;
  resetRun();
  updateAvailableBlocks();
  renderPalette();
  renderChannels();
  scheduleSolverSave();
  if (state.editor) showInspector(state.editor.selectedId);
}

function scheduleSolverSave() {
  if (!state.levelId) return;
  clearTimeout(state.solverSaveTimer);
  state.solverSaveTimer = setTimeout(flushSolverSave, 350);
}

function flushSolverSave() {
  if (!state.levelId || !state.editor) return;
  clearTimeout(state.solverSaveTimer);
  state.solverSaveTimer = null;
  saveSolver(state.levelId, state.editor.getGraph(), starterKey(currentLevel()));
}

function resetRun() {
  const level = currentLevel();
  if (!state.editor) return;
  state.animToken++;
  state.animating = false;
  state.playback = 0;
  state.resultShown = false;
  state.resultDismissed = false;
  state.engine = new Engine(level, state.editor.getGraph());
  state.map?.setTrace(level.start, [], 0);
  hideResult();
  updateGraphStatus();
  syncPlayback();
  updateControls();
}

function runAllAnimated() {
  if (state.animating) return;
  const level = currentLevel();
  const problems = validateGraph(state.editor.getGraph());
  if (problems.length) {
    updateGraphStatus();
    return;
  }
  state.animToken++;
  const token = state.animToken;
  state.resultShown = false;
  state.resultDismissed = false;
  state.engine = new Engine(level, state.editor.getGraph());
  state.playback = 0;
  hideResult();
  state.engine.runAll();
  const N = state.engine.steps.length;
  if (N === 0) {
    syncPlayback();
    updateControls();
    return;
  }
  state.animating = true;
  updateControls();
  const t0 = performance.now();
  const dur = Math.min(2300, 500 + N * 22);
  const frame = (now) => {
    if (token !== state.animToken) return;
    const t = Math.min(1, (now - t0) / dur);
    state.playback = Math.max(0, Math.floor(t * N));
    syncPlayback();
    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      state.playback = N;
      state.animating = false;
      syncPlayback();
      updateControls();
    }
  };
  requestAnimationFrame(frame);
}

function stepOnce() {
  if (!state.engine || state.engine.done || state.animating) return;
  state.resultDismissed = false;
  state.engine.step();
  state.playback = state.engine.steps.length;
  syncPlayback();
  updateControls();
}

function syncPlayback() {
  const level = currentLevel();
  if (!level || !state.engine || !state.map) return;
  const steps = state.engine.steps;
  const count = Math.max(0, Math.min(state.playback, steps.length));
  state.map.setTrace(level.start, steps, count);

  const last = count === 0 ? null : steps[count - 1];
  const used = count === 0 ? 0 : steps[count - 1].evalsAfter;
  const x = count === 0 ? level.start : steps[count - 1].xAfter;
  state.editor?.setValues(last?.values || null);
  const f = level.objective.f(x[0], x[1]);
  const g = level.objective.grad(x[0], x[1]);
  const gnorm = Math.hypot(g[0], g[1]);

  if (state.dom.budgetLabel) state.dom.budgetLabel.textContent = `${used} / ${level.budget}`;
  if (state.dom.budgetFill) {
    const pct = Math.max(0, Math.min(100, (used / level.budget) * 100));
    state.dom.budgetFill.style.width = `${pct}%`;
    state.dom.budgetFill.dataset.level = pct > 92 ? 'danger' : pct > 68 ? 'warn' : 'ok';
  }
  if (state.dom.mapFoot) {
    state.dom.mapFoot.textContent = `iter ${count}  ·  evals ${used}/${level.budget}  ·  f ${fmtNum(f)}  ·  ‖∇f‖ ${fmtNum(gnorm)}`;
  }
  updateTopStars();

  if (count === steps.length && state.engine.done && !state.animating) {
    showResult();
  }
}

function updateTopStars() {
  const level = currentLevel();
  if (!level || !state.dom.topStars) return;
  const saved = state.progress[level.id];
  state.dom.topStars.textContent = '';
  if (saved?.cleared && !showsStars(level)) {
    state.dom.topStars.append(h('span', 'stars top on', '✓ cleared'));
  } else {
    state.dom.topStars.append(starRow(saved?.stars || 0, 'top'));
  }
}

function updateGraphStatus() {
  if (!state.editor || !state.dom.graphStatus) return;
  const graph = state.editor.getGraph();
  const problems = validateGraph(graph);
  if (problems.length) {
    state.dom.graphStatus.textContent = `${problems.length} unconnected input${problems.length > 1 ? 's' : ''}`;
    state.dom.graphStatus.className = 'graph-status bad';
  } else {
    state.dom.graphStatus.textContent = `ready · ${graph.nodes.length} blocks`;
    state.dom.graphStatus.className = 'graph-status ok';
  }
  updateControls();
}

function updateControls() {
  if (!state.dom.runBtn) return;
  const graph = state.editor?.getGraph();
  const valid = graph && validateGraph(graph).length === 0;
  state.dom.runBtn.disabled = !valid || state.animating;
  state.dom.stepBtn.disabled = !valid || state.animating || !state.engine || state.engine.done;
}

/* ------------------------------------------------------------------ */
/* result card                                                         */
/* ------------------------------------------------------------------ */

function hideResult() {
  const old = state.dom.resultHost?.querySelector('.result-overlay');
  if (old) old.remove();
  state.resultShown = false;
}

function showResult() {
  if (state.resultShown || state.resultDismissed) return;
  const level = currentLevel();
  const engine = state.engine;
  if (!engine || !engine.done) return;
  const r = engine.result();
  state.resultShown = true;

  let earned = 0;
  if (r.reached) {
    earned = showsStars(level) ? starsFor(level, r.evals) : 0;
    const prev = state.progress[level.id] || { cleared: false, stars: 0, best: Infinity };
    state.progress[level.id] = {
      cleared: true,
      stars: Math.max(prev.stars || 0, earned),
      best: Math.min(prev.best ?? Infinity, r.evals),
    };
    saveProgress(state.progress);
    updateTopStars();
  }

  const overlay = h('div', 'result-overlay');
  const card = h('div', 'result-card');

  const kicker = h('span', 'result-kicker', r.reached ? 'MAP CLEARED' : 'RUN ENDED');
  card.append(kicker, h('h2', '', r.reached ? 'Target reached.' : failureTitle(r)));

  if (r.reached && showsStars(level)) {
    const stars = h('div', 'result-stars');
    stars.append(starRow(earned, 'large'));
    const note = h('span', 'result-star-note');
    const parText =
      earned === 3 ? 'under par' : earned === 2 ? 'good efficiency' : 'within budget';
    note.textContent = parText;
    stars.append(note);
    card.append(stars);
  } else if (r.reached) {
    card.append(h('p', 'result-star-note', 'Cleared — the next map is open.'));
  }

  const stats = h('div', 'result-stats');
  const addStat = (label, value) => {
    const d = h('div', 'stat');
    d.append(h('span', 'stat-label', label), h('strong', 'stat-value', value));
    stats.append(d);
  };
  addStat('evals', `${r.evals} / ${level.budget}`);
  addStat('iterations', String(r.iterations));
  addStat('final f', fmtNum(r.finalF));
  addStat('‖∇f‖', fmtNum(r.gradNorm));
  card.append(stats);

  const note = h('p', 'result-note', r.reached ? level.note : failureNote(r, level));
  card.append(note);

  const actions = h('div', 'result-actions');
  const edit = h('button', 'btn', 'Edit solver');
  edit.type = 'button';
  edit.addEventListener('click', () => {
    state.resultDismissed = true;
    overlay.remove();
    state.resultShown = false;
  });
  const retry = h('button', 'btn', 'Run again');
  retry.type = 'button';
  retry.addEventListener('click', () => {
    overlay.remove();
    state.resultShown = false;
    runAllAnimated();
  });
  actions.append(edit, retry);

  const idx = levelIndexOf(level.id);
  const next = LEVELS[idx + 1];
  if (next && (r.reached || levelUnlocked(idx + 1, LEVELS, state.progress))) {
    const nextBtn = h('button', 'btn primary', 'Next map →');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', () => startLevel(next.id));
    actions.append(nextBtn);
  } else if (r.reached && !next) {
    const done = h('button', 'btn primary', 'Back to maps');
    done.type = 'button';
    done.addEventListener('click', () => {
      flushSolverSave();
      state.levelId = null;
      state.level = null;
      render();
    });
    actions.append(done);
  }

  card.append(actions);
  overlay.append(card);
  state.dom.resultHost?.append(overlay);
}

function failureTitle(r) {
  switch (r.status) {
    case 'budget':
      return 'Out of budget.';
    case 'stalled':
      return 'Stalled.';
    case 'diverged':
      return 'Left the map.';
    case 'maxiter':
      return 'Iteration limit.';
    case 'error':
      return 'Graph error.';
    default:
      return 'Not there yet.';
  }
}

function failureNote(r, level) {
  const base = {
    budget: 'The evaluation budget ran out before reaching the target. Cheaper blocks or a better direction may help.',
    stalled: 'The iterate stopped moving. The step size may have collapsed, or the gradient estimate is too coarse.',
    diverged: 'The iterate blew up. A line search or a smaller step usually fixes this.',
    maxiter: 'The iteration cap was hit. Progress may be too slow per step.',
    error: r.error || 'The graph could not run.',
  }[r.status] || 'The run ended before reaching the target.';
  return `${base} ${level.hint || 'Study the path and the map; the failure mode is the clue.'}`;
}

/* ------------------------------------------------------------------ */
/* help modal                                                          */
/* ------------------------------------------------------------------ */

function openHelp() {
  closeHelp();
  const root = document.getElementById('modal-root');
  const overlay = h('div', 'modal-overlay');
  const modal = h('div', 'modal');

  const head = h('div', 'modal-head');
  head.append(h('span', 'kicker', 'FIELD MANUAL'), h('h2', '', 'How to play'));
  const close = h('button', 'btn icon', '×');
  close.type = 'button';
  close.addEventListener('click', () => closeHelp());
  head.append(close);

  const body = h('div', 'modal-body');
  const steps = [
    ['01', 'Read the map', 'The terrain is the objective f(x, y). Bright rings are level sets. The green dashed ring is the target; the amber path is your solver.'],
    ['02', 'Wire a solver', 'Drag from an output port (right) to a matching input port (left). Ports are typed: amber = number, teal = vector, violet = matrix. Click a wire to remove it.'],
    ['03', 'Spend evaluations', 'Only blocks that query the objective cost budget. Arithmetic, memory, and wiring are free. The budget bar counts every unique f(x) evaluation.'],
    ['04', 'Beat the par', 'Clear the target to earn a star. Use fewer evaluations for two or three. Each map starts from its own scaffold; making it work, or making it cheaper, is the game.'],
    ['05', 'Inspect and decompose', 'Select any block to read its ports and parameters. State is explicit: a channel has a source that reads last iteration’s value and a sink that writes the next. Composite blocks — Momentum, BFGS, the gradient and Hessian stencils, the decaying step — can be decomposed into the primitive graph; the template the engine runs is the graph you see.'],
    ['06', 'Keep and reuse', 'Your solver autosaves per level. Shift-click several blocks and press ⊞ group to save them as a custom block for the Workshop. In campaign levels, grouping also discovers named recipes. In the Workshop, place one Loop stop block in a body and press ⟳ loop to author a loop block; select a body and press ⑂ if to author a conditional block. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes, and Ctrl/Cmd+D duplicates the selected block.'],
    ['07', 'Discover recipes', 'Group a body that behaves like a named method — Momentum, Nesterov, CG, AdaGrad, RMSProp, Adam, Backtracking — and the recipe is added to your campaign pool. Campaign levels use Essentials + discovered recipes; Workshop levels are free play with a foldable full Library.'],
  ];
  for (const [n, title, text] of steps) {
    const row = h('div', 'modal-step');
    row.append(h('span', 'modal-num', n), (() => {
      const d = h('div', 'modal-copy');
      d.append(h('h3', '', title), h('p', '', text));
      return d;
    })());
    body.append(row);
  }

  const legend = h('div', 'modal-legend');
  for (const [label, color] of [
    ['number', '#f2b544'],
    ['vector', '#4fd1c5'],
    ['matrix', '#b39ddb'],
  ]) {
    const row = h('span', 'legend-row');
    const dot = h('span', 'legend-dot');
    dot.style.background = color;
    row.append(dot, h('span', '', label));
    legend.append(row);
  }
  legend.append(h('span', 'legend-hint', 'Hover a block for its description. Delete removes a selected block.'));
  body.append(legend);

  const actions = h('div', 'modal-actions');
  const start = h('button', 'btn primary', 'Start descending');
  start.type = 'button';
  start.addEventListener('click', () => closeHelp());
  actions.append(start);
  body.append(actions);

  modal.append(head, body);
  overlay.append(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeHelp();
  });
  root.append(overlay);
  saveSeen();
}

function closeHelp() {
  const root = document.getElementById('modal-root');
  if (root) root.textContent = '';
}
