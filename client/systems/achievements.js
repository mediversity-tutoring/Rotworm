/**
 * Rotworm Killer 3.0 — Achievements System
 *
 * Tracks achievement unlock conditions and exposes bonus accessor functions
 * that can be imported by skills.js and other systems.
 */

import { player }              from './player.js';
import { ACHIEVEMENTS, SKILL_TREES } from '../data/achievements.js';
import { WEAPONS }             from '../data/config.js';

// ── Achievement check helpers ─────────────────────────────────────────────────

function _slv(id) { return player.skillLevels?.[id] ?? 0; }

function _meetsRequirement(req) {
  switch (req.type) {
    case 'potionsCrafted':
      return (player.potionsCrafted ?? 0) >= req.value;
    case 'totalKills':
      return (player.totalKills ?? 0) >= req.value;
    case 'goldHeld':
      return (player.gold ?? 0) >= req.value;
    case 'allWeapons':
      return (player.unlockedWeapons?.size ?? 0) >= WEAPONS.length;
    case 'treeUnlocked': {
      const ids = SKILL_TREES[req.tree] ?? [];
      return ids.length > 0 && ids.every(id => _slv(id) >= 1);
    }
    case 'treeMaxed': {
      const ids = SKILL_TREES[req.tree] ?? [];
      return ids.length > 0 && ids.every(id => _slv(id) >= 10);
    }
    default:
      return false;
  }
}

/**
 * Check all achievements and add any newly met ones to player.achievements.
 * Returns an array of newly unlocked achievement objects (empty if none).
 */
export function checkAchievements() {
  const newlyUnlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (player.achievements.has(ach.id)) continue;
    if (_meetsRequirement(ach.req)) {
      player.achievements.add(ach.id);
      newlyUnlocked.push(ach);
    }
  }
  return newlyUnlocked;
}

// ── Bonus accessors ───────────────────────────────────────────────────────────
// These are called by skills.js to incorporate achievement bonuses into
// existing multiplier functions. All return numeric bonuses (not multipliers).

function _has(id)  { return player.achievements.has(id); }

/**
 * All-damage bonus from kills + weapons achievements (not stacking tiers — highest wins).
 * Returns e.g. 0.05 for +5%
 */
export function getKillsDmgBonus() {
  let bonus = 0;
  if (_has('kills_3'))   bonus = 0.05;
  else if (_has('kills_2')) bonus = 0.03;
  else if (_has('kills_1')) bonus = 0.01;
  if (_has('weapons_all')) bonus += 0.10;
  return bonus;
}

/**
 * Gold income bonus (highest tier replaces lower). Returns e.g. 0.03 for +3%.
 */
export function getGoldAchievementBonus() {
  if (_has('gold_3'))   return 0.05;
  if (_has('gold_2'))   return 0.03;
  if (_has('gold_1'))   return 0.01;
  return 0;
}

/**
 * Potion duration bonus (highest tier replaces lower). Returns e.g. 0.035 for +3.5%.
 */
export function getPotionDurationAchBonus() {
  if (_has('alchemy_4')) return 0.05;
  if (_has('alchemy_3')) return 0.035;
  if (_has('alchemy_2')) return 0.02;
  if (_has('alchemy_1')) return 0.01;
  return 0;
}

/** Fireball cooldown reduction from magic_unlock (-1000ms). Returns ms to subtract. */
export function getFireballCooldownAch() { return _has('magic_unlock') ? 1000 : 0; }

/** Fireball damage bonus from magic_unlock (+10%). Returns 0.10 or 0. */
export function getFireballDmgAch()      { return _has('magic_unlock') ? 0.10 : 0; }

/** Hell's Core extra chance from magic_max (+5%). Returns 0.05 or 0. */
export function getHellsCoreChanceAch()  { return _has('magic_max') ? 0.05 : 0; }

/** Hell's Core HP damage bonus from magic_max (+5%). Returns 0.05 or 0. */
export function getHellsCoreHpDmgAch()   { return _has('magic_max') ? 0.05 : 0; }

/** Extra weapon damage bonus from magic_max (+50%). Returns 0.50 or 0. */
export function getMagicMaxWpnDmgBonus() { return _has('magic_max') ? 0.50 : 0; }

/** Deadly Precision duration bonus from melee_unlock (+2000ms). Returns ms to add. */
export function getDPDurationAch()       { return _has('melee_unlock') ? 2000 : 0; }

/** Deadly Precision chance bonus from melee_unlock (+5%). Returns 0.05 or 0. */
export function getDPChanceAch()         { return _has('melee_unlock') ? 0.05 : 0; }

/** Groundshaker chance bonus from melee_max (+1%). Returns 0.01 or 0. */
export function getGroundshakerChanceAch() { return _has('melee_max') ? 0.01 : 0; }

/** Extra material drop rate from econ_unlock (+5%). Returns 0.05 or 0. */
export function getMaterialDropAch()     { return _has('econ_unlock') ? 0.05 : 0; }

/** Boss spawn bonus from econ_max (+1.5pp = 0.015). Returns 0.015 or 0. */
export function getBossSpawnAch()        { return _has('econ_max') ? 0.015 : 0; }
