/**
 * Rotworm Killer 3.0 — Skill Tree Definitions v3
 * Three linear chains — 18 skills across 3 categories.
 * Node 0 = Entry Point (always accessible, never purchasable).
 *
 * Chains:
 *   Summoning  (1→2→3→4→5→6)  — buff the Minotaur Archer
 *   Spells     (7→8→9→10→11→12) — offensive AoE/instakill spells
 *   Economy    (13→14→15→16→17→18) — gold, exp, materials, potions
 *
 * SP formula (levels 1-300 only):
 *   Levels   1–100 : 1 SP per level         (total 100)
 *   Levels 101–200 : 1 SP per 2 levels      (total  50)
 *   Levels 201–300 : 1 SP per 4 levels      (total  25)
 *   Max earned from levels: 175. Up to 5 bonus SP purchasable via Hell Forge.
 */

// ── Directed graph ───────────────────────────────────────────────────
export const SKILL_GRAPH = {
  0:  [1, 7, 13],
  1:  [2],   2:  [3],   3:  [4],   4:  [5],   5:  [6],
  7:  [8],   8:  [9],   9:  [10],  10: [11],  11: [12],
  13: [14],  14: [15],  15: [16],  16: [17],  17: [18],
};

export const REVERSE_GRAPH = {
  1:[0],  2:[1],  3:[2],  4:[3],  5:[4],  6:[5],
  7:[0],  8:[7],  9:[8],  10:[9], 11:[10], 12:[11],
  13:[0], 14:[13],15:[14],16:[15],17:[16], 18:[17],
};

