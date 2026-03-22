/**
 * Rotworm Killer 3.0 — Essence Drop Tables
 * Indexed by area tier (0=Rat … 17=Space Crawler). Matches new_essence_drop.txt.
 * dist = [green, blue, yellow, red] cumulative probabilities.
 */
import { BOSS_CORE_DROP_CHANCE, UBER_CORE_DROP_CHANCE } from './config.js';
export const ESSENCE_TIERS = [
  { dropChance: 0.010, green: 0.90, blue: 0.98, yellow: 1.00, red: 1.00 }, // Tier  1 — Rat
  { dropChance: 0.016, green: 0.88, blue: 0.96, yellow: 0.99, red: 1.00 }, // Tier  2 — Troll
  { dropChance: 0.023, green: 0.85, blue: 0.94, yellow: 0.98, red: 1.00 }, // Tier  3 — Rotworm
  { dropChance: 0.029, green: 0.82, blue: 0.92, yellow: 0.97, red: 1.00 }, // Tier  4 — Cyclops
  { dropChance: 0.036, green: 0.78, blue: 0.89, yellow: 0.96, red: 1.00 }, // Tier  5 — Dwarf Guard
  { dropChance: 0.042, green: 0.74, blue: 0.86, yellow: 0.95, red: 1.00 }, // Tier  6 — Demon Skeleton
  { dropChance: 0.049, green: 0.70, blue: 0.83, yellow: 0.94, red: 1.00 }, // Tier  7 — Quara Predator
  { dropChance: 0.055, green: 0.65, blue: 0.80, yellow: 0.93, red: 1.00 }, // Tier  8 — Dragon
  { dropChance: 0.062, green: 0.60, blue: 0.77, yellow: 0.91, red: 1.00 }, // Tier  9 — Giant Spider
  { dropChance: 0.068, green: 0.55, blue: 0.73, yellow: 0.88, red: 1.00 }, // Tier 10 — Hydra
  { dropChance: 0.075, green: 0.50, blue: 0.70, yellow: 0.85, red: 1.00 }, // Tier 11 — Frost Dragon
  { dropChance: 0.081, green: 0.45, blue: 0.67, yellow: 0.83, red: 1.00 }, // Tier 12 — Sea Serpent
  { dropChance: 0.088, green: 0.40, blue: 0.64, yellow: 0.81, red: 1.00 }, // Tier 13 — Warlock
  { dropChance: 0.094, green: 0.35, blue: 0.61, yellow: 0.79, red: 1.00 }, // Tier 14 — Demon
  { dropChance: 0.101, green: 0.30, blue: 0.58, yellow: 0.77, red: 1.00 }, // Tier 15 — Juggernaut
  { dropChance: 0.107, green: 0.25, blue: 0.55, yellow: 0.75, red: 1.00 }, // Tier 16 — Guzzlemaw
  { dropChance: 0.114, green: 0.20, blue: 0.52, yellow: 0.73, red: 1.00 }, // Tier 17 — Void Emissary
  { dropChance: 0.120, green: 0.15, blue: 0.49, yellow: 0.70, red: 1.00 }, // Tier 18 — Space Crawler
];

// ── Chest drop data ───────────────────────────────────────────────────────────
// Per area index 0-17: [baseDropChance, chestType|null]
// Boss monsters get 1.25× multiplier; uber bosses get 2.0×
export const CHEST_DROP_DATA = [
  [0.000,  null           ], // 0  Rookgaard
  [0.005,  'small'        ], // 1  Troll Hills
  [0.010,  'small'        ], // 2  Rotworm Cave
  [0.010,  'small'        ], // 3  Cyclopolis
  [0.010,  'small'        ], // 4  Dwarf Mines
  [0.010,  'treasure'     ], // 5  Hell Gate
  [0.0125, 'treasure'     ], // 6  Calassa
  [0.0125, 'treasure'     ], // 7  Dragon Lair
  [0.0125, 'treasure'     ], // 8  Plains of Havoc
  [0.0125, 'exaltation'   ], // 9  Tiquanda
  [0.015,  'exaltation'   ], // 10 Okolnir
  [0.015,  'exaltation'   ], // 11 Seacrest Grounds
  [0.015,  'exaltation'   ], // 12 Demona
  [0.020,  'magnificent'  ], // 13 Goroma
  [0.020,  'magnificent'  ], // 14 Formogar Mines
  [0.020,  'magnificent'  ], // 15 Roshamuul
  [0.030,  'magnificent'  ], // 16 The Void
  [0.030,  'magnificent'  ], // 17 Other Dimension
];

