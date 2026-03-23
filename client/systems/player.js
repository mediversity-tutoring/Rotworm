import { WEAPONS, AREAS, expForLevel, totalExpAt } from '../data/config.js';

// ── Pending action queue (cleared after each successful save) ──────────
let _pendingActions  = [];
let _lootGoldGained  = 0;  // gold earned from loot items since last save
let _lootExpGained   = 0;  // exp earned from loot items since last save

/** Queue a purchase/upgrade action to be sent on the next save. */
export function queueAction(action) {
  _pendingActions.push(action);
}

/** Called by save.js after a successful server save to clear the queue. */
export function clearSaveState() {
  _pendingActions = [];
  _lootGoldGained = 0;
  _lootExpGained  = 0;
}

/** Track gold/exp gained from loot-item usage (for anti-cheat ceiling). */
export function addLootGoldReport(n) { _lootGoldGained += n; }
export function addLootExpReport(n)  { _lootExpGained  += n; }

export const settings = {
  showDmg:   true,
  showGold:  true,
  showExp:   true,
  showLoot:  true,
  numFmt:    'abbr',  // 'abbr' | 'comma' | 'euro'
};

export function fmt(n) {
  n = Math.round(n);
  if (settings.numFmt === 'euro')  return n.toLocaleString('de-DE');
  if (settings.numFmt === 'comma') return n.toLocaleString('en-US');
  // abbr default
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (n >= 1_000)         return (n / 1_000).toFixed(1).replace(/\.0$/, '')       + 'K';
  return String(n);
}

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
  skillLevels:     {},   // { '1': 3, '9': 2, ... }
  momentumMult:    0,    // K12 legacy: accumulated permanent damage multiplier
  essences:        { green: 0, blue: 0, yellow: 0, red: 0 },
  bossCores:       0,
  uberCores:       0,
  totalKills:      0,
  totalBossKills:  0,
  totalUberKills:  0,
  totalGold:       0,
  totalClicks:     0,
  // Hell Forge fields (v2)
  hellTokens:           0,
  hellKeys:             0,   // crafted Hell Keys (counts, not boolean)
  hellForgeSp:          0,
  respecSp:             0,
  deadlyPrecisionUntil: 0,  // legacy slot, now repurposed for Blood Rage
  bloodRageUntil:       0,
  lootInventory:        [],  // [{ id, label, sprite, count, desc }]
  achievements:         new Set(),  // Set of unlocked achievement IDs
  potionsCrafted:       0,   // lifetime potion craft count (for alchemy achievements)
  ladder:               1,   // 1 = ladder, 0 = non-ladder (set at account creation)
  // Forge system (v3)
  forgeFlatLevel:       0,
  forgePctLevel:        0,
  forgeEconLevel:       0,
  ironOre:              0,
  soulOrb:              0,
  magicSulphur:         0,
};

export function getWeapon() {
  return WEAPONS[player.weaponIndex];
}

let _onExpGained  = null;
let _onKill       = null;
let _onGoldGained = null;
let _onClick      = null;
let _onBossKill   = null;
let _onUberKill   = null;

export function setExpGainedCallback(fn)  { _onExpGained  = fn; }
export function setKillCallback(fn)       { _onKill       = fn; }
export function setGoldGainedCallback(fn) { _onGoldGained = fn; }
export function setClickCallback(fn)      { _onClick      = fn; }
export function setBossKillCallback(fn)   { _onBossKill   = fn; }
export function setUberKillCallback(fn)   { _onUberKill   = fn; }

export function recordKill() {
  player.totalKills = (player.totalKills ?? 0) + 1;
  if (_onKill) _onKill();
}

export function gainBossKill() {
  player.totalBossKills = (player.totalBossKills ?? 0) + 1;
  if (_onBossKill) _onBossKill();
}

export function gainUberKill() {
  player.totalUberKills = (player.totalUberKills ?? 0) + 1;
  gainBossKill();  // uber also counts as a boss kill
  if (_onUberKill) _onUberKill();
}

export function recordClick() {
  player.totalClicks = (player.totalClicks ?? 0) + 1;
  if (_onClick) _onClick();
}

export function gainExp(amount) {
  if (_onExpGained) _onExpGained(amount);
  player.exp += amount;
  while (player.exp >= player.expToNext) {
    player.exp      -= player.expToNext;
    player.level    += 1;
    player.expToNext = expForLevel(player.level);
  }
}

