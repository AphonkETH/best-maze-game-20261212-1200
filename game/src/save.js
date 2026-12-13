// save.js — localStorage persistence: campaign stars/locks, best runs,
// ghost recordings, achievements, lifetime stats and accessibility options.

const SAVE_KEY = 'sunken-atlas-ii-v1';

export function defaultSave() {
  return {
    version: 1,
    stars: {},            // chartId -> 0..3
    bestTime: {},         // chartId -> seconds
    bestSteps: {},        // chartId -> steps
    ghosts: {},           // chartId -> [[t, x, y], ...] best-run recording
    achievements: {},     // achievementId -> true
    dailyDone: {},        // daily seed string -> stars
    stats: {
      runs: 0, victories: 0, steps: 0, seconds: 0, roses: 0, relics: 0,
      portals: 0, flares: 0, echoes: 0, chalk: 0, heartsLost: 0, chartsInked: 0,
    },
    options: {
      music: true, sfx: true, highContrast: false, reduceMotion: false,
      lantern: 1.0, keymap: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' },
    },
  };
}

export function loadSave(storage = safeStorage()) {
  const base = defaultSave();
  if (!storage) return base;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    // Shallow-merge over defaults so new fields never break old saves.
    return {
      ...base, ...parsed,
      stats: { ...base.stats, ...(parsed.stats || {}) },
      options: { ...base.options, ...(parsed.options || {}),
        keymap: { ...base.options.keymap, ...((parsed.options || {}).keymap || {}) } },
    };
  } catch {
    return base;
  }
}

export function storeSave(save, storage = safeStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false; // quota / private mode: the game simply plays unsaved
  }
}

function safeStorage() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const probe = '__atlas_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

/** A chart is unlocked when it is first, or the previous chart has a star. */
export function chartUnlocked(save, chartId) {
  if (chartId <= 1) return true;
  return (save.stars[chartId - 1] || 0) > 0;
}

export function totalStars(save) {
  return Object.values(save.stars).reduce((a, b) => a + (b || 0), 0);
}

/** Record a finished run; returns true when it set a new best (ghost kept). */
export function recordRun(save, chartId, result, ghostTrack) {
  const prevStars = save.stars[chartId] || 0;
  save.stars[chartId] = Math.max(prevStars, result.stars);
  const prevBest = save.bestTime[chartId];
  const isBest = prevBest === undefined || result.time < prevBest;
  if (isBest) {
    save.bestTime[chartId] = result.time;
    save.bestSteps[chartId] = result.steps;
    if (ghostTrack && ghostTrack.length > 1) {
      // Cap the recording so localStorage stays lean (~12 min at 5 Hz).
      save.ghosts[chartId] = ghostTrack.slice(0, 3600);
    }
  }
  return isBest;
}
