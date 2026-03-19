/**
 * Rotworm Killer 3.0 — Crafting Recipe Definitions
 * Potion crafting from essences, Boss Cores, Uber Cores, and gold.
 * Each potion has 3 recipe variants; one is randomly active per session.
 * All potions last 5 minutes (see potions.js).
 */

import { getActivePotions, POTION_CATEGORY } from '../systems/potions.js';

export const CRAFTING_RECIPES = {

  // ── Tier 1 – Small Potions (Level 8+) ─────────────────────────────

  wealthSmall: {
    name: 'Small Potion of Wealth',
    tier: 1, levelReq: 8, goldCost: 500,
    effect: '+25% gold gain for 5 min',
    variants: [
      { green: 8, blue: 1 },
      { green: 5, blue: 3 },
      { green: 3, blue: 5 },
    ],
  },
  wisdomSmall: {
    name: 'Small Potion of Wisdom',
    tier: 1, levelReq: 8, goldCost: 500,
    effect: '+25% exp gain for 5 min',
    variants: [
      { green: 8, blue: 1 },
      { green: 5, blue: 3 },
      { green: 3, blue: 5 },
    ],
  },
  swiftnessSmall: {
    name: 'Small Potion of Swiftness',
    tier: 1, levelReq: 8, goldCost: 500,
    effect: '-5% all cooldowns for 5 min',
    variants: [
      { green: 8, blue: 1 },
      { green: 5, blue: 3 },
      { green: 3, blue: 5 },
    ],
  },

  // ── Tier 2 – Medium Potions (Level 20+) ────────────────────────────

  wealthMedium: {
    name: 'Medium Potion of Wealth',
    tier: 2, levelReq: 20, goldCost: 5000,
    effect: '+35% gold gain for 5 min',
    variants: [
      { green: 12, blue: 4,  yellow: 1 },
      { green: 6,  blue: 8,  yellow: 2 },
      { green: 4,  blue: 4,  yellow: 4 },
    ],
  },
  wisdomMedium: {
    name: 'Medium Potion of Wisdom',
    tier: 2, levelReq: 20, goldCost: 5000,
    effect: '+35% exp gain for 5 min',
    variants: [
      { green: 12, blue: 4,  yellow: 1 },
      { green: 6,  blue: 8,  yellow: 2 },
      { green: 4,  blue: 4,  yellow: 4 },
    ],
  },
  swiftnessMedium: {
    name: 'Medium Potion of Swiftness',
    tier: 2, levelReq: 20, goldCost: 5000,
    effect: '-7% all cooldowns for 5 min',
    variants: [
      { green: 12, blue: 4,  yellow: 1 },
      { green: 6,  blue: 8,  yellow: 2 },
      { green: 4,  blue: 4,  yellow: 4 },
    ],
  },

  // ── Tier 3 – Large Potions (Level 50+) ─────────────────────────────

  wealthLarge: {
    name: 'Large Potion of Wealth',
    tier: 3, levelReq: 50, goldCost: 50000,
    effect: '+50% gold gain for 5 min',
    variants: [
      { blue: 25, yellow: 10, red: 2 },
      { blue: 15, yellow: 15, red: 5 },
      { blue: 10, yellow: 10, red: 8 },
    ],
  },
  wisdomLarge: {
    name: 'Large Potion of Wisdom',
    tier: 3, levelReq: 50, goldCost: 50000,
    effect: '+50% exp gain for 5 min',
    variants: [
      { blue: 25, yellow: 10, red: 2 },
      { blue: 15, yellow: 15, red: 5 },
      { blue: 10, yellow: 10, red: 8 },
    ],
  },
  swiftnessLarge: {
    name: 'Large Potion of Swiftness',
    tier: 3, levelReq: 50, goldCost: 50000,
    effect: '-10% all cooldowns for 5 min',
    variants: [
      { blue: 25, yellow: 10, red: 2 },
      { blue: 15, yellow: 15, red: 5 },
      { blue: 10, yellow: 10, red: 8 },
    ],
  },

  // ── Tier 4 – Master Potions (Level 100+) ───────────────────────────

  madness: {
    name: 'Potion of Madness',
    tier: 4, levelReq: 100, goldCost: 500_000,
    effect: 'Faster respawn & +5 max monsters for 5 min',
    variants: [
      { yellow: 60, red: 15, bossCore: 1 },
      { yellow: 30, red: 30, bossCore: 1 },
      { yellow: 40, red: 20, bossCore: 2 },
    ],
  },
  danger: {
    name: 'Potion of Danger',
    tier: 4, levelReq: 100, goldCost: 1_000_000,
    effect: '+5% boss spawn & +2% uber boss spawn for 5 min',
    variants: [
      { yellow: 40, red: 30, uberCore: 1 },
      { yellow: 20, red: 40, uberCore: 1 },
      { yellow: 30, red: 20, uberCore: 2 },
    ],
  },
};

