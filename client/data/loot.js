/**
 * Rotworm Killer 3.0 — Essence Drop Tables
 * Indexed by area (tier 0-10). Matches essence_drop.txt.
 * dist = [green, blue, yellow, red] cumulative probabilities.
 */
export const ESSENCE_TIERS = [
  { dropChance: 0.02, green: 0.90, blue: 0.98,  yellow: 1.00, red: 1.00 }, // Tier  1
  { dropChance: 0.03, green: 0.88, blue: 0.96,  yellow: 0.99, red: 1.00 }, // Tier  2
  { dropChance: 0.04, green: 0.85, blue: 0.94,  yellow: 0.98, red: 1.00 }, // Tier  3
  { dropChance: 0.05, green: 0.82, blue: 0.92,  yellow: 0.97, red: 1.00 }, // Tier  4
  { dropChance: 0.06, green: 0.78, blue: 0.89,  yellow: 0.96, red: 1.00 }, // Tier  5
  { dropChance: 0.07, green: 0.74, blue: 0.86,  yellow: 0.95, red: 1.00 }, // Tier  6
  { dropChance: 0.08, green: 0.70, blue: 0.83,  yellow: 0.94, red: 1.00 }, // Tier  7
  { dropChance: 0.09, green: 0.65, blue: 0.80,  yellow: 0.93, red: 1.00 }, // Tier  8
  { dropChance: 0.10, green: 0.60, blue: 0.77,  yellow: 0.91, red: 1.00 }, // Tier  9
  { dropChance: 0.11, green: 0.55, blue: 0.73,  yellow: 0.88, red: 1.00 }, // Tier 10
  { dropChance: 0.12, green: 0.50, blue: 0.70,  yellow: 0.85, red: 1.00 }, // Tier 11
];

export const ESSENCE_EMOJI = { green: '💚', blue: '💙', yellow: '💛', red: '❤️' };

/**
 * Roll for an essence drop from a killed monster.
 * @param {number} areaIndex     0-10
 * @param {string} monsterType   'regular'|'boss'|'uber'
 * @param {number} materialMult  Multiplier from B3/S6 skills (default 1)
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
 * @param {number} materialMult  Multiplier from B3/S6 skills (default 1)
 * @returns {'bossCore'|'uberCore'|null}
 */
export function rollCoreDrop(monsterType, materialMult = 1) {
  if (monsterType === 'uber') {
    if (Math.random() < 0.02 * materialMult) return 'uberCore';
    if (Math.random() < 0.04 * materialMult) return 'bossCore';
  } else if (monsterType === 'boss') {
    if (Math.random() < 0.04 * materialMult) return 'bossCore';
  }
  return null;
}
