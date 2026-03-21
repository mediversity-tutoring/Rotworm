/**
 * Rotworm Killer 3.0 — Skill Tree Definitions v2
 * Node-graph system — 18 skills (IDs "1"–"18") across 3 categories.
 * Node 0 = Entry Point (always accessible, never purchasable).
 *
 * SP formula (levels 1-300 only):
 *   Levels   1–100 : 1 SP per level         (total 100)
 *   Levels 101–200 : 1 SP per 2 levels      (total  50)
 *   Levels 201–300 : 1 SP per 4 levels      (total  25)
 *   Max earned from levels: 175. Last 5 SP purchasable via Hell Forge.
 *
 * Gold cost per SP allocation (n = total SPs already spent):
 *   cost(n) = round(500 × 1.045^n)
 *
 * Unallocate fee (per point removed):
 *   level ≤  50 → level × 500
 *   level ≤ 100 → level × 1,000
 *   level > 100 → level × 2,000
 *
 * Prerequisites: graph reachability from edges_and_nodes.json
 *   A skill is unlockable if at least one allocated skill (or node 0)
 *   has a directed edge to it in SKILL_GRAPH.
 */

// ── Directed graph (from edges_and_nodes.json) ───────────────────────
// Key = source node ID (number), value = array of destination node IDs.
// Node 0 is the entry point (always accessible).
export const SKILL_GRAPH = {
  0:  [1, 7, 13],
  1:  [2, 7],
  2:  [3, 6],
  3:  [4, 9, 15, 14],
  4:  [5, 13],
  5:  [6, 15],
  6:  [12, 18],
  7:  [8, 9],
  8:  [9, 4],
  9:  [10, 3, 11, 17],
  10: [11, 4],
  11: [12, 6],
  12: [6, 18],
  13: [14, 17],
  14: [15, 8],
  15: [16, 3],
  16: [17],
  17: [18],
  18: [6, 12],
};

// Reverse graph: for each node, which nodes have a directed edge TO it?
// Used by orphan-check when unallocating a skill point.
export const REVERSE_GRAPH = {
  1:  [0],
  2:  [1],
  3:  [2, 9, 15],
  4:  [3, 8, 10],
  5:  [4],
  6:  [2, 5, 11, 12, 18],
  7:  [0, 1],
  8:  [7, 14],
  9:  [8, 3],
  10: [9],
  11: [9, 10],
  12: [6, 11, 18],
  13: [0, 4],
  14: [3, 13],
  15: [3, 5, 14],
  16: [15],
  17: [9, 13, 16],
  18: [6, 12, 17],
};

