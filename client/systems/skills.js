/**
 * Rotworm Killer 3.0 â€” Skill System v2
 * SP (Skill Point) economy, graph reachability, 18 new skill effects.
 */

import { SKILLS, REVERSE_GRAPH } from '../data/skills.js';
import { player, queueAction }   from './player.js';
import { getWealthBonus, getWisdomBonus, getSwiftnessCDR,
         getDangerBossBonus, getDangerUberBonus, isBuffActive } from './potions.js';
import {
  getKillsDmgBonus, getGoldAchievementBonus, getPotionDurationAchBonus,
  getFireballCooldownAch, getFireballDmgAch,
  getHellsCoreChanceAch, getHellsCoreHpDmgAch, getMagicMaxWpnDmgBonus,
  getMaterialDropAch, getBossSpawnAch,
} from './achievements.js';
import { getForgePctBonuses, getForgeEconBonuses } from './forge.js';
import { SD_MAX_CHANCE } from '../data/config.js';

// â”€â”€ SP helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/** Total Skill Points earned by leveling (levels 1â€“300 only). */
export function spEarned(level) {
  const l = (level != null ? level : player.level);
  return (
    Math.min(l, 100) +
    Math.floor(Math.max(0, Math.min(l, 200) - 100) / 2) +
    Math.floor(Math.max(0, Math.min(l, 300) - 200) / 4)
  );
}

/** Sum of all allocated skill levels. */
export function spSpent() {
  return Object.values(player.skillLevels).reduce((sum, v) => sum + (v | 0), 0);
}

/** Total SP pool (earned + hell forge + respec). */
export function spTotal() {
  return spEarned() + (player.hellForgeSp || 0) + (player.respecSp || 0);
}

/** SP available to allocate. */
export function spAvailable() {
  return spTotal() - spSpent();
}

/** SP from the respec pool (spend first, no gold cost). */
export function respecSpAvailable() { return player.respecSp || 0; }

/** Gold cost for the NEXT SP allocation (n = total already spent). */
export function spGoldCost(n) {
  return Math.round(500 * Math.pow(1.045, n));
}

/** Gold fee to remove one skill point. */
export function spUnallocateFee() {
  const l = player.level;
  if (l <= 30)  return l * 20;
  if (l <= 80)  return l * 25;
  if (l <= 150) return l * 50;
  if (l <= 250) return l * 75;
  return l * 100;
}

// â”€â”€ Accessors â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function getLevel(id) {
  return player.skillLevels[id] ?? 0;
}
const lv = (id) => getLevel(String(id));

// â”€â”€ Graph reachability â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/**
 * A skill is reachable if at least one of its predecessors
 * (from REVERSE_GRAPH) is currently allocated (level â‰¥ 1) OR is node 0.
 */
export function isReachable(id) {
  const n = Number(id);
  for (const src of (REVERSE_GRAPH[n] || [])) {
    if (src === 0) return true;
    if ((player.skillLevels[String(src)] ?? 0) >= 1) return true;
  }
  return false;
}

/**
 * Returns true if removing 1 point from skill `id` (potentially to 0)
 * would orphan any currently-allocated skill (leave it without a
 * reachable predecessor).
 */
export function wouldOrphan(id) {
  if (lv(id) > 1) return false;  // skill stays allocated â€” no risk
  const n = Number(id);
  for (const [yStr, yLv] of Object.entries(player.skillLevels)) {
    if ((yLv | 0) <= 0 || yStr === id) continue;
    const y     = Number(yStr);
    const preds = REVERSE_GRAPH[y] || [];
    const ok    = preds.some(src => {
      if (src === 0) return true;
      if (src === n) return false;  // being removed
      return (player.skillLevels[String(src)] ?? 0) >= 1;
    });
    if (!ok) return true;
  }
  return false;
}

// â”€â”€ Purchase / unallocate â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function canAddPoint(id) {
  const skill = SKILLS[id];
  if (!skill) return false;
  if (lv(id) >= skill.maxPoints) return false;
  if (lv(id) === 0 && !isReachable(id)) return false;
  if (player.level < (skill.minLevel || 1)) return false;
  if (spAvailable() <= 0) return false;
  // Respec SP is free — only check gold when none available
  if ((player.respecSp || 0) === 0 && player.gold < spGoldCost(spSpent())) return false;
  return true;
}

export function canUnallocatePoint(id) {
  if (lv(id) <= 0) return false;
  if (wouldOrphan(id)) return false;
  if (player.gold < spUnallocateFee()) return false;
  return true;
}

export function addPoint(id) {
  if (!canAddPoint(id)) return false;
  if ((player.respecSp || 0) > 0) {
    player.respecSp -= 1;
  } else {
    const cost = spGoldCost(spSpent());
    player.gold -= cost;
  }
  player.skillLevels[id] = lv(id) + 1;
  queueAction({ type: 'upgradeSkill', id });
  return true;
}