export function gainGold(amount) {
  player.gold      += amount;
  player.totalGold += amount;
  if (_onGoldGained) _onGoldGained(amount);
}

export function gainEssence(type) {
  if (type && player.essences[type] !== undefined) player.essences[type] += 1;
}

export function gainCore(type) {
  if (type === 'bossCore')  player.bossCores = (player.bossCores ?? 0) + 1;
  else if (type === 'uberCore') player.uberCores = (player.uberCores ?? 0) + 1;
}

export function gainHellToken() {
  player.hellTokens = (player.hellTokens ?? 0) + 1;
}

/** Add a loot item to the player's loot inventory (stacks by id). */
export function gainLootItem(item) {
  const MAX_STACK = {
    gold_pouch: 5,
    exp_gem: 5,
    lg_gold: 5,
    lg_exp: 5,
    ult_gold: 5,
    ult_exp: 5,
    lmm: 5,
    hmm: 15,
    sd: 15,
    ult_expl: 5,
  };

  const canonId    = item.stackAs    ?? item.id;
  const canonCount = item.stackCount ?? 1;
  const existing = player.lootInventory.find(e => e.id === canonId);
  const limit = MAX_STACK[canonId];

  if (existing) {
    if (limit) {
      existing.count = Math.min(limit, existing.count + canonCount);
    } else {
      existing.count += canonCount;
    }
    return;
  }

  if (limit && canonCount > limit) {
    // Cap initial stack at limit
    player.lootInventory.push({
      id:     canonId,
      label:  item.stackLabel ?? item.label,
      sprite: item.sprite     ?? null,
      desc:   item.stackDesc  ?? item.desc ?? null,
      count:  limit,
    });
    return;
  }

  player.lootInventory.push({
    id:     canonId,
    label:  item.stackLabel ?? item.label,
    sprite: item.sprite     ?? null,
    desc:   item.stackDesc  ?? item.desc ?? null,
    count:  canonCount,
  });
}

/** Remove one of a loot item from inventory. Returns false if not found. */
export function consumeLootItem(id) {
  const idx = player.lootInventory.findIndex(e => e.id === id);
  if (idx < 0) return false;
  player.lootInventory[idx].count--;
  if (player.lootInventory[idx].count <= 0) player.lootInventory.splice(idx, 1);
  return true;
}

export function loadState(state) {
  player.level           = state.level;
  player.exp             = state.exp;
  player.gold            = state.gold;
  player.weaponIndex     = state.weaponIndex;
  player.unlockedWeapons = new Set(state.unlockedWeapons);
  player.expToNext       = expForLevel(player.level);
  // Offline gains may push exp past the level threshold — normalize
  while (player.exp >= player.expToNext) {
    player.exp      -= player.expToNext;
    player.level    += 1;
    player.expToNext = expForLevel(player.level);
  }
  player.areaIndex       = state.areaIndex    ?? 0;
  player.maxAreaIndex    = state.maxAreaIndex ?? 0;
  player.skillLevels     = state.skillLevels  ?? {};
  player.momentumMult    = 0;  // legacy; not used in v2
  if (state.settings)  Object.assign(settings, state.settings);
  if (state.essences)  Object.assign(player.essences, state.essences);
  player.bossCores     = state.bossCores ?? 0;
  player.uberCores     = state.uberCores ?? 0;
  player.totalKills      = state.totalKills      ?? 0;
  player.totalBossKills  = state.totalBossKills  ?? 0;
  player.totalUberKills  = state.totalUberKills  ?? 0;
  player.totalGold       = state.totalGold       ?? 0;
  player.totalClicks     = state.totalClicks     ?? 0;
  player.hellTokens           = state.hellTokens          ?? 0;
  player.hellKeys             = state.hellKeys             ?? (state.hellKeyUnlocked ? 1 : 0);  // backward compat
  player.hellForgeSp          = state.hellForgeSp         ?? 0;
  player.respecSp             = state.respecSp            ?? 0;
  player.deadlyPrecisionUntil = 0;
  player.bloodRageUntil       = 0;
  player.lootInventory = Array.isArray(state.lootInventory) ? state.lootInventory : [];
  player.achievements  = new Set(Array.isArray(state.achievements) ? state.achievements : []);
  player.potionsCrafted = state.potionsCrafted ?? 0;
  player.ladder        = state.ladder ?? 1;
  // Forge system (v3)
  player.forgeFlatLevel  = state.forgeFlatLevel  ?? 0;
  player.forgePctLevel   = state.forgePctLevel   ?? 0;
  player.forgeEconLevel  = state.forgeEconLevel  ?? 0;
  player.ironOre         = state.ironOre         ?? 0;
  player.soulOrb         = state.soulOrb         ?? 0;
  player.magicSulphur    = state.magicSulphur    ?? 0;
  player.hourlyClaimedAt = state.hourlyClaimedAt ?? 0;
  player.dailyClaimedAt  = state.dailyClaimedAt  ?? 0;
}