export const SKILLS = {
  // ── MELEE (1–6) ────────────────────────────────────────────────────
  '1':  { id: '1',  category: 'Melee',          name: 'Fast Attack',
    desc: 'Reduces the cooldown between manual clicks. At level 1: 0.3 seconds. At level 10: 0.1 seconds.',
    detail: 'Each level beyond the first cuts the click cooldown by 0.022 seconds. The minimum possible cooldown is 0.1 seconds.',
    maxPoints: 10, minLevel: 1 },
  '2':  { id: '2',  category: 'Melee',          name: 'Crushing Blows',
    desc: 'Your manual clicks deal extra damage. Each level adds +10% bonus damage, reaching +100% at level 10.',
    detail: 'Level 1: +10% click damage. Level 5: +50%. Level 10: +100% (double damage per hit).',
    maxPoints: 10, minLevel: 5 },
  '3':  { id: '3',  category: 'Melee',          name: 'Front Sweep',
    desc: 'Manual clicks have a chance to hit one extra monster at the same time. Each level adds +10% to this chance.',
    detail: 'Level 1: 10% chance to hit an additional monster. Level 10: 100% — always hits a second monster per click.',
    maxPoints: 10, minLevel: 8 },
  '4':  { id: '4',  category: 'Melee',          name: 'Deadly Precision',
    desc: 'After killing a boss with a manual click, there is a chance to gain a 50% damage boost for several seconds.',
    detail: 'Level 1: 10% trigger chance, lasts 5 seconds. Level 10: 19% trigger chance, lasts 9.5 seconds.',
    maxPoints: 10, minLevel: 12 },
  '5':  { id: '5',  category: 'Melee',          name: 'Growing Rage',
    desc: 'Your click damage grows as your total click count increases. Every 10,000 clicks adds more power.',
    detail: 'Bonus = skill level × 0.1% per 10,000 total clicks. Maximum bonus = skill level × 10%. At level 10 with 1 million clicks: +100% click damage.',
    maxPoints: 10, minLevel: 20 },
  '6':  { id: '6',  category: 'Melee',          name: 'Groundshaker',
    desc: 'Manual clicks have a chance to deal full damage to ALL non-boss monsters on the board simultaneously.',
    detail: 'Level 1: 1% chance per click. Level 10: 10% chance — roughly every 10 clicks wipes all regular monsters.',
    maxPoints: 10, minLevel: 30 },

  // ── SUMMON & MAGIC (7–12) ──────────────────────────────────────────
  '7':  { id: '7',  category: 'Summon & Magic', name: 'Summon Archer',
    desc: 'Summons a Minotaur Archer who automatically attacks enemies every ~0.8 seconds for 50% of your weapon damage.',
    detail: 'The archer prioritizes bosses. Each skill level reduces the attack interval; minimum 0.3 seconds between shots.',
    maxPoints: 10, minLevel: 1 },
  '8':  { id: '8',  category: 'Summon & Magic', name: 'Empower Archer',
    desc: 'Boosts Archer damage from 50% up to 100% of your weapon damage (+5% per level).',
    detail: 'Level 1: 55% weapon damage. Level 10: 100% weapon damage. At level 10 the Archer sprite upgrades to Minotaur Hunter.',
    maxPoints: 10, minLevel: 5 },
  '9':  { id: '9',  category: 'Summon & Magic', name: 'Great Fireball',
    desc: 'Automatically casts a Fireball every 10 seconds that deals percent-of-HP damage to nearby regular monsters.',
    detail: 'Only hits non-boss monsters. Level 1: 27.5% of a monster\'s max HP. Level 10: 50% of max HP per Fireball hit.',
    maxPoints: 10, minLevel: 8 },
  '10': { id: '10', category: 'Summon & Magic', name: 'Fireball Mastery',
    desc: 'Reduces the Fireball cooldown by 0.5 seconds per level (from 10 seconds down to 5 seconds at level 10).',
    detail: 'Level 1: 9.5s between Fireballs. Level 5: 7.5s. Level 10: 5s between casts.',
    maxPoints: 10, minLevel: 12 },
  '11': { id: '11', category: 'Summon & Magic', name: "Hell's Core",
    desc: "Each Fireball has a 1% per level chance to transform into Hell's Core — a massive explosion hitting ALL monsters including bosses.",
    detail: "Hell's Core deals 25% of max HP plus 250% weapon damage to every monster on screen. Level 10: 10% chance per Fireball cast.",
    maxPoints: 10, minLevel: 20 },
  '12': { id: '12', category: 'Summon & Magic', name: 'Sudden Death',
    desc: 'Whenever a Boss or Uber Boss spawns, there is a small passive chance it instantly dies and drops full loot.',
    detail: 'Level 1: ~1% chance per boss spawn. Level 10: ~5.5% chance. The boss still drops all its normal loot as if you killed it. No action required — this triggers automatically.',
    maxPoints: 10, minLevel: 30 },

  // ── ECONOMY (13–18) ────────────────────────────────────────────────
  '13': { id: '13', category: 'Economy',        name: 'Gold Mastery',
    desc: 'Increases all gold income from monster kills and chests. Level 1: +11%. Level 10: +20%.',
    detail: 'Grants +11% gold at level 1, then +1% per additional level up to +20% at level 10. Has no effect at level 0.',
    maxPoints: 10, minLevel: 5 },
  '14': { id: '14', category: 'Economy',        name: 'EXP Mastery',
    desc: 'Increases all experience points gained from kills and chests. Level 1: +11%. Level 10: +20%.',
    detail: 'Grants +11% experience at level 1, then +1% per additional level up to +20% at level 10.',
    maxPoints: 10, minLevel: 10 },
  '15': { id: '15', category: 'Economy',        name: 'Harvest',
    desc: 'Increases the chance for bosses and uber bosses to drop crafting materials (Forge materials, Cores, etc.).',
    detail: 'Level 1: +6% extra material drop chance. Level 10: +15%. Applies to Iron Ore, Soul Orbs, Magic Sulphur, and Boss/Uber Cores.',
    maxPoints: 10, minLevel: 20 },
  '16': { id: '16', category: 'Economy',        name: 'Potion Mastery',
    desc: 'All potions last longer. Level 1: +6% duration. Level 10: +15% longer duration.',
    detail: 'Level 1: +6% to all potion durations. Level 10: +15%. Stacks with forge and achievement bonuses.',
    maxPoints: 10, minLevel: 30 },
  '17': { id: '17', category: 'Economy',        name: 'Boss Hunter',
    desc: 'Increases the base chance for bosses and uber bosses to spawn when a monster respawns.',
    detail: 'Level 1: Boss spawn +1%, Uber Boss spawn +0.5%. Level 10: Boss +5.5%, Uber +2.75% extra spawn chance on top of the 2%/1% base rates.',
    maxPoints: 10, minLevel: 50 },
  '18': { id: '18', category: 'Economy',        name: 'Hell Forge',
    desc: 'Unlocks the Hell Forge panel. Bosses have a chance to drop Hell Tokens used for special upgrades.',
    detail: 'Level 1: Bosses drop Hell Tokens at 1% chance, Uber Bosses at 2% chance. Level 10: ~2% boss / ~3% uber. The Hell Forge stays locked until you invest at least 1 point here.',
    maxPoints: 10, minLevel: 75 },
};