export function unallocatePoint(id) {
  if (!canUnallocatePoint(id)) return false;
  const fee   = spUnallocateFee();
  player.gold -= fee;
  const newLv  = lv(id) - 1;
  if (newLv <= 0) delete player.skillLevels[id];
  else            player.skillLevels[id] = newLv;
  player.respecSp = (player.respecSp || 0) + 1;
  queueAction({ type: 'unallocateSkill', id });
  return true;
}

// â”€â”€ Hell Forge SP â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function hellForgeSp()        { return player.hellForgeSp || 0; }
export function nextHellForgeSpCost() { return (player.hellForgeSp || 0) + 1; }  // Hell Tokens
export function nextHellForgeSpGold() { return spGoldCost(spSpent()); }
export function canBuyHellForgeSp() {
  if (player.level < 300)                             return false;  // only after level cap
  if (hellForgeSp() >= 5)                           return false;
  if ((player.hellTokens || 0) < nextHellForgeSpCost()) return false;
  if (player.gold < nextHellForgeSpGold())           return false;
  return true;
}
export function buyHellForgeSp() {
  if (!canBuyHellForgeSp()) return false;
  const tokens = nextHellForgeSpCost();
  const gold   = nextHellForgeSpGold();
  player.hellTokens  = (player.hellTokens || 0) - tokens;
  player.gold        -= gold;
  player.hellForgeSp  = hellForgeSp() + 1;
  queueAction({ type: 'buyHellForgeSp' });
  return true;
}

// â”€â”€ Hell Key â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function canForgeHellKey() {
  if (player.level < 100)             return false;  // level 100 required
  if ((player.hellTokens || 0) < 3)   return false;
  return true;
}
export function forgeHellKey() {
  if (!canForgeHellKey()) return false;
  player.hellTokens = (player.hellTokens || 0) - 3;
  player.hellKeys   = (player.hellKeys   || 0) + 1;
  queueAction({ type: 'forgeHellKey' });
  return true;
}

// SKILL EFFECTS
// Summoning (S1-S6), Offensive Spells (S7-S12), Economy (S13-S18)

/** Manual click attack cooldown in ms - FIXED at 800ms, not affected by skills. */
export function manualAttackCooldown() {
  return 800;
}
/** Click damage multiplier - no skill bonus (skills 1-6 buff the archer). */
export const clickDmgMult = () => (1 + getForgePctBonuses().cb) * (1 + getKillsDmgBonus()) * (isBuffActive('buff_atk') ? 1.1 : 1);

// Summoning (S1-S6) - Minotaur Archer buffs
/** Archer is always active - no unlock needed. */
export const archerEnabled    = () => true;
/** S1 Sharpshooter: base 1200ms, -100ms/lv, min 200ms. */
export const archerCooldown   = () => Math.max(200, Math.round((1200 - 100 * lv('1')) * (1 - getSwiftnessCDR()) * (isBuffActive('buff_cdr') ? 0.9 : 1)));
/** S2 Power Bolt: base 100% weapon dmg, +10%/lv. */
export const archerDmgPct     = () => (1 + 0.1 * lv('2')) * (1 + getKillsDmgBonus()) * (isBuffActive('buff_atk') ? 1.1 : 1);
/** Upgraded Minotaur Hunter sprite at S2 lv10. */
export const archerMaxSprite  = () => lv('2') >= 10;
/** S3 Deadly Precision: 5% crit chance per level. */
export const archerCritChance    = () => 0.05 * lv('3');
/** S3 Deadly Precision: +20% crit damage multiplier per level (1.0 base + bonus). */
export const archerCritDmgMult   = () => 1 + 0.2 * lv('3');
/** S4 Dual Crossbow: 10% extra-target chance per level (cap 100%). */
export const archerDualChance    = () => Math.min(1, 0.1 * lv('4'));
/** S5 Rain of Bolts: 1% chance per level to hit ALL non-boss monsters. */
export const archerRainChance    = () => 0.01 * lv('5');
/** S5 Rain of Bolts: each non-boss takes 2%*lv of its max HP as damage when triggered. */
export const archerRainHpPct     = () => 0.02 * lv('5');
/** S6 Triple Bolt Crossbow: 10% third-target chance per level (cap 100%). */
export const archerTripleChance  = () => Math.min(1, 0.1 * lv('6'));

// Offensive Spells (S7-S12)
/** S7 Heavy Magic Missile: active when lv>=1. */
export const missileEnabled   = () => lv('7') > 0;
/** S7 HMM: base 10s, -0.5s/lv, min 5s. */
export const missileCooldown  = () => Math.max(5000, Math.round((10000 - 500 * lv('7')) * (isBuffActive('buff_cdr') ? 0.9 : 1)));