export function getSerializable() {
  return {
    totalClicks:  player.totalClicks ?? 0,  // server computes delta from prev DB value
    weaponIndex:  player.weaponIndex,       // which weapon is currently equipped
    areaIndex:    player.areaIndex,         // which area the player is in
    actions:      [..._pendingActions],     // purchases/upgrades since last save
    settings:     { ...settings },
    essences:     { ...player.essences },
    bossCores:    player.bossCores ?? 0,
    uberCores:    player.uberCores ?? 0,
    // Client-reported state for server-side validation.
    // Server accepts these if within GAIN_TOLERANCE of its computed estimate,
    // ensuring that unmodelled skills (K9/K11/K3 AoE/double-damage etc.) don't
    // cause legitimate gains to be rolled back on page reload.
    gold:         player.gold,
    level:        player.level,
    exp:          player.exp,
    expTotal:     totalExpAt(player.level) + player.exp,
    hellTokens:      player.hellTokens      ?? 0,
    hellKeys:        player.hellKeys        ?? 0,
    hellForgeSp:      player.hellForgeSp      ?? 0,
    totalBossKills:   player.totalBossKills   ?? 0,
    totalUberKills:   player.totalUberKills   ?? 0,
    lootInventory:    player.lootInventory    ?? [],
    achievements:     [...(player.achievements ?? [])],
    potionsCrafted:   player.potionsCrafted   ?? 0,
    lootGoldGained:   _lootGoldGained,
    lootExpGained:    _lootExpGained,
    // Forge system (v3)
    forgeFlatLevel:   player.forgeFlatLevel   ?? 0,
    forgePctLevel:    player.forgePctLevel    ?? 0,
    forgeEconLevel:   player.forgeEconLevel   ?? 0,
    ironOre:          player.ironOre          ?? 0,
    soulOrb:          player.soulOrb          ?? 0,
    magicSulphur:     player.magicSulphur     ?? 0,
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
  player.essences        = { green: 0, blue: 0, yellow: 0, red: 0 };
  player.bossCores       = 0;
  player.uberCores       = 0;
  player.totalKills      = 0;
  player.totalGold       = 0;
  player.totalClicks     = 0;
  player.lootInventory   = [];
  _pendingActions        = [];
  player.achievements    = new Set();
  player.potionsCrafted  = 0;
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
    if (area.requiresHellKey && (player.hellKeys || 0) <= 0) return false;
    if (player.gold  < area.cost)     return false;
    // Optimistic update — server will validate and authorise on next save
    player.gold        -= area.cost;
    player.areaIndex    = i;
    player.maxAreaIndex = i;
    queueAction({ type: 'buyArea', index: i });
    return true;
  }

  return false; // can't skip ahead
}

export function tryUnlockWeapon(index) {
  const w = WEAPONS[index];
  if (!w)                                return { ok: false, error: 'Unknown weapon' };
  if (player.unlockedWeapons.has(index)) return { ok: false, error: 'Already unlocked' };
  if (player.level < w.level)            return { ok: false, error: `Requires level ${w.level}` };
  if (player.gold  < w.cost)             return { ok: false, error: 'Not enough gold' };
  // Optimistic update — server will validate and authorise on next save
  player.gold -= w.cost;
  player.unlockedWeapons.add(index);
  queueAction({ type: 'buyWeapon', index });
  return { ok: true };
}

export function equipWeapon(index) {
  if (!player.unlockedWeapons.has(index)) return false;
  player.weaponIndex = index;
  return true;
}