// ── Chest loot items ──────────────────────────────────────────────────────────
export const CHEST_LOOT_ITEMS = [
  { id: 'exp_gem',    label: 'Experience Gem',            sprite: 'sprites/loot/experience_shard.gif',          desc: 'Instantly grants a chunk of experience (scales with your level).' },
  { id: 'gold_pouch', label: 'Gold Pouch',                sprite: 'sprites/loot/gold_pouch.gif',                desc: 'Instantly grants a pile of gold (scales with your level).' },
  { id: 'lg_exp',     label: 'Large Experience Gem',      sprite: 'sprites/loot/large_experience_shard.gif',    desc: 'Grants a large amount of experience (scales with your level).' },
  { id: 'lg_gold',    label: 'Large Gold Pouch',          sprite: 'sprites/loot/large_gold_pouch.gif',          desc: 'Grants a large pile of gold (scales with your level).' },
  { id: 'ult_exp',    label: 'Ultimate Experience Gem',   sprite: 'sprites/loot/ultimate_experience_shard.gif', desc: 'Grants a massive amount of experience (scales with your level).' },
  { id: 'ult_gold',   label: 'Ultimate Gold Pouch',       sprite: 'sprites/loot/ultimate_gold_pouch.gif',       desc: 'Grants a massive pile of gold (scales with your level).' },
  { id: 'lmm',        label: 'Light Magic Missile Rune',  sprite: 'sprites/loot/lmm_rune.gif',                  desc: 'USE: Instantly kills one random regular monster on the board. Does not affect bosses.' },
  { id: 'hmm1',       label: '1× Heavy Magic Missile',   sprite: 'sprites/loot/hmm_rune.gif',                  desc: 'USE: Fires a Heavy Magic Missile — kills up to 3 random regular monsters. Does not affect bosses.',
    stackAs: 'hmm', stackCount: 1, stackLabel: 'Heavy Magic Missile', stackDesc: 'USE: Fires a Heavy Magic Missile — kills up to 3 random regular monsters. Does not affect bosses.' },
  { id: 'sd1',        label: '1× Sudden Death Rune',      sprite: 'sprites/loot/sd_rune.gif',                   desc: 'USE then click a boss/uber: instantly kills the target. Requires a boss to be alive on screen!',
    stackAs: 'sd',  stackCount: 1, stackLabel: 'Sudden Death Rune',   stackDesc: 'USE then click a boss/uber: instantly kills the target. Requires a boss to be alive on screen!' },
  { id: 'ult_expl',   label: 'Ultimate Explosion Rune',   sprite: 'sprites/loot/ultimate_explosion.gif',        desc: 'USE: Destroys ALL regular monsters on the board in one explosion. Does not affect bosses.' },
  { id: 'hmm3',       label: '3× Heavy Magic Missile',   sprite: 'sprites/loot/hmm_rune.gif',                  desc: 'USE: Fires 3 Heavy Magic Missiles — each kills up to 3 random regular monsters. Does not affect bosses.',
    stackAs: 'hmm', stackCount: 3, stackLabel: 'Heavy Magic Missile', stackDesc: 'USE: Fires a Heavy Magic Missile — kills up to 3 random regular monsters. Does not affect bosses.' },
  { id: 'sd3',        label: '3× Sudden Death Rune',      sprite: 'sprites/loot/sd_rune.gif',                   desc: 'USE then click a boss/uber: gives 3 charges. Each click on a boss consumes 1 charge to instakill.',
    stackAs: 'sd',  stackCount: 3, stackLabel: 'Sudden Death Rune',   stackDesc: 'USE then click a boss/uber: instantly kills the target. Requires a boss to be alive on screen!' },
  { id: 'ess_green5', label: '5× Green Essence',          sprite: null,                                          desc: 'Added directly to your essence inventory.' },
  { id: 'ess_blue5',  label: '5× Blue Essence',           sprite: null,                                          desc: 'Added directly to your essence inventory.' },
  { id: 'ess_red5',   label: '5× Red Essence',            sprite: null,                                          desc: 'Added directly to your essence inventory.' },
  { id: 'ess_yel3',   label: '3× Yellow Essence',         sprite: null,                                          desc: 'Added directly to your essence inventory.' },
  { id: 'hell_token', label: 'Hell Token',                 sprite: null,                                          desc: 'Used in the Hell Forge to buy extra Skill Points and forge the Hell Key.' },
];

// Cumulative roll thresholds (0–100) per chest type, matching CHEST_LOOT_ITEMS order
export const CHEST_ROLL_TABLES = {
  small:       [ 20, 40, 45, 50,  50,  50,  75,  85,  90,  90,  90,  90,  95, 100, 100, 100, 100],
  treasure:    [ 10, 20, 30, 40,  45,  50,  60,  75,  85,  87,  90,  90, 92.5, 97.5, 100, 100, 100],
  exaltation:  [  0,  0,  5, 10,  20,  30,  35,  45,  60, 72.5, 85,  88,  88,  93, 97.5, 100, 100],
  magnificent: [  0,  0, 2.5, 5,  20,  35, 37.5, 45,  50,  60,  70,  80,  80, 82.5, 92.5, 99.95, 100],
};

