/**
 * Rotworm Killer 3.0 — Achievements Definitions
 */

// Skill IDs by tree (for tree-unlock/max checks)
export const SKILL_TREES = {
  melee: ['1','2','3','4','5','6'],
  magic: ['7','8','9','10','11','12'],
  econ:  ['13','14','15','16','17','18'],
};

export const ACHIEVEMENTS = [
  // ── Alchemy (highest tier replaces lower) ─────────────────────────────────
  {
    id: 'alchemy_1', displayId: 1, name: 'Alchemy Novice',
    req: { type: 'potionsCrafted', value: 100 },
    tier: 'alchemy',
    benefit: 'Potion duration +1%',
    benefitShort: '+1% potion dur',
  },
  {
    id: 'alchemy_2', displayId: 2, name: 'Alchemy Adept',
    req: { type: 'potionsCrafted', value: 500 },
    tier: 'alchemy',
    benefit: 'Potion duration +2%',
    benefitShort: '+2% potion dur',
  },
  {
    id: 'alchemy_3', displayId: 3, name: 'Master Alchemist',
    req: { type: 'potionsCrafted', value: 1_000 },
    tier: 'alchemy',
    benefit: 'Potion duration +3.5%',
    benefitShort: '+3.5% potion dur',
  },
  {
    id: 'alchemy_4', displayId: 4, name: 'Grand Alchemist',
    req: { type: 'potionsCrafted', value: 10_000 },
    tier: 'alchemy',
    benefit: 'Potion duration +5%',
    benefitShort: '+5% potion dur',
  },

  // ── Rotworm Kills (highest tier replaces lower) ────────────────────────────
  {
    id: 'kills_1', displayId: 5, name: 'Rotworm Killer',
    req: { type: 'totalKills', value: 1_000 },
    tier: 'kills',
    benefit: 'All damage +1%',
    benefitShort: '+1% all dmg',
  },
  {
    id: 'kills_2', displayId: 6, name: 'Rotworm Serial-Killer',
    req: { type: 'totalKills', value: 10_000 },
    tier: 'kills',
    benefit: 'All damage +3%',
    benefitShort: '+3% all dmg',
  },
  {
    id: 'kills_3', displayId: 7, name: 'Rotworm Mass-Murderer',
    req: { type: 'totalKills', value: 100_000 },
    tier: 'kills',
    benefit: 'All damage +5%',
    benefitShort: '+5% all dmg',
  },

  // ── Gold Held (highest tier replaces lower; check current gold) ────────────
  {
    id: 'gold_1', displayId: 8, name: 'Gold Hoarder',
    req: { type: 'goldHeld', value: 1_000_000 },
    tier: 'gold',
    benefit: 'Gold income +1%',
    benefitShort: '+1% gold inc',
  },
  {
    id: 'gold_2', displayId: 9, name: 'Prudent Investor',
    req: { type: 'goldHeld', value: 100_000_000 },
    tier: 'gold',
    benefit: 'Gold income +3%',
    benefitShort: '+3% gold inc',
  },
  {
    id: 'gold_3', displayId: 10, name: 'Goldman Sachs',
    req: { type: 'goldHeld', value: 1_000_000_000 },
    tier: 'gold',
    benefit: 'Gold income +5%',
    benefitShort: '+5% gold inc',
  },

  // ── Weapons ────────────────────────────────────────────────────────────────
  {
    id: 'weapons_all', displayId: 11, name: 'Impressive Collection',
    req: { type: 'allWeapons' },
    tier: 'weapons',
    benefit: 'All damage +10%',
    benefitShort: '+10% all dmg',
  },

  // ── Summon & Magic tree ────────────────────────────────────────────────────
  {
    id: 'magic_unlock', displayId: 12, name: 'Are you a Wizard?',
    req: { type: 'treeUnlocked', tree: 'magic' },
    tier: 'magic',
    benefit: 'Fireball -1s cooldown, +10% DMG',
    benefitShort: 'Fireball -1s CD, +10% DMG',
  },
  {
    id: 'magic_max', displayId: 13, name: 'Tell me where is Gandalf',
    req: { type: 'treeMaxed', tree: 'magic' },
    tier: 'magic',
    benefit: "Hell's Core +5% chance, +5% max HP dmg, +50% weapon dmg",
    benefitShort: "Hell's Core +5% chance & dmg",
  },

  // ── Melee tree ─────────────────────────────────────────────────────────────
  {
    id: 'melee_unlock', displayId: 14, name: 'I am a knight. I hit with an axe.',
    req: { type: 'treeUnlocked', tree: 'melee' },
    tier: 'melee',
    benefit: 'Deadly Precision +2s duration, +5% chance',
    benefitShort: 'Deadly Prec +2s, +5% chance',
  },
  {
    id: 'melee_max', displayId: 15, name: 'Braveheart',
    req: { type: 'treeMaxed', tree: 'melee' },
    tier: 'melee',
    benefit: 'Groundshaker +1% chance, +1% max HP dmg',
    benefitShort: 'Groundshaker +1% chance',
  },

  // ── Economy tree ───────────────────────────────────────────────────────────
  {
    id: 'econ_unlock', displayId: 16, name: 'Corporate Efficiency',
    req: { type: 'treeUnlocked', tree: 'econ' },
    tier: 'econ',
    benefit: 'Material drop rate +5%',
    benefitShort: 'Drop rate +5%',
  },
  {
    id: 'econ_max', displayId: 17, name: 'The Economist',
    req: { type: 'treeMaxed', tree: 'econ' },
    tier: 'econ',
    benefit: 'Boss spawn rate +1.5 percentage points',
    benefitShort: 'Boss spawn +1.5pp',
  },
];
