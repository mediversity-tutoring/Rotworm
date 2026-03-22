// ── Board ──────────────────────────────────────────────────────
export const TILE_SIZE  = 32;
export const BOARD_COLS = 28;
export const BOARD_ROWS = 22;
export const BOARD_W    = TILE_SIZE * BOARD_COLS; // 896
export const BOARD_H    = TILE_SIZE * BOARD_ROWS; // 704

// ── Monster count ────────────────────────────────────────────
// Default 10, +1 per 50 levels, hard cap 20
export function monsterCount(level) {
  return Math.min(20, 10 + Math.floor(level / 50));
}

// ── Combat ────────────────────────────────────────────────────
export const ATTACK_COOLDOWN = 300; // ms between attacks

// ── Monster respawn ───────────────────────────────────────────
export const RESPAWN_DELAY = 1600; // ms

// ── Areas & monsters ─────────────────────────────────────────
// Sprite filenames use exact on-disk casing (Linux is case-sensitive on Railway).
export const AREAS = [
  // ── 0 · Rookgaard (lv 1) ─────────────────────────────────────────────────────────
  { name: 'Rookgaard',        minLevel: 1,   cost: 0,           floor: 'sprites/floors/grass.gif',           monster: { name: 'Rat',            sprite: 'sprites/monsters/rat.gif',            maxHp: 15,     exp: 10,    goldMin: 3,    goldMax: 7,    size: 96 }, boss: { name: 'Cave Rat',            sprite: 'sprites/bosses/Cave_Rat.gif'            } },
  // ── 1 · Troll Hills (lv 8) ───────────────────────────────────────────────────────
  { name: 'Troll Hills',      minLevel: 8,   cost: 100,         floor: 'sprites/floors/troll_hills.gif',     monster: { name: 'Troll',          sprite: 'sprites/monsters/troll.gif',          maxHp: 45,     exp: 30,    goldMin: 8,    goldMax: 18,   size: 64 }, boss: { name: 'Trolliver',           sprite: 'sprites/bosses/trollivier.gif'          } },
  // ── 2 · Rotworm Cave (lv 20) ─────────────────────────────────────────────────────
  { name: 'Rotworm Cave',     minLevel: 20,  cost: 2500,        floor: 'sprites/floors/rotworm_cave.gif',    monster: { name: 'Rotworm',        sprite: 'sprites/monsters/rotworm.gif',        maxHp: 60,     exp: 40,    goldMin: 13,   goldMax: 29,   size: 48 }, boss: { name: 'Versperoth',          sprite: 'sprites/bosses/Versperoth.gif'          } },
  // ── 3 · Cyclopolis (lv 30) ───────────────────────────────────────────────────────
  { name: 'Cyclopolis',       minLevel: 30,  cost: 5000,        floor: 'sprites/floors/cyclopolis.gif',      monster: { name: 'Cyclops',        sprite: 'sprites/monsters/cyclops.gif',        maxHp: 260,    exp: 180,   goldMin: 47,   goldMax: 109,  size: 96 }, boss: { name: 'Behemoth',            sprite: 'sprites/bosses/Behemoth.gif'            } },
  // ── 4 · Dwarf Mines (lv 40) ──────────────────────────────────────────────────────
  { name: 'Dwarf Mines',      minLevel: 40,  cost: 20000,       floor: 'sprites/floors/dwarf_mines.gif',     monster: { name: 'Dwarf Guard',    sprite: 'sprites/monsters/dwarf_guard.gif',    maxHp: 350,    exp: 240,   goldMin: 60,   goldMax: 140,  size: 64 }, boss: { name: 'Geomancer',           sprite: 'sprites/bosses/geomancer.gif'           } },
  // ── 5 · Hell Gate (lv 50) ────────────────────────────────────────────────────────
  { name: 'Hell Gate',        minLevel: 50,  cost: 50000,       floor: 'sprites/floors/hell_gate.gif',       monster: { name: 'Demon Skeleton', sprite: 'sprites/monsters/demon_skeleton.gif', maxHp: 400,    exp: 260,   goldMin: 72,   goldMax: 168,  size: 96 }, boss: { name: 'Bonebeast',           sprite: 'sprites/bosses/Bonebeast.gif'           } },
  // ── 6 · Calassa (lv 60) ──────────────────────────────────────────────────────────
  { name: 'Calassa',          minLevel: 60,  cost: 75000,       floor: 'sprites/floors/water.gif',           monster: { name: 'Quara Predator', sprite: 'sprites/monsters/quara_predator.gif', maxHp: 750,    exp: 495,   goldMin: 108,  goldMax: 252,  size: 96 }, boss: { name: 'Splasher',            sprite: 'sprites/bosses/Splasher.gif'            } },
  // ── 7 · Dragon Lair (lv 70) ──────────────────────────────────────────────────────
  { name: 'Dragon Lair',      minLevel: 70,  cost: 100000,      floor: 'sprites/floors/dragon_lair.gif',     monster: { name: 'Dragon',         sprite: 'sprites/monsters/dragon.gif',         maxHp: 1000,   exp: 660,   goldMin: 144,  goldMax: 336,  size: 96 }, boss: { name: 'Dragon Lord',         sprite: 'sprites/bosses/Dragon_Lord.gif'         } },
  // ── 8 · Plains of Havoc (lv 90) ──────────────────────────────────────────────────
  { name: 'Plains of Havoc',  minLevel: 90,  cost: 200000,      floor: 'sprites/floors/plains_of_havoc.gif', monster: { name: 'Giant Spider',   sprite: 'sprites/monsters/giant_spider.gif',   maxHp: 1300,   exp: 860,   goldMin: 180,  goldMax: 420,  size: 96 }, boss: { name: 'Mamma Long Legs',     sprite: 'sprites/bosses/Unwanted.gif'            } },
  // ── 9 · Tiquanda (lv 110) ────────────────────────────────────────────────────────
  { name: 'Tiquanda',         minLevel: 110, cost: 300000,      floor: 'sprites/floors/jungle_grass.gif',    monster: { name: 'Hydra',          sprite: 'sprites/monsters/hydra.gif',          maxHp: 1600,   exp: 1050,  goldMin: 225,  goldMax: 525,  size: 96 }, boss: { name: 'The Many Heads',      sprite: 'sprites/bosses/many_heads.gif'          } },
  // ── 10 · Okolnir (lv 135) ────────────────────────────────────────────────────────
  { name: 'Okolnir',          minLevel: 135, cost: 400000,      floor: 'sprites/floors/ice.gif',             monster: { name: 'Frost Dragon',   sprite: 'sprites/monsters/frost_dragon.gif',   maxHp: 2500,   exp: 1650,  goldMin: 315,  goldMax: 735,  size: 96 }, boss: { name: 'Frozen Monstrosity',  sprite: 'sprites/bosses/frozen_monster.gif'      } },
  // ── 11 · Seacrest Grounds (lv 160) ───────────────────────────────────────────────
  { name: 'Seacrest Grounds', minLevel: 160, cost: 500000,      floor: 'sprites/floors/water.gif',           monster: { name: 'Sea Serpent',    sprite: 'sprites/monsters/sea_serpent.gif',    maxHp: 3000,   exp: 1980,  goldMin: 405,  goldMax: 945,  size: 96 }, boss: { name: 'Deep Terror',         sprite: 'sprites/bosses/Deep_Terror.gif'         } },
  // ── 12 · Demona (lv 195) ─────────────────────────────────────────────────────────
  { name: 'Demona',           minLevel: 195, cost: 750000,      floor: 'sprites/floors/demona.gif',          monster: { name: 'Warlock',        sprite: 'sprites/monsters/warlock.gif',        maxHp: 4000,   exp: 2640,  goldMin: 540,  goldMax: 1260, size: 96 }, boss: { name: 'Infernalist',         sprite: 'sprites/bosses/Infernalist.gif'         } },
  // ── 13 · Goroma (lv 230) ─────────────────────────────────────────────────────────
  { name: 'Goroma',           minLevel: 230, cost: 1000000,     floor: 'sprites/floors/goroma.gif',          monster: { name: 'Demon',          sprite: 'sprites/monsters/demon.gif',          maxHp: 8000,   exp: 5280,  goldMin: 900,  goldMax: 2100, size: 96 }, boss: { name: 'Morgaroth',           sprite: 'sprites/bosses/Morgaroth.gif'           } },
  // ── 14 · Formogar Mines (lv 270) ─────────────────────────────────────────────────
  { name: 'Formogar Mines',   minLevel: 270, cost: 10000000,    floor: 'sprites/floors/formogar_mines.gif',  monster: { name: 'Juggernaut',     sprite: 'sprites/monsters/juggernaut.gif',     maxHp: 12000,  exp: 7920,  goldMin: 1440, goldMax: 3360, size: 96 }, boss: { name: 'Ghazbaran',           sprite: 'sprites/bosses/Ghazbaran.gif'           } },
  // ── 15 · Roshamuul (lv 310) ──────────────────────────────────────────────────────
  { name: 'Roshamuul',        minLevel: 310, cost: 50000000,    floor: 'sprites/floors/roshamuul.gif',       monster: { name: 'Guzzlemaw',      sprite: 'sprites/monsters/guzzlemaw.gif',      maxHp: 18000,  exp: 11880, goldMin: 2160, goldMax: 5040, size: 96 }, boss: { name: 'Sight of Surrender',  sprite: 'sprites/bosses/Sight_of_Surrender.gif'  } },
  // ── 16 · The Void (lv 350) ───────────────────────────────────────────────────────
  { name: 'The Void',         minLevel: 350, cost: 100000000,   floor: 'sprites/floors/void.gif',            monster: { name: 'Void Emissary',  sprite: 'sprites/monsters/voidling.gif',       maxHp: 30000,  exp: 19800, goldMin: 3600, goldMax: 8400, size: 96 }, boss: { name: 'Devovorga',           sprite: 'sprites/bosses/Devovorga.gif'           } },
  // ── 17 · Other Dimension (lv 400) — Hell Key craft gate is a planned future feature
  { name: 'Other Dimension',  minLevel: 400, cost: 1000000000,  floor: 'sprites/floors/black.gif',           monster: { name: 'Space Crawler',  sprite: 'sprites/monsters/branchy_crawler.gif', maxHp: 100000, exp: 66000, goldMin: 9000, goldMax: 21000,size: 96 }, boss: { name: 'Cosmic Horror',       sprite: 'sprites/bosses/courage_leech.gif'       } },
];

