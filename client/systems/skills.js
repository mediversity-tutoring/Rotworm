/**
 * Rotworm Killer 3.0 — Skill System
 * Accessors, purchase logic, and computed stat helpers.
 */

import { SKILLS } from '../data/skills.js';
import { player }  from './player.js';
import {
  getWealthBonus, getWisdomBonus, getSwiftnessCDR,
  getDangerBossBonus, getDangerUberBonus,
} from './potions.js';

// ── Core accessors ───────────────────────────────────────────────────

export function getLevel(id) {
  return player.skillLevels[id] ?? 0;
}

export function requirementsMet(id) {
  const reqs = SKILLS[id].requires;
  if (!reqs) return true;
  return Object.entries(reqs).every(([req, minLvl]) => getLevel(req) >= minLvl);
}

export function canBuyNext(id) {
  const skill = SKILLS[id];
  if (!skill) return false;
  const lvl = getLevel(id);
  if (lvl >= skill.maxLevel) return false;
  if (!requirementsMet(id)) return false;
  return player.gold >= skill.costs[lvl];
}

export function buySkill(id) {
  if (!canBuyNext(id)) return false;
  const skill = SKILLS[id];
  const lvl   = getLevel(id);
  player.gold -= skill.costs[lvl];
  player.skillLevels[id] = lvl + 1;
  return true;
}

// ── Shorthand ────────────────────────────────────────────────────────
const lv = (id) => getLevel(id);

// ── Auto-attack (A1–A4) ──────────────────────────────────────────────
/** Returns auto-attack cooldown in ms; Infinity when A1 = 0 (not unlocked). */
export function autoAttackCooldown() {
  const l = lv('A1');
  if (l === 0) return Infinity;
  return Math.max(200, Math.floor((700 - 50 * l) * (1 - getSwiftnessCDR())));
}
export const autoAttackEnabled  = () => lv('A1') > 0;
export const autoAttackDmgMult  = () => (1 + 0.1 * lv('A2')) * (1 + 0.1 * lv('A4'));
export const autoMultiChance    = () => Math.min(1, 0.1 * lv('A3'));
export const autoThirdChance    = () => Math.min(1, 0.1 * lv('A4'));

// ── Manual click (K1–K12) ────────────────────────────────────────────
/** Manual attack cooldown in ms (base 300 ms, K5 reduces it). */
export const manualAttackCooldown  = () => Math.max(100, Math.floor((300 - 20 * lv('K5')) * (1 - getSwiftnessCDR())));
export const clickDmgMult          = () => 1 + 0.2 * lv('K1');
export const clickMaxHpBonus       = () => 0.01 * lv('K2');
export const clickAoEPct           = () => 0.01 * lv('K3');
export const doubleStrikeChance    = () => 0.03 * lv('K4');
export const adrenalineResetChance = () => 0.02 * lv('K6');
export const sweptExtraChance      = () => 0.03 * lv('K7');
export const whirlwindDoubleChance = () => 0.02 * lv('K8');
export const decapChance           = () => 0.005 * lv('K9');
export const forcedUberChance      = () => 0.01 * lv('K10');
export const battlefieldPurgeChance= () => 0.05 * lv('K11');
export const momentumDmgPerClick   = () => 0.000001 * lv('K12');

// ── Fireball (C1–C4) ─────────────────────────────────────────────────
export const fireballEnabled         = () => lv('C1') > 0;
/** Returns fraction of monster maxHp dealt by fireball (5% + 5%/lvl). */
export const fireballDmgPct          = () => (5 + 5 * lv('C1')) / 100;
export const fireballCooldown        = () => Math.max(10000, Math.floor((20000 - 1000 * lv('C2')) * (1 - getSwiftnessCDR())));
export const fireballInstakillChance = () => 0.02 * lv('C3');
export const fireballResetChance     = () => 0.02 * lv('C4');

// ── Magic Missile / Heavy MM (S1–S4) ─────────────────────────────────
export const missileEnabled          = () => lv('S1') > 0;
export const missileDmgPct           = () => 0.07 * lv('S1');
export const missileCooldown         = () => Math.max(2000, Math.floor((15000 - 500 * lv('S1') - 500 * lv('S2')) * (1 - getSwiftnessCDR())));
export const missileTargets          = () => 1 + Math.floor(0.5 * lv('S2'));
export const tripleMissileChance     = () => 0.05 * lv('S3');
export const ultimateExplosionChance = () => 0.03 * lv('S4');

// ── Sudden Death (S9–S12) ────────────────────────────────────────────
/** Multiplicative damage bonus vs bosses (S9). */
export const bossDmgBonus      = () => 1 + 0.02 * lv('S9');
/** Boss damage-taken multiplier (S10). */
export const bossDefReduction  = () => 1 + 0.02 * lv('S10');
export const suddenDeathEnabled= () => lv('S11') > 0;
export const suddenDeathCooldown = () => Math.max(150000, Math.floor((600000 - 45000 * lv('S11')) * (1 - getSwiftnessCDR())));
/** Duration in ms of double-damage buff after Sudden Death (0 if S12 = 0). */
export const doubleBuffDuration = () => lv('S12') === 0 ? 0 : (30 + 3 * lv('S12')) * 1000;

// ── Economy (B1–B4) ──────────────────────────────────────────────────
export const goldMult       = () => 1 + 0.05 * lv('B1') + getWealthBonus();
export const expMult        = () => 1 + 0.05 * lv('B2') + getWisdomBonus();
/** Extra boss/uber spawn chance from B4 and Potion of Danger. */
export const bossSpawnBonus = () => ({
  boss: 0.02 * lv('B4') + getDangerBossBonus(),
  uber: 0.01 * lv('B4') + getDangerUberBonus(),
});

// ── Crafting skills (S6, S8) ──────────────────────────────────────────
/** Bonus drop chance multiplier from S6 – Mystic Salvaging. */
export const mysticSalvageMult    = () => 1 + 0.05 * lv('S6');
/** Combined material harvest + mystic salvage multiplier for drop rolls. */
export const materialDropMult     = () => (1 + 0.05 * lv('B3')) * mysticSalvageMult();
/** Chance for a boss kill to trigger a random potion effect (S8 – Grand Alchemist). */
export const grandAlchemistChance = () => 0.02 * lv('S8');