// Category display config (for skill tree visual)
export const SKILL_CATEGORIES = [
  { name: '⚔ Melee',          ids: ['1','2','3','4','5','6'],      color: '#e85230' },
  { name: '🔥 Summon & Magic', ids: ['7','8','9','10','11','12'],   color: '#c44ef0' },
  { name: '💰 Economy',        ids: ['13','14','15','16','17','18'], color: '#f0b028' },
];

// Node positions for the graph canvas (px, in a 780×860 scrollable container)
// Three vertical spines + a shared entry at top-centre.
// Spines:  Left=Melee (x≈110)  Mid=Summon/Magic (x≈390)  Right=Economy (x≈670)
export const NODE_POSITIONS = {
  0:  { x: 390, y:  38 },   // Entry — top centre, connects to 1 / 7 / 13

  // ── Melee spine (left) ───────────────────────────────────────────
  1:  { x: 110, y: 140 },
  2:  { x: 110, y: 260 },
  3:  { x: 110, y: 380 },
  4:  { x: 110, y: 500 },
  5:  { x: 110, y: 620 },
  6:  { x: 110, y: 740 },

  // ── Summon & Magic spine (centre) ───────────────────────────────
  7:  { x: 390, y: 140 },
  8:  { x: 390, y: 260 },
  9:  { x: 390, y: 380 },
  10: { x: 390, y: 500 },
  11: { x: 390, y: 620 },
  12: { x: 250, y: 740 },   // shifted left — sits between melee & magic

  // ── Economy spine (right) ────────────────────────────────────────
  13: { x: 670, y: 140 },
  14: { x: 670, y: 260 },
  15: { x: 670, y: 380 },
  16: { x: 670, y: 500 },
  17: { x: 670, y: 620 },
  18: { x: 530, y: 740 },   // shifted left — sits between magic & economy
};
