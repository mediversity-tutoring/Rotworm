/**
 * Rotworm Killer 3.0 — Forge System
 * Player state getters, effect getters, and upgrade logic for the 3 forge slots.
 */

import { player, fmt, queueAction } from './player.js';
import { FORGE_LEVEL_COSTS, FORGE_FLAT_DATA, FORGE_PCT_DATA, FORGE_ECON_DATA } from '../data/forge.js';

// ── State getters ─────────────────────────────────────────────────────────────
export const getForgeFlatLevel  = () => player.forgeFlatLevel  || 0;
export const getForgePctLevel   = () => player.forgePctLevel   || 0;
export const getForgeEconLevel  = () => player.forgeEconLevel  || 0;
export const getIronOre         = () => player.ironOre         || 0;
export const getSoulOrb         = () => player.soulOrb         || 0;
export const getMagicSulphur    = () => player.magicSulphur    || 0;

// ── Effect getters ────────────────────────────────────────────────────────────

/** Flat damage bonus {minBonus, maxBonus} — added to weapon range BEFORE % multipliers. */
export function getFlatDmgBonus() {
  const lv = getForgeFlatLevel();
  if (lv === 0) return { minBonus: 0, maxBonus: 0 };
  return FORGE_FLAT_DATA[lv - 1];
}

/** PCT bonus object from the Max % Damage slot. All fields are 0 if slot not upgraded. */
export function getForgePctBonuses() {
  const lv = getForgePctLevel();
  if (lv === 0) return { cb: 0, gfb: 0, hc: 0, dp: 0, gs: 0, sd: 0 };
  return FORGE_PCT_DATA[lv - 1];
}

/** Economy bonus object from the Economy slot. All fields are 0 if slot not upgraded. */
export function getForgeEconBonuses() {
  const lv = getForgeEconLevel();
  if (lv === 0) return { gold: 0, exp: 0, boss: 0, ess: 0, pot: 0 };
  return FORGE_ECON_DATA[lv - 1];
}

// ── Upgrade checks ────────────────────────────────────────────────────────────
function _check(currentLevel, materialCount, materialCost) {
  if (currentLevel >= 10) return { ok: false, reason: 'Max level reached' };
  const c = FORGE_LEVEL_COSTS[currentLevel];
  if (materialCount < materialCost)
    return { ok: false, reason: `Need ${materialCost} material` };
  if ((player.bossCores || 0) < c.bossCores)
    return { ok: false, reason: `Need ${c.bossCores}× boss core` };
  if (c.uberCores > 0 && (player.uberCores || 0) < c.uberCores)
    return { ok: false, reason: `Need ${c.uberCores}× uber core` };
  if (player.gold < c.gold)
    return { ok: false, reason: `Need ${fmt(c.gold)} gp` };
  return { ok: true };
}

export function canForgeFlat() {
  const lv = getForgeFlatLevel();
  return _check(lv, getIronOre(), lv < 10 ? FORGE_FLAT_DATA[lv].cost : Infinity);
}
export function canForgePct() {
  const lv = getForgePctLevel();
  return _check(lv, getSoulOrb(), lv < 10 ? FORGE_PCT_DATA[lv].cost : Infinity);
}
export function canForgeEcon() {
  const lv = getForgeEconLevel();
  return _check(lv, getMagicSulphur(), lv < 10 ? FORGE_ECON_DATA[lv].cost : Infinity);
}

// ── Upgrade execution ─────────────────────────────────────────────────────────
function _spend(currentLevel, materialKey, materialCost) {
  const c = FORGE_LEVEL_COSTS[currentLevel];
  player[materialKey]  = (player[materialKey]  || 0) - materialCost;
  player.bossCores     = (player.bossCores     || 0) - c.bossCores;
  if (c.uberCores > 0)
    player.uberCores   = (player.uberCores     || 0) - c.uberCores;
  player.gold         -= c.gold;
}

export function forgeFlat() {
  const check = canForgeFlat();
  if (!check.ok) return false;
  const lv = getForgeFlatLevel();
  _spend(lv, 'ironOre', FORGE_FLAT_DATA[lv].cost);
  player.forgeFlatLevel = lv + 1;
  queueAction({ type: 'forgeSlot', slot: 'flat', level: lv + 1 });
  return true;
}

export function forgePct() {
  const check = canForgePct();
  if (!check.ok) return false;
  const lv = getForgePctLevel();
  _spend(lv, 'soulOrb', FORGE_PCT_DATA[lv].cost);
  player.forgePctLevel = lv + 1;
  queueAction({ type: 'forgeSlot', slot: 'pct', level: lv + 1 });
  return true;
}

export function forgeEcon() {
  const check = canForgeEcon();
  if (!check.ok) return false;
  const lv = getForgeEconLevel();
  _spend(lv, 'magicSulphur', FORGE_ECON_DATA[lv].cost);
  player.forgeEconLevel = lv + 1;
  queueAction({ type: 'forgeSlot', slot: 'econ', level: lv + 1 });
  return true;
}
