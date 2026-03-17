import { WEAPONS, AREAS, expForLevel } from '../data/config.js';

export const player = {
  gold:            0,
  exp:             0,
  level:           1,
  expToNext:       expForLevel(1), // 100
  weaponIndex:     0,
  unlockedWeapons: new Set([0]),
  lastAttackTime:  0,
  areaIndex:       0,
  maxAreaIndex:    0,
  skillLevels:     {},   // { A1: 3, C1: 2, ... }
  momentumMult:    0,    // K12: accumulated permanent damage multiplier
  lastSavedAt:     0,    // UTC ms timestamp of last save (for offline calc)
};

export function getWeapon() {
  return WEAPONS[player.weaponIndex];
}

export function gainExp(amount) {
  player.exp += amount;
  while (player.exp >= player.expToNext) {
    player.exp      -= player.expToNext;
    player.level    += 1;
    player.expToNext = expForLevel(player.level);
  }
}

export function gainGold(amount) {
  player.gold += amount;
}

export function loadState(state) {
  player.level           = state.level;
  player.exp             = state.exp;
  player.gold            = state.gold;
  player.weaponIndex     = state.weaponIndex;
  player.unlockedWeapons = new Set(state.unlockedWeapons);
  player.expToNext       = expForLevel(player.level);
  player.areaIndex       = state.areaIndex    ?? 0;
  player.maxAreaIndex    = state.maxAreaIndex ?? 0;
  player.skillLevels     = state.skillLevels  ?? {};
  player.momentumMult    = state.momentumMult ?? 0;
  player.lastSavedAt     = state.savedAt      ?? Date.now();
}

export function getSerializable() {
  return {
    level:           player.level,
    exp:             player.exp,
    gold:            player.gold,
    weaponIndex:     player.weaponIndex,
    unlockedWeapons: [...player.unlockedWeapons],
    areaIndex:       player.areaIndex,
    maxAreaIndex:    player.maxAreaIndex,
    skillLevels:     player.skillLevels,
    momentumMult:    player.momentumMult,
    savedAt:         Date.now(),
  };
}

export function resetProgress() {
  player.gold            = 0;
  player.exp             = 0;
  player.level           = 1;
  player.expToNext       = expForLevel(1);
  player.weaponIndex     = 0;
  player.unlockedWeapons = new Set([0]);
  player.lastAttackTime  = 0;
  player.areaIndex       = 0;
  player.maxAreaIndex    = 0;
  player.skillLevels     = {};
  player.momentumMult    = 0;
  player.lastSavedAt     = 0;
}

/**
 * Travel to area index i.
 * - Going back (i < areaIndex): always free.
 * - Going forward to maxAreaIndex+1: requires level + gold cost.
 * Returns true on success, false otherwise.
 */
export function travelTo(i) {
  if (i < 0 || i >= AREAS.length) return false;
  if (i === player.areaIndex)     return false;

  if (i <= player.maxAreaIndex) {
    // Already unlocked — free travel
    player.areaIndex = i;
    return true;
  }

  if (i === player.maxAreaIndex + 1) {
    const area = AREAS[i];
    if (player.level < area.minLevel) return false;
    if (player.gold  < area.cost)     return false;
    player.gold        -= area.cost;
    player.areaIndex    = i;
    player.maxAreaIndex = i;
    return true;
  }

  return false; // can't skip ahead
}

export function tryUnlockWeapon(index) {
  const w = WEAPONS[index];
  if (!w)                              return { ok: false, error: 'Unknown weapon' };
  if (player.unlockedWeapons.has(index)) return { ok: false, error: 'Already unlocked' };
  if (player.level < w.level)          return { ok: false, error: `Requires level ${w.level}` };
  if (player.gold  < w.cost)           return { ok: false, error: 'Not enough gold' };
  player.gold -= w.cost;
  player.unlockedWeapons.add(index);
  return { ok: true };
}

export function equipWeapon(index) {
  if (!player.unlockedWeapons.has(index)) return false;
  player.weaponIndex = index;
  return true;
}