// ── EXP formula ───────────────────────────────────────────────
// Tibia-exact cubic: totalAt(x) = floor(50*(x³−6x²+17x−12)/3)
// totalExpAt(lvl)   = cumulative XP needed to reach that level
// expForLevel(lvl)  = XP needed to go from lvl → lvl+1
export function totalExpAt(lvl) {
  return Math.floor(50 * (lvl*lvl*lvl - 6*lvl*lvl + 17*lvl - 12) / 3);
}
export function expForLevel(lvl) {
  return totalExpAt(lvl + 1) - totalExpAt(lvl);
}

// ── Weapons ───────────────────────────────────────────────────
// Sprite filenames use the exact on-disk casing (Linux is case-sensitive on Railway).
export const WEAPONS = [
  { name: 'Club',             minDmg: 3,   maxDmg: 7,    cost: 0,            level: 1,   sprite: 'sprites/weapons/club.gif'             },
  { name: 'Rapier',           minDmg: 6,   maxDmg: 10,   cost: 50,           level: 2,   sprite: 'sprites/weapons/rapier.gif'           },
  { name: 'Mace',             minDmg: 7,   maxDmg: 16,   cost: 100,          level: 4,   sprite: 'sprites/weapons/Mace.gif'             },
  { name: 'Longsword',        minDmg: 12,  maxDmg: 17,   cost: 200,          level: 5,   sprite: 'sprites/weapons/Longsword.gif'        },
  { name: 'Clerical Mace',    minDmg: 11,  maxDmg: 25,   cost: 300,          level: 7,   sprite: 'sprites/weapons/clerical_mace.gif'    },
  { name: 'Orcish Axe',       minDmg: 14,  maxDmg: 28,   cost: 500,          level: 10,  sprite: 'sprites/weapons/orcish_axe.gif'       },
  { name: 'Dragon Hammer',    minDmg: 15,  maxDmg: 34,   cost: 1000,         level: 12,  sprite: 'sprites/weapons/dragon_hammer.gif'    },
  { name: 'Dwarven Axe',      minDmg: 18,  maxDmg: 37,   cost: 2500,         level: 14,  sprite: 'sprites/weapons/dwarven_axe.gif'      },
  { name: 'Fire Sword',       minDmg: 25,  maxDmg: 37,   cost: 5000,         level: 17,  sprite: 'sprites/weapons/Fire_Sword.gif'       },
  { name: 'Skull Staff',      minDmg: 28,  maxDmg: 40,   cost: 10000,        level: 20,  sprite: 'sprites/weapons/skull_staff.gif'      },
  { name: 'Fire Axe',         minDmg: 36,  maxDmg: 75,   cost: 17500,        level: 25,  sprite: 'sprites/weapons/fire_axe.gif'         },
  { name: 'Bright Sword',     minDmg: 62,  maxDmg: 92,   cost: 30000,        level: 30,  sprite: 'sprites/weapons/bright_sword.gif'     },
  { name: 'Guardian Halberd', minDmg: 60,  maxDmg: 137,  cost: 50000,        level: 35,  sprite: 'sprites/weapons/guardian_halberd.gif' },
  { name: 'War Axe',          minDmg: 78,  maxDmg: 162,  cost: 100000,       level: 40,  sprite: 'sprites/weapons/war_axe.gif'          },
  { name: 'War Hammer',       minDmg: 85,  maxDmg: 198,  cost: 250000,       level: 50,  sprite: 'sprites/weapons/War_Hammer.gif'       },
  { name: 'Giant Sword',      minDmg: 125, maxDmg: 200,  cost: 750000,       level: 60,  sprite: 'sprites/weapons/giant_sword.gif'      },
  { name: 'Twin Axe',         minDmg: 120, maxDmg: 248,  cost: 1500000,      level: 70,  sprite: 'sprites/weapons/twin_axe.gif'         },
  { name: 'Silver Mace',      minDmg: 120, maxDmg: 290,  cost: 2500000,      level: 80,  sprite: 'sprites/weapons/silver_mace.gif'      },
  { name: 'Enchanted Staff',  minDmg: 135, maxDmg: 317,  cost: 5000000,      level: 90,  sprite: 'sprites/weapons/enchanted_staff.gif'  },
  { name: 'Pharaoh Sword',    minDmg: 200, maxDmg: 294,  cost: 10000000,     level: 100, sprite: 'sprites/weapons/pharaoh_sword.gif'    },
  { name: 'Hammer of Wrath',  minDmg: 160, maxDmg: 376,  cost: 20000000,     level: 120, sprite: 'sprites/weapons/hammer_of_wrath.gif'  },
  { name: 'Magic Sword',      minDmg: 230, maxDmg: 348,  cost: 35000000,     level: 130, sprite: 'sprites/weapons/magic_sword.gif'      },
  { name: 'Ice Rapier',       minDmg: 260, maxDmg: 360,  cost: 60000000,     level: 150, sprite: 'sprites/weapons/ice_rapier.gif'       },
  { name: "Queen's Sceptre",  minDmg: 300, maxDmg: 546,  cost: 100000000,    level: 175, sprite: "sprites/weapons/Queen's_Sceptre.gif"  },
  { name: 'Warlord Sword',    minDmg: 430, maxDmg: 642,  cost: 150000000,    level: 200, sprite: 'sprites/weapons/warlord_sword.gif'    },
  { name: 'Great Axe',        minDmg: 420, maxDmg: 878,  cost: 250000000,    level: 220, sprite: 'sprites/weapons/great_axe.gif'        },
  { name: 'Arcane Staff',     minDmg: 380, maxDmg: 1142, cost: 400000000,    level: 240, sprite: 'sprites/weapons/arcane_staff.gif'     },
  { name: 'Stonecutter Axe',  minDmg: 380, maxDmg: 1368, cost: 600000000,    level: 250, sprite: 'sprites/weapons/stonecutter_axe.gif'  },
  { name: 'Thunder Hammer',   minDmg: 350, maxDmg: 1624, cost: 1000000000,   level: 275, sprite: 'sprites/weapons/thunder_hammer.gif'   },
  { name: 'Magic Longsword',  minDmg: 900, maxDmg: 1300, cost: 2500000000,   level: 300, sprite: 'sprites/weapons/Magic_Longsword.gif'  },
];

