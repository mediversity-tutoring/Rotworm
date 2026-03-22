/**
 * Rotworm Killer 3.0 — Potion System
 * Active potion state, activation, multipliers.
 * Duration: 5 minutes per potion.
 * Only one potion per category may be active at a time.
 * Tiers within the same category (wealth/wisdom/swiftness) replace each other.
 */

export const POTION_DURATION_MS = 5 * 60 * 1000; // 5 minutes

/** Maps each potion type to its exclusivity category. */
export const POTION_CATEGORY = {
  wealthSmall:     'wealth',
  wealthMedium:    'wealth',
  wealthLarge:     'wealth',
  wisdomSmall:     'wisdom',
  wisdomMedium:    'wisdom',
  wisdomLarge:     'wisdom',
  swiftnessSmall:  'swiftness',
  swiftnessMedium: 'swiftness',
  swiftnessLarge:  'swiftness',
  madness:         'madness',
  danger:          'danger',
};

export const POTION_NAMES = {
  wealthSmall:     'Small Potion of Wealth',
  wealthMedium:    'Medium Potion of Wealth',
  wealthLarge:     'Large Potion of Wealth',
  wisdomSmall:     'Small Potion of Wisdom',
  wisdomMedium:    'Medium Potion of Wisdom',
  wisdomLarge:     'Large Potion of Wisdom',
  swiftnessSmall:  'Small Potion of Swiftness',
  swiftnessMedium: 'Medium Potion of Swiftness',
  swiftnessLarge:  'Large Potion of Swiftness',
  madness:         'Potion of Madness',
  danger:          'Potion of Danger',
};

export const POTION_EMOJI = {
  wealth:    '💰',
  wisdom:    '✨',
  swiftness: '⚡',
  madness:   '🌀',
  danger:    '💀',
};

// Bonus fractions per potion type
const WEALTH_BONUS   = { wealthSmall: 0.25,  wealthMedium: 0.35,  wealthLarge: 0.50 };
const WISDOM_BONUS   = { wisdomSmall: 0.25,  wisdomMedium: 0.35,  wisdomLarge: 0.50 };
const SWIFTNESS_CDR  = { swiftnessSmall: 0.05, swiftnessMedium: 0.07, swiftnessLarge: 0.10 };

// Active potions: category → { type, expiresAt }
let _active = {};

// ── Activation ───────────────────────────────────────────────────────

// ── Potion Duration Multiplier (skill 16 — Potion Mastery) ───────────
// Wired at startup via main.js to avoid circular import.
let _potionDurMultFn = () => 1;
export function setPotionDurationMultFn(fn) { _potionDurMultFn = fn; }

/** Activate a potion. Replaces any active potion in the same category.
 * @param {string} type  potion type key
 * @returns {boolean}  true if activated
 */
export function activatePotion(type) {
  const cat = POTION_CATEGORY[type];
  if (!cat) return false;
  // Prevent crafting a potion if one in the same category is already active
  if (_get(cat)) return false;
  _active[cat] = { type, expiresAt: Date.now() + POTION_DURATION_MS * _potionDurMultFn() };
  return true;
}

/** @private Returns the active entry for a category, or null if expired/absent. */
function _get(cat) {
  const p = _active[cat];
  if (!p) return null;
  if (Date.now() > p.expiresAt) { delete _active[cat]; return null; }
  return p;
}

// ── Multiplier accessors ──────────────────────────────────────────────

/** Additive bonus fraction for gold gain (0 if no wealth potion active). */
export function getWealthBonus() {
  const p = _get('wealth');
  return p ? (WEALTH_BONUS[p.type] ?? 0) : 0;
}

/** Additive bonus fraction for exp gain (0 if no wisdom potion active). */
export function getWisdomBonus() {
  const p = _get('wisdom');
  return p ? (WISDOM_BONUS[p.type] ?? 0) : 0;
}

/** Cooldown reduction fraction subtracted from base cooldown (0 if no swiftness potion). */
export function getSwiftnessCDR() {
  const p = _get('swiftness');
  return p ? (SWIFTNESS_CDR[p.type] ?? 0) : 0;
}