/** Grouped by tier for tab rendering. */
export const TIER_GROUPS = [
  { tier: 1, label: 'T1',     potions: ['wealthSmall',  'wisdomSmall',  'swiftnessSmall']  },
  { tier: 2, label: 'T2',     potions: ['wealthMedium', 'wisdomMedium', 'swiftnessMedium'] },
  { tier: 3, label: 'T3',     potions: ['wealthLarge',  'wisdomLarge',  'swiftnessLarge']  },
  { tier: 4, label: '★ MSTR', potions: ['madness', 'danger']                               },
];

// ── Session variant roll ──────────────────────────────────────────────
// One variant (0-2) per potion type, rolled once per page load.

/** Active variant index per potion type for this session. */
export const ACTIVE_VARIANTS = {};
for (const type of Object.keys(CRAFTING_RECIPES)) {
  ACTIVE_VARIANTS[type] = Math.floor(Math.random() * 3);
}

/** Returns the currently active recipe ingredient map for a potion type. */
export function getActiveRecipe(type) {
  const recipe = CRAFTING_RECIPES[type];
  if (!recipe) return null;
  return recipe.variants[ACTIVE_VARIANTS[type]];
}

/**
 * Check if a player has the materials to craft a potion.
 * @param {string} type     Potion type key
 * @param {Object} player   Player object (gold, level, essences, bossCores, uberCores)
 * @returns {{ ok: boolean, reason?: string }}
 */
export function canCraft(type, player) {
  const recipe = CRAFTING_RECIPES[type];
  if (!recipe) return { ok: false, reason: 'Unknown potion' };
  if (player.level < recipe.levelReq)  return { ok: false, reason: `Requires level ${recipe.levelReq}` };
  if (player.gold  < recipe.goldCost)  return { ok: false, reason: 'Not enough gold' };

  // Prevent crafting a potion while another potion in the same category is active.
  const active = getActivePotions();
  const cat    = POTION_CATEGORY[type];
  if (cat && active[cat]) {
    return { ok: false, reason: 'Potion already active' };
  }

  const ing = getActiveRecipe(type);
  for (const key of ['green', 'blue', 'yellow', 'red']) {
    const need = ing[key] ?? 0;
    if (need > 0 && (player.essences[key] ?? 0) < need) {
      return { ok: false, reason: `Need ${need}x ${key} essence` };
    }
  }
  if ((ing.bossCore ?? 0) > (player.bossCores ?? 0)) {
    return { ok: false, reason: `Need ${ing.bossCore}x Boss Core` };
  }
  if ((ing.uberCore ?? 0) > (player.uberCores ?? 0)) {
    return { ok: false, reason: `Need ${ing.uberCore}x Uber Core` };
  }
  return { ok: true };
}

/**
 * Deduct crafting costs from the player object.
 * Only call after canCraft() returned { ok: true }.
 */
export function consumeCraftingMaterials(type, player) {
  const recipe = CRAFTING_RECIPES[type];
  const ing    = getActiveRecipe(type);
  player.gold -= recipe.goldCost;
  for (const key of ['green', 'blue', 'yellow', 'red']) {
    player.essences[key] = (player.essences[key] ?? 0) - (ing[key] ?? 0);
  }
  player.bossCores = (player.bossCores ?? 0) - (ing.bossCore ?? 0);
  player.uberCores = (player.uberCores ?? 0) - (ing.uberCore ?? 0);
}
/** Refund crafting costs after a failed craft attempt. */
export function refundCraftingMaterials(type, player) {
  const recipe = CRAFTING_RECIPES[type];
  const ing    = getActiveRecipe(type);
  player.gold += recipe.goldCost;
  for (const key of ['green', 'blue', 'yellow', 'red']) {
    player.essences[key] = (player.essences[key] ?? 0) + (ing[key] ?? 0);
  }
  player.bossCores = (player.bossCores ?? 0) + (ing.bossCore ?? 0);
  player.uberCores = (player.uberCores ?? 0) + (ing.uberCore ?? 0);
}
// ── Ingredient label helpers ─────────────────────────────────────────

const ESSENCE_LABELS = { green: '💚', blue: '💙', yellow: '💛', red: '❤️' };

/** Returns a human-readable ingredient list for a recipe. */
export function formatIngredients(ing) {
  const parts = [];
  for (const [key, emoji] of Object.entries(ESSENCE_LABELS)) {
    if ((ing[key] ?? 0) > 0) parts.push(`${ing[key]}×${emoji}`);
  }
  if ((ing.bossCore ?? 0) > 0) parts.push(`${ing.bossCore}×🔮`);
  if ((ing.uberCore ?? 0) > 0) parts.push(`${ing.uberCore}×💜`);
  return parts.join(' ');
}