// ── Gameplay tuning constants ─────────────────────────────────────────────────
// All key numeric balancing values in one place.
// Change these to adjust the game without touching game logic code.

// Boss & Uber spawn base chances per monster respawn (before skill bonuses)
export const BOSS_SPAWN_CHANCE = 0.02;  // 2% base chance
export const UBER_SPAWN_CHANCE = 0.01;  // 1% base chance (checked first)

// Forge material drop (Iron Ore / Soul Orb / Magic Sulphur) on boss kill
export const FORGE_MAT_BOSS_CHANCE = 0.30;  // 30% per boss kill  (10× testing rate)
export const FORGE_MAT_UBER_CHANCE = 0.50;  // 50% per uber boss kill  (10× testing rate)

// Boss Core / Uber Core drop chances
export const BOSS_CORE_DROP_CHANCE = 0.40;  // 40% per boss or uber kill  (10× testing rate)
export const UBER_CORE_DROP_CHANCE = 0.20;  // 20% per uber kill (on top of boss core roll)  (10× testing rate)

// Sudden Death passive skill (Skill 12) formula: min(SD_MAX, SD_BASE + SD_PER_LV × skill_level)
export const SD_BASE_CHANCE   = 0.005;  // 0.5% base before level scaling
export const SD_CHANCE_PER_LV = 0.005;  // +0.5% per skill level
export const SD_MAX_CHANCE    = 0.06;   // hard cap at 6%

