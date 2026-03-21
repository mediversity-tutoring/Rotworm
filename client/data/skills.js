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
    desc: 'Reduces manual click cooldown. Lv1: 0.3s, Lv10: 0.1s.',
    detail: 'Each level beyond 1 reduces click CD by 0.022s. Min 0.1s.',
    maxPoints: 10, minLevel: 1 },
  '2':  { id: '2',  category: 'Melee',          name: 'Crushing Blows',
    desc: 'Manual click damage +10% per level (+100% at max).',
    detail: 'Lv1: +10%. Lv10: +100%.',
    maxPoints: 10, minLevel: 5 },
  '3':  { id: '3',  category: 'Melee',          name: 'Front Sweep',
    desc: 'Chance to hit 1 extra monster on manual clicks. +10% per level.',
    detail: 'Lv1: 10% chance. Lv10: 100% (always hits extra).',
    maxPoints: 10, minLevel: 8 },
  '4':  { id: '4',  category: 'Melee',          name: 'Deadly Precision',
    desc: 'On boss kill with click: 10%+1%/lv chance → 50% DMG boost for 5s+0.5s/lv.',
    detail: 'Lv1: 10% chance, 5s. Lv10: 19% chance, 9.5s.',
    maxPoints: 10, minLevel: 12 },
  '5':  { id: '5',  category: 'Melee',          name: 'Growing Rage',
    desc: 'Click DMG +0.1%/lv per 10K clicks. Caps at +100% at Lv10 / 1M clicks.',
    detail: 'Bonus = level×0.1% × floor(totalClicks/10000). Cap = level×10%.',
    maxPoints: 10, minLevel: 20 },
  '6':  { id: '6',  category: 'Melee',          name: 'Groundshaker',
    desc: 'Manual clicks: 1%/lv chance to deal full DMG to ALL non-boss monsters.',
    detail: 'Lv10: 10% chance every click hits all non-bosses.',
    maxPoints: 10, minLevel: 30 },

  // ── SUMMON & MAGIC (7–12) ──────────────────────────────────────────
  '7':  { id: '7',  category: 'Summon & Magic', name: 'Summon Archer',
    desc: 'Spawns a Minotaur Archer that attacks every ~0.8s for 50% weapon DMG.',
    detail: 'Archer prioritizes bosses. Each level reduces attack CD (min 0.3s).',
    maxPoints: 10, minLevel: 1 },
  '8':  { id: '8',  category: 'Summon & Magic', name: 'Empower Archer',
    desc: 'Archer DMG +5%/lv (55%→100% weapon DMG). At max: becomes Minotaur Hunter!',
    detail: 'Lv1: 55% weapon DMG. Lv10: 100%. Sprite upgrades at lv 10.',
    maxPoints: 10, minLevel: 5 },
  '9':  { id: '9',  category: 'Summon & Magic', name: 'Great Fireball',
    desc: 'Casts Fireball every 10s: 27.5%+2.5%/lv max HP to nearby enemies (no bosses).',
    detail: 'Lv1: 27.5% HP DMG. Lv10: 50% HP DMG.',
    maxPoints: 10, minLevel: 8 },
  '10': { id: '10', category: 'Summon & Magic', name: 'Fireball Mastery',
    desc: 'Reduces Fireball cooldown by 0.5s per level (10s → 5s at max).',
    detail: 'Lv10: Fireball fires every 5s.',
    maxPoints: 10, minLevel: 12 },
  '11': { id: '11', category: 'Summon & Magic', name: "Hell's Core",
    desc: "Each Fireball has 1%/lv chance to become Hell's Core: 25% HP + 250% wpn DMG to ALL.",
    detail: "Hell's Core hits bosses too! Lv10: 10% chance per Fireball cast.",
    maxPoints: 10, minLevel: 20 },
  '12': { id: '12', category: 'Summon & Magic', name: 'Sudden Death',
    desc: 'When a Boss spawns: 0.5%+0.5%/lv chance it instantly dies (max ~5.5%).',
    detail: 'Passive — triggers on boss spawn. Boss still drops loot. Lv10: 5.5%.',
    maxPoints: 10, minLevel: 30 },

  // ── ECONOMY (13–18) ────────────────────────────────────────────────
  '13': { id: '13', category: 'Economy',        name: 'Gold Mastery',
    desc: 'All gold income +11% at Lv1, +20% at Lv10 (+1% per extra level).',
    detail: 'Lv1: +11%. Lv10: +20%. No bonus at level 0.',
    maxPoints: 10, minLevel: 5 },
  '14': { id: '14', category: 'Economy',        name: 'EXP Mastery',
    desc: 'All EXP income +11% at Lv1, +20% at Lv10 (+1% per extra level).',
    detail: 'Lv1: +11%. Lv10: +20%.',
    maxPoints: 10, minLevel: 10 },
  '15': { id: '15', category: 'Economy',        name: 'Harvest',
    desc: 'Material drop chance +6% at Lv1, +15% at Lv10 (+1% per extra level).',
    detail: 'Lv1: +6%. Lv10: +15%.',
    maxPoints: 10, minLevel: 20 },
  '16': { id: '16', category: 'Economy',        name: 'Potion Mastery',
    desc: 'Potion duration +6% at Lv1, +15% at Lv10 (+1% per extra level).',
    detail: 'Lv1: +6%. Lv10: +15%.',
    maxPoints: 10, minLevel: 30 },
  '17': { id: '17', category: 'Economy',        name: 'Boss Hunter',
    desc: 'Boss spawn chance +1pp at Lv1 (+0.5pp/lv up to +5.5pp). Also boosts Uber Boss spawn at half rate.',
    detail: 'Lv1: Boss +1pp / Uber +0.5pp. Lv10: Boss +5.5pp / Uber +2.75pp extra spawn chance.',
    maxPoints: 10, minLevel: 50 },
  '18': { id: '18', category: 'Economy',        name: 'Hell Forge',
    desc: 'Unlocks the Hell Forge. Bosses drop Hell Tokens at 1%+0.1%/lv (max 2%). Uber Bosses: 2%+0.1%/lv (max 3%).',
    detail: 'Lv1: Boss 1% / Uber 2% token drop. Lv10: ~2% / ~3%. Hell Forge locked until you invest at least 1 point here.',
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
