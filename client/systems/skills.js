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
  getDPDurationAch, getDPChanceAch,
  getGroundshakerChanceAch, getMaterialDropAch, getBossSpawnAch,
} from './achievements.js';
import { getForgePctBonuses, getForgeEconBonuses } from './forge.js';
import { SD_BASE_CHANCE, SD_CHANCE_PER_LV, SD_MAX_CHANCE } from '../data/config.js';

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
  if (player.hellKeyUnlocked)          return false;
  if ((player.hellTokens || 0) < 3)   return false;
  return true;
}
export function forgeHellKey() {
  if (!canForgeHellKey()) return false;
  player.hellTokens     = (player.hellTokens || 0) - 3;
  player.hellKeyUnlocked = true;
  queueAction({ type: 'forgeHellKey' });
  return true;
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// SKILL EFFECTS â€” these power the combat/spells/economy systems
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

// â”€â”€ Melee (skills 1â€“6) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/** Manual click attack cooldown in ms. */
export function manualAttackCooldown() {
  const n = lv('1');
  if (n === 0) return Math.round(300 * (isBuffActive('buff_cdr') ? 0.9 : 1));
  return Math.max(100, Math.round((300 - 22 * (n - 1)) * (1 - getSwiftnessCDR()) * (isBuffActive('buff_cdr') ? 0.9 : 1)));
}
export const clickDmgMult         = () => (1 + 0.1 * lv('2') + getForgePctBonuses().cb) * (1 + getKillsDmgBonus()) * (isBuffActive('buff_atk') ? 1.1 : 1);
export const frontSweepChance     = () => Math.min(1, 0.1 * lv('3'));
export const deadlyPrecisionChance   = () => (lv('4') > 0 ? ((9 + lv('4')) / 100 + getDPChanceAch()) : getDPChanceAch()) + getForgePctBonuses().dp;
export const deadlyPrecisionDuration = () => (4500 + 500 * lv('4')) + getDPDurationAch();  // ms
export function growingRageBonus() {
  const n = lv('5');
  if (n === 0) return 0;
  const stacks = Math.floor((player.totalClicks || 0) / 10000);
  return Math.min(n * 0.1, n * 0.001 * stacks);
}
export const groundshakerChance = () => 0.01 * lv('6') + getGroundshakerChanceAch() + getForgePctBonuses().gs;

// â”€â”€ Summon & Magic (skills 7â€“12) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const archerEnabled    = () => lv('7') > 0;
export const archerCooldown   = () => Math.max(300, Math.round((800 - 50 * lv('7')) * (1 - getSwiftnessCDR()) * (isBuffActive('buff_cdr') ? 0.9 : 1)));
export const archerDmgPct     = () => ((50 + 5 * lv('8')) / 100) * (1 + getKillsDmgBonus()) * (isBuffActive('buff_atk') ? 1.1 : 1);
export const archerMaxSprite  = () => lv('8') >= 10;

export const fireballEnabled  = () => lv('9') > 0;
export const fireballDmgPct   = () => ((25 + 2.5 * lv('9')) / 100 + getFireballDmgAch() + getForgePctBonuses().gfb) * (1 + getKillsDmgBonus());
export const fireballCooldown = () => Math.max(5000, Math.round((10000 - 500 * lv('10') - getFireballCooldownAch()) * (isBuffActive('buff_cdr') ? 0.9 : 1)));
export const hellsCoreChance  = () => 0.01 * lv('11') + getHellsCoreChanceAch() + getForgePctBonuses().hc;

/** Hell's Core — percentage of target max HP used for base damage (includes magic_max bonus). */
export const hellsCoreHpPct      = () => 0.25 + getHellsCoreHpDmgAch();
/** Hell's Core — weapon damage multiplier (includes magic_max weapon bonus). */
export const hellsCoreWeaponMult = () => 1 + getMagicMaxWpnDmgBonus();
/** Global all-damage multiplier from kill/weapon achievement bonuses. */
export const globalDmgMult       = () => 1 + getKillsDmgBonus();

export const suddenDeathEnabled = () => lv('12') > 0;
export const suddenDeathChance  = () => Math.min(SD_MAX_CHANCE, SD_BASE_CHANCE + SD_CHANCE_PER_LV * lv('12') + getForgePctBonuses().sd);

// â”€â”€ Economy (skills 13â€“18) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const goldMult = () => {
  const n = lv('13');
  return (1 + (n > 0 ? (10 + n) / 100 : 0) + getWealthBonus() + getGoldAchievementBonus() + getForgeEconBonuses().gold) * (isBuffActive('buff_loot') ? 2 : 1);
};
export const expMult = () => {
  const n = lv('14');
  return (1 + (n > 0 ? (10 + n) / 100 : 0) + getWisdomBonus() + getForgeEconBonuses().exp) * (isBuffActive('buff_exp') ? 2 : 1);
};
export const materialDropMult = () => {
  const n = lv('15');
  return (1 + (n > 0 ? (5 + n) / 100 : 0) + getMaterialDropAch() + getForgeEconBonuses().ess) * (isBuffActive('buff_loot') ? 2 : 1);
};
export const potionDurationMult = () => {
  const n = lv('16');
  return 1 + (n > 0 ? (5 + n) / 100 : 0) + getPotionDurationAchBonus() + getForgeEconBonuses().pot;
};
export const bossSpawnBonus = () => {
  const n = lv('17');
  return {
    boss: (n > 0 ? (0.5 + 0.5 * n) / 100 : 0) + getDangerBossBonus() + getBossSpawnAch() + getForgeEconBonuses().boss,
    uber: (n > 0 ? (0.25 + 0.25 * n) / 100 : 0) + getDangerUberBonus(),
  };
};
export const hellTokenDropEnabled = () => lv('18') > 0;
export const hellTokenDropChances = () => ({
  boss: Math.min(0.20, 0.10 + 0.01 * Math.max(0, lv('18') - 1)),  // 10× testing rate
  uber: Math.min(0.30, 0.20 + 0.01 * Math.max(0, lv('18') - 1)),  // 10× testing rate
});

// â”€â”€ Compatibility stubs (removed skills) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const autoAttackEnabled   = () => false;
export const missileEnabled      = () => false;
export const autoAttackCooldown  = () => Infinity;
export const autoAttackDmgMult  = () => 1;
export const autoMultiChance    = () => 0;
export const autoThirdChance    = () => 0;
export const bossDmgBonus       = () => 1;
export const bossDefReduction   = () => 1;
export const missileCooldown    = () => Infinity;
export const missileTargets     = () => 0;
export const tripleMissileChance   = () => 0;
export const ultimateExplosionChance = () => 0;
export const suddenDeathCooldown = () => Infinity;
export const doubleBuffDuration  = () => 0;
export const grandAlchemistChance = () => 0;
export const momentumDmgPerClick  = () => (player.momentumMult = 0, 0);
// Old click/auto refs â€” all return neutral values
export const clickMaxHpBonus     = () => 0;
export const clickAoEPct         = () => 0;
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