export const SKILLS = {
  // ── SUMMONING (1–6) — Minotaur Archer buffs ───────────────────────
  '1':  { id: '1',  category: 'Summoning', name: 'Sharpshooter',
    desc: 'Decreases Minotaur Archer attack cooldown by 0.1s per level. (1.2s → 0.2s at level 10)',
    detail: 'The archer is always active. This skill makes it shoot faster — each level buys 0.1s of speed.',
    maxPoints: 10, minLevel: 1 },
  '2':  { id: '2',  category: 'Summoning', name: 'Power Bolt',
    desc: 'Increases Minotaur Archer damage by 10% per level. (+100% at level 10)',
    detail: 'Level 1: +10%. Level 5: +50%. Level 10: 200% weapon damage per shot. Also unlocks the upgraded Hunter sprite.',
    maxPoints: 10, minLevel: 5 },
  '3':  { id: '3',  category: 'Summoning', name: 'Deadly Precision',
    desc: 'Minotaur Archer gains 5% crit chance and +20% crit damage per level. (50% crit, +200% dmg at max)',
    detail: 'At max: every 2nd shot is a crit dealing 3× normal damage. Crit is rolled separately for each additional target.',
    maxPoints: 10, minLevel: 10 },
  '4':  { id: '4',  category: 'Summoning', name: 'Dual Crossbow',
    desc: 'Archer gets 10% chance to hit an additional target per level. (100% at max — always hits 2)',
    detail: 'At max, every shot automatically hits two monsters. Combined with Triple Bolt at max: always hits 3.',
    maxPoints: 10, minLevel: 15 },
  '5':  { id: '5',  category: 'Summoning', name: 'Rain of Bolts',
    desc: 'Archer has 1% chance per level to attack ALL non-boss monsters dealing 2% of their max HP each. (10%/20% at max)',
    detail: 'When triggered, every non-boss monster on screen takes a hit regardless of position.',
    maxPoints: 10, minLevel: 25 },
  '6':  { id: '6',  category: 'Summoning', name: 'Triple Bolt Crossbow',
    desc: 'Archer gets another 10% chance to hit an extra target per level. (100% at max)',
    detail: 'Requires Dual Crossbow to be effective. At both maxed: every shot hits 3 targets.',
    maxPoints: 10, minLevel: 40 },

  // ── OFFENSIVE SPELLS (7–12) ───────────────────────────────────────
  '7':  { id: '7',  category: 'Offensive Spells', name: 'Heavy Magic Missile',
    desc: 'Instantly kills 3 non-boss monsters every 10s. Cooldown decreases by 0.5s per level (5s at max)',
    detail: 'Randomly targets 3 regular monsters and kills them outright, giving full loot. Cannot hit bosses.',
    maxPoints: 10, minLevel: 1 },
  '8':  { id: '8',  category: 'Offensive Spells', name: 'Great Fireball',
    desc: 'Deals 27.5% of nearby monsters\' max HP every 10s. +2.5% per level (52.5% at max)',
    detail: 'Hits a cluster of regular monsters in a 200px radius around the densest group.',
    maxPoints: 10, minLevel: 10 },
  '9':  { id: '9',  category: 'Offensive Spells', name: 'Fireball Cooldown',
    desc: 'Reduces Fireball cooldown by 0.5s per level. (5s reduction at max — fires every 5s)',
    detail: 'Stack with CDR potions and rewards for even faster fire rate.',
    maxPoints: 10, minLevel: 15 },
  '10': { id: '10', category: 'Offensive Spells', name: "Hell's Core",
    desc: "Each Fireball has 1% per level chance to become Hell's Core — 25% HP + 250% weapon damage to ALL enemies. (10% at max)",
    detail: "Hell's Core hits ALL monsters including bosses and uber bosses.",
    maxPoints: 10, minLevel: 25 },
  '11': { id: '11', category: 'Offensive Spells', name: 'Blood Rage',
    desc: 'Every 60 seconds all your damage output increases by 10% per level for 5s. (+100% burst at max)',
    detail: 'Affects manual attacks, archer shots, and spells. Timer resets after each burst.',
    maxPoints: 10, minLevel: 40 },
  '12': { id: '12', category: 'Offensive Spells', name: 'Sudden Death',
    desc: 'When a Boss or Uber Boss spawns, 5% chance it instantly dies. (+0.5% per level, 10% at max)',
    detail: 'Triggers automatically on spawn. The boss drops all its normal loot.',
    maxPoints: 10, minLevel: 60 },

  // ── ECONOMY (13–18) ───────────────────────────────────────────────
  '13': { id: '13', category: 'Economy', name: 'Increase Gold Gain',
    desc: 'Grants +2% gold from monster kills per level. (+20% at level 10)',
    detail: 'Stacks multiplicatively with potions, forge bonuses, and achievements.',
    maxPoints: 10, minLevel: 5 },
  '14': { id: '14', category: 'Economy', name: 'Increase Exp Gain',
    desc: 'Grants +2% experience from monster kills per level. (+20% at level 10)',
    detail: 'Stacks with exp potions and forge bonuses.',
    maxPoints: 10, minLevel: 10 },
  '15': { id: '15', category: 'Economy', name: 'Increase Materials Drop Chance',
    desc: 'Increases chance for bosses to drop crafting materials by 1.5% per level. (+15% at max)',
    detail: 'Applies to Iron Ore, Soul Orbs, Magic Sulphur, Boss Cores, Uber Cores.',
    maxPoints: 10, minLevel: 20 },
  '16': { id: '16', category: 'Economy', name: 'Increase Potions Duration',
    desc: 'All potions last longer. +1.5% duration per level. (+15% at max)',
    detail: 'Stacks with forge and achievement bonuses.',
    maxPoints: 10, minLevel: 30 },
  '17': { id: '17', category: 'Economy', name: 'Increase Boss Respawn Chance',
    desc: 'Increases boss spawn chance by 0.5% per level on each monster respawn. (+5% at max)',
    detail: 'Stacks with Boss Hunter potions and Hell Forge econ bonuses.',
    maxPoints: 10, minLevel: 50 },
  '18': { id: '18', category: 'Economy', name: 'Allow Hell Token Drop',
    desc: 'Bosses have 1% drop chance for a Hell Token. +0.1% per level (up to 2%). Uber Bosses: 2% → 3%.',
    detail: 'Hell Tokens unlock the Hell Forge where you can craft Hell Keys and buy bonus Skill Points.',
    maxPoints: 10, minLevel: 75 },
};

// Category display config
export const SKILL_CATEGORIES = [
  { name: '🎯 Summoning',       ids: ['1','2','3','4','5','6'],       color: '#44aaff' },
  { name: '🔥 Offensive Spells',ids: ['7','8','9','10','11','12'],    color: '#c44ef0' },
  { name: '💰 Economy',         ids: ['13','14','15','16','17','18'], color: '#f0b028' },
];

// Node positions (three straight columns in a 780×860 canvas)
export const NODE_POSITIONS = {
  0:  { x: 390, y:  38 },
  // Summoning (left)
  1:  { x: 110, y: 140 }, 2:  { x: 110, y: 260 }, 3:  { x: 110, y: 380 },
  4:  { x: 110, y: 500 }, 5:  { x: 110, y: 620 }, 6:  { x: 110, y: 740 },
  // Offensive Spells (centre)
  7:  { x: 390, y: 140 }, 8:  { x: 390, y: 260 }, 9:  { x: 390, y: 380 },
  10: { x: 390, y: 500 }, 11: { x: 390, y: 620 }, 12: { x: 390, y: 740 },
  // Economy (right)
  13: { x: 670, y: 140 }, 14: { x: 670, y: 260 }, 15: { x: 670, y: 380 },
  16: { x: 670, y: 500 }, 17: { x: 670, y: 620 }, 18: { x: 670, y: 740 },
};

// (All skill definitions are at the top of this file — this placeholder is unused)
void 0;