/** S8 Great Fireball: active when lv>=1. */
export const fireballEnabled  = () => lv('8') > 0;
/** S8 Great Fireball: 27.5% + 2.5%/lv of target max HP. */
export const fireballDmgPct   = () => ((27.5 + 2.5 * lv('8')) / 100 + getFireballDmgAch() + getForgePctBonuses().gfb) * (1 + getKillsDmgBonus());
/** S9 Fireball Cooldown: base 10s, -0.5s/lv, min 5s. */
export const fireballCooldown = () => Math.max(5000, Math.round((10000 - 500 * lv('9') - getFireballCooldownAch()) * (isBuffActive('buff_cdr') ? 0.9 : 1)));
/** S10 Hell's Core: 1%/lv chance on each fireball. */
export const hellsCoreChance  = () => 0.01 * lv('10') + getHellsCoreChanceAch() + getForgePctBonuses().hc;

/** Hell's Core - percentage of target max HP used for base damage. */
export const hellsCoreHpPct      = () => 0.25 + getHellsCoreHpDmgAch();
/** Hell's Core - weapon damage multiplier. */
export const hellsCoreWeaponMult = () => 1 + getMagicMaxWpnDmgBonus();
/** Global all-damage multiplier from kill/weapon achievement bonuses. */
export const globalDmgMult       = () => 1 + getKillsDmgBonus();

/** S11 Blood Rage: active when lv>=1. */
export const bloodRageEnabled  = () => lv('11') > 0;
/** S11 Blood Rage: +10%/lv damage bonus during burst. */
export const bloodRageDmgBonus = () => 0.1 * lv('11');

/** S12 Sudden Death: 5% + 0.5%/lv on boss spawn. Max 10%. */
export const suddenDeathEnabled = () => lv('12') > 0;
export const suddenDeathChance  = () => {
  const l = lv('12');
  if (l === 0) return 0;
  return Math.min(SD_MAX_CHANCE, (4.5 + l * 0.5) / 100 + getForgePctBonuses().sd);
};

// Economy (S13-S18)
export const goldMult = () => {
  return (1 + 0.02 * lv('13') + getWealthBonus() + getGoldAchievementBonus() + getForgeEconBonuses().gold) * (isBuffActive('buff_loot') ? 2 : 1);
};
export const expMult = () => {
  return (1 + 0.02 * lv('14') + getWisdomBonus() + getForgeEconBonuses().exp) * (isBuffActive('buff_exp') ? 2 : 1);
};
export const materialDropMult = () => {
  return (1 + 0.015 * lv('15') + getMaterialDropAch() + getForgeEconBonuses().ess) * (isBuffActive('buff_loot') ? 2 : 1);
};
export const potionDurationMult = () => {
  return 1 + 0.015 * lv('16') + getPotionDurationAchBonus() + getForgeEconBonuses().pot;
};
export const bossSpawnBonus = () => ({
  boss: 0.005 * lv('17') + getDangerBossBonus() + getBossSpawnAch() + getForgeEconBonuses().boss,
  uber: getDangerUberBonus(),
});
export const hellTokenDropEnabled = () => lv('18') > 0;
export const hellTokenDropChances = () => ({
  boss: Math.min(0.02, 0.01 + 0.001 * Math.max(0, lv('18') - 1)),
  uber: Math.min(0.03, 0.02 + 0.001 * Math.max(0, lv('18') - 1)),
});

// Compatibility stubs (old skills removed)
export const autoAttackEnabled     = () => false;
export const autoAttackCooldown    = () => Infinity;
export const autoAttackDmgMult     = () => 1;
export const autoMultiChance       = () => 0;
export const autoThirdChance       = () => 0;
export const bossDmgBonus          = () => 1;
export const bossDefReduction      = () => 1;
export const missileTargets        = () => 0;
export const tripleMissileChance   = () => 0;
export const ultimateExplosionChance = () => 0;
export const suddenDeathCooldown   = () => Infinity;
export const doubleBuffDuration    = () => 0;
export const grandAlchemistChance  = () => 0;
export const momentumDmgPerClick   = () => (player.momentumMult = 0, 0);
export const clickMaxHpBonus       = () => 0;
export const clickAoEPct           = () => 0;
export const frontSweepChance      = () => 0;
export const deadlyPrecisionChance    = () => 0;
export const deadlyPrecisionDuration  = () => 0;
export const growingRageBonus      = () => 0;
export const groundshakerChance    = () => 0;
export const doubleStrikeChance  = () => 0;
export const adrenalineResetChance = () => 0;
export const sweptExtraChance    = () => 0;
export const whirlwindDoubleChance = () => 0;
export const decapChance         = () => 0;
export const forcedUberChance    = () => 0;
export const battlefieldPurgeChance = () => 0;
export const fireballInstakillChance = () => 0;
export const fireballResetChance = () => 0;

// â”€â”€ Needed by old nav.js canBuyNext check â€” returns false always â”€â”€â”€â”€
export function canBuyNext() { return false; }