// Experience Gem rewards — fraction of the XP needed to gain ONE level from current level
export const EXP_GEM_FRACTION     = 0.15;  // Small exp gem  → 15% of current level's XP
export const LG_EXP_GEM_FRACTION  = 0.30;  // Large exp gem  → 30%
export const ULT_EXP_GEM_FRACTION = 0.75;  // Ultimate exp gem → 75%

// ── Potions ───────────────────────────────────────────────────────────────────
// Duration (ms). Potion Mastery (skill 16) and Economy Forge boosts extend this.
export const POTION_DURATION_MS = 5 * 60 * 1000; // 5 minutes

// Bonus values per type — fractions added to the base multiplier
export const POTION_WEALTH_BONUS   = { small: 0.25, medium: 0.35, large: 0.50 }; // +% gold
export const POTION_WISDOM_BONUS   = { small: 0.25, medium: 0.35, large: 0.50 }; // +% exp
export const POTION_SWIFTNESS_CDR  = { small: 0.05, medium: 0.07, large: 0.10 }; // -% attack cooldown

// Crafting tier unlock levels
export const POTION_TIER_LEVELS = { t1: 8, t2: 20, t3: 50, t4: 100 };
// Gold cost per potion craft
export const POTION_CRAFT_COST  = { t1: 500, t2: 5_000, t3: 50_000, t4small: 500_000, t4large: 1_000_000 };