/** Whether Potion of Madness is currently active. */
export function isMadnessActive() {
  return _get('madness') !== null;
}

/** Whether Potion of Danger is currently active. */
export function isDangerActive() {
  return _get('danger') !== null;
}

/** Extra monsters on screen granted by Potion of Madness (+5). */
export function getMadnessMonsterBonus() {
  return isMadnessActive() ? 5 : 0;
}

/**
 * Effective respawn delay in ms.
 * Potion of Madness halves the respawn delay.
 */
export function getEffectiveRespawnDelay(baseDelay) {
  return isMadnessActive() ? Math.floor(baseDelay * 0.5) : baseDelay;
}

/** Additional boss spawn chance bonus from Potion of Danger (+5%). */
export function getDangerBossBonus() {
  return isDangerActive() ? 0.05 : 0;
}

/** Additional uber boss spawn chance bonus from Potion of Danger (+2%). */
export function getDangerUberBonus() {
  return isDangerActive() ? 0.02 : 0;
}

// ── UI snapshot ───────────────────────────────────────────────────────

/**
 * Returns a map of currently active potions with remaining time.
 * Also prunes expired entries.
 * @returns {{ [category]: { type, remainingMs } }}
 */
export function getActivePotions() {
  const now    = Date.now();
  const result = {};
  for (const [cat, p] of Object.entries(_active)) {
    if (p.expiresAt > now) {
      result[cat] = { type: p.type, remainingMs: p.expiresAt - now };
    } else {
      delete _active[cat];
    }
  }
  return result;
}

/** Serialize active potions for save state. Expired entries are excluded. */
export function serializePotions() {
  const now = Date.now();
  return Object.entries(_active)
    .filter(([, p]) => p.expiresAt > now)  // never save already-expired potions
    .map(([cat, p]) => ({ cat, type: p.type, expiresAt: p.expiresAt }));
}

/**
 * Restore active potions from save state.
 * @param {Array}  data        Serialized potion array from the server.
 * @param {number} offlineSec  Seconds the player was offline — each potion's
 *                             expiry is shifted forward by this amount so the
 *                             timer was effectively paused during offline time.
 */
export function deserializePotions(data, offlineSec = 0) {
  _active = {};
  if (!Array.isArray(data)) return;
  const now    = Date.now();
  const offset = Math.max(0, offlineSec) * 1000;
  data.forEach(({ cat, type, expiresAt }) => {
    const adjusted = (expiresAt || 0) + offset;
    if (cat && type && adjusted > now) _active[cat] = { type, expiresAt: adjusted };
  });
}

// ── Timed reward buffs (from hourly/daily reward system) ─────────────

const _BUFF_IDS = ['buff_atk', 'buff_cdr', 'buff_exp', 'buff_loot'];
const BUFF_DURATION_MS = 5 * 60 * 1000;  // 5 minutes

/**
 * Activate a reward buff. Stored in _active alongside potions for free persistence.
 * @param {'buff_atk'|'buff_cdr'|'buff_exp'|'buff_loot'} id
 * @param {number} [durationMs] Optional duration override (default: 5 min)
 */
export function activateBuff(id, durationMs = BUFF_DURATION_MS) {
  if (!_BUFF_IDS.includes(id)) return;
  _active[id] = { type: id, expiresAt: Date.now() + durationMs };
}

/** Returns true if a reward buff is currently active and not expired. */
export function isBuffActive(id) {
  const b = _active[id];
  if (!b) return false;
  if (Date.now() > b.expiresAt) { delete _active[id]; return false; }
  return true;
}

/** Returns remaining ms for a buff (0 if not active). */
export function getBuffRemaining(id) {
  if (!isBuffActive(id)) return 0;
  return Math.max(0, _active[id].expiresAt - Date.now());
}

/** Returns all active buff ids with their remaining ms. */
export function getActiveBuffs() {
  const now = Date.now();
  const result = {};
  for (const id of _BUFF_IDS) {
    const b = _active[id];
    if (b && b.expiresAt > now) result[id] = b.expiresAt - now;
    else if (b) delete _active[id];
  }
  return result;
}