export const ESSENCE_EMOJI = { green: '💚', blue: '💙', yellow: '💛', red: '❤️' };

// Canonical inventory definitions for stacking runes (not in roll tables)
export const LOOT_CANONICAL = {
  lmm: { id: 'lmm', label: 'Light Magic Missile',   sprite: 'sprites/loot/lmm_rune.gif',     desc: 'USE: Instantly kills one random regular monster on the board. Does not affect bosses.' },
  hmm: { id: 'hmm', label: 'Heavy Magic Missile',   sprite: 'sprites/loot/hmm_rune.gif',     desc: 'USE: Fires a Heavy Magic Missile — kills up to 3 random regular monsters. Does not affect bosses.' },
  sd:  { id: 'sd',  label: 'Sudden Death Rune',     sprite: 'sprites/loot/sd_rune.gif',      desc: 'USE then click a boss/uber: instantly kills the target. Requires a boss to be alive on screen!' },
  pot_wealth_sm:   { id: 'pot_wealth_sm',   label: 'Small Potion of Wealth',    sprite: 'sprites/loot/alchemist_bag.gif', desc: 'USE: Activates Small Potion of Wealth (+25% gold for 5 min).' },
  pot_wisdom_sm:   { id: 'pot_wisdom_sm',   label: 'Small Potion of Wisdom',    sprite: 'sprites/loot/alchemist_bag.gif', desc: 'USE: Activates Small Potion of Wisdom (+25% EXP for 5 min).' },
  pot_swift_sm:    { id: 'pot_swift_sm',    label: 'Small Potion of Swiftness', sprite: 'sprites/loot/alchemist_bag.gif', desc: 'USE: Activates Small Potion of Swiftness (-5% cooldowns for 5 min).' },
  pot_wealth_lg:   { id: 'pot_wealth_lg',   label: 'Large Potion of Wealth',    sprite: 'sprites/loot/alchemist_bag.gif', desc: 'USE: Activates Large Potion of Wealth (+50% gold for 5 min).' },
  pot_wisdom_lg:   { id: 'pot_wisdom_lg',   label: 'Large Potion of Wisdom',    sprite: 'sprites/loot/alchemist_bag.gif', desc: 'USE: Activates Large Potion of Wisdom (+50% EXP for 5 min).' },
  pot_swift_lg:    { id: 'pot_swift_lg',    label: 'Large Potion of Swiftness', sprite: 'sprites/loot/alchemist_bag.gif', desc: 'USE: Activates Large Potion of Swiftness (-10% cooldowns for 5 min).' },
  ultimate_gold_pouch: { id: 'ultimate_gold_pouch', label: 'Ultimate Gold Pouch',  sprite: 'sprites/loot/ultimate_gold_pouch.gif',       desc: 'USE: Collect gold equal to 1000 × your level.' },
  ultimate_exp_gem:    { id: 'ultimate_exp_gem',    label: 'Ultimate Exp Gem',     sprite: 'sprites/loot/ultimate_experience_shard.gif', desc: 'USE: Collect 75% of XP needed for your next level.' },
};

/**
 * Roll for an essence drop from a killed monster.
 * @param {number} areaIndex     0-10
 * @param {string} monsterType   'regular'|'boss'|'uber'
 * @param {number} materialMult  Multiplier from B3 skill (default 1)
 * @returns {string|null}  'green'|'blue'|'yellow'|'red' or null
 */
export function rollEssenceDrop(areaIndex, monsterType = 'regular', materialMult = 1) {
  const tier     = ESSENCE_TIERS[Math.min(areaIndex, ESSENCE_TIERS.length - 1)];
  const typeMult = monsterType === 'uber' ? 6 : monsterType === 'boss' ? 3 : 1;
  if (Math.random() >= tier.dropChance * typeMult * materialMult) return null;
  const r = Math.random();
  if (r < tier.green)  return 'green';
  if (r < tier.blue)   return 'blue';
  if (r < tier.yellow) return 'yellow';
  return 'red';
}

/**
 * Roll for a Boss Core or Uber Core drop.
 * - Boss type:      4% → 'bossCore'
 * - Uber type:      2% → 'uberCore', then 4% → 'bossCore' (both rolls are independent)
 * @param {string} monsterType   'boss'|'uber' (returns null for 'regular')
 * @param {number} materialMult  Multiplier from B3 skill (default 1)
 * @returns {'bossCore'|'uberCore'|null}
 */
export function rollCoreDrop(monsterType, materialMult = 1) {
  if (monsterType === 'uber') {
    if (Math.random() < UBER_CORE_DROP_CHANCE * materialMult) return 'uberCore';
    if (Math.random() < BOSS_CORE_DROP_CHANCE * materialMult) return 'bossCore';
  } else if (monsterType === 'boss') {
    if (Math.random() < BOSS_CORE_DROP_CHANCE * materialMult) return 'bossCore';
  }
  return null;
}