// ── Achievements ──────────────────────────────────────────────────────────────
// Thresholds and bonuses. Full definitions live in client/data/achievements.js.
// Listed here for quick reference and server-side mirroring.
export const ACH_THRESHOLDS = {
  potionsCrafted: [100, 500, 1_000, 10_000],          // Alchemy: +1%/+2%/+3.5%/+5% potion duration
  totalKills:     [1_000, 10_000, 100_000],            // Kills:   +1%/+3%/+5% all damage
  goldHeld:       [1_000_000, 100_000_000, 1_000_000_000], // Gold:    +1%/+3%/+5% gold income
};
export const ACH_BENEFITS = {
  potionsDuration: [0.01, 0.02, 0.035, 0.05],
  allDamage:       [0.01, 0.03, 0.05],
  goldIncome:      [0.01, 0.03, 0.05],
  weaponsAllDmg:   0.10,    // owning all weapons
  magicUnlock:     { fbCdMs: -1000, fbDmg: 0.05 },
  magicMax:        { hcChance: 0.05, hcHpPct: 0.05, hcWepMult: 0.50 },
  meleeUnlock:     { dpDurationMs: 2000, dpChance: 0.05 },
  meleeMax:        { gsChance: 0.01, gsHpPct: 0.01 },
  econUnlock:      { matDropMult: 0.05 },
  econMax:         { bossSpawnBonus: 0.015 },
};

// ── Skill SP economy ──────────────────────────────────────────────────────────
// Gold cost of the Nth SP point: round(500 × 1.045^N)  (N = total SP already spent)
export const SP_GOLD_BASE      = 500;
export const SP_GOLD_GROWTH    = 1.045;
// SP earned from leveling: +1 per level up to 100, then +0.5 per level 101-200,
// then +0.25 per level 201-300 — maximum 175 SP at level 300.
export const SP_PER_LV_1_100   = 1;
export const SP_PER_LV_101_200 = 0.5;
export const SP_PER_LV_201_300 = 0.25;
export const SP_MAX            = 175;
// SP unallocate fee: gold = level × multiplier (tiered by level range)
export const SP_RESPEC_FEE = [ [30, 20], [80, 25], [150, 50], [250, 75], [Infinity, 100] ];

// ── Forge ─────────────────────────────────────────────────────────────────────
// Full data (all 10 levels, costs, bonuses) lives in client/data/forge.js.
// Boss / Uber Core drops (used to unlock forge levels) are listed under drop chances above.
// Material costs per slot level are stored in FORGE_FLAT_DATA[i].cost etc. in forge.js.
// Level costs (Boss Cores + Uber Cores + Gold) are in FORGE_LEVEL_COSTS in forge.js.

// ── Crafting materials ────────────────────────────────────────────────────────
// Full recipes (ingredients, quantities, tier requirements) are in client/data/crafting.js.
// Materials are only dropped from boss / uber kills (see FORGE_MAT_*_CHANCE above).
// Three material types: Iron Ore (⛏️), Soul Orb (🫧), Magic Sulphur (⚗️).
// Iron Ore  → used for Flat Damage forge slot
// Soul Orb  → used for Max % Damage forge slot
// Magic Sulphur → used for Economy forge slot
