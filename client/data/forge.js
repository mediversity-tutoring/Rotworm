/**
 * Rotworm Killer 3.0 — Forge Data
 * 3 upgrade slots: Flat Damage (iron ore), Max % Damage (soul orb), Economy (magic sulphur).
 *
 * Materials drop from boss (3%) / uber (5%) kills only.
 * Unlocking a level also requires boss cores, uber cores, and gold — same cost table for all slots.
 */

/**
 * Core/gold cost to unlock each forge level.
 * Index 0 = cost to reach level 1, index 9 = cost to reach level 10.
 */
export const FORGE_LEVEL_COSTS = [
  { bossCores: 1,  uberCores: 0, gold:             25_000 },  // → lv 1
  { bossCores: 2,  uberCores: 0, gold:             50_000 },  // → lv 2
  { bossCores: 3,  uberCores: 0, gold:            100_000 },  // → lv 3
  { bossCores: 4,  uberCores: 0, gold:            150_000 },  // → lv 4
  { bossCores: 5,  uberCores: 0, gold:            250_000 },  // → lv 5
  { bossCores: 6,  uberCores: 1, gold:            500_000 },  // → lv 6
  { bossCores: 7,  uberCores: 3, gold:          1_000_000 },  // → lv 7
  { bossCores: 8,  uberCores: 4, gold:         10_000_000 },  // → lv 8
  { bossCores: 9,  uberCores: 5, gold:        100_000_000 },  // → lv 9
  { bossCores: 10, uberCores: 6, gold:      1_000_000_000 },  // → lv 10
];

/**
 * Flat Damage slot — adds +minBonus/+maxBonus flat damage to clicks and archer BEFORE % multipliers.
 * Not cumulative: being on level 5 gives +15/+15, not the sum of levels 1-5.
 * cost = iron ore required to unlock that level.
 */
export const FORGE_FLAT_DATA = [
  { minBonus:   1, maxBonus:   1, cost:    10 },  // lv 1
  { minBonus:   3, maxBonus:   3, cost:    20 },  // lv 2
  { minBonus:   5, maxBonus:   5, cost:    50 },  // lv 3
  { minBonus:  10, maxBonus:  10, cost:   100 },  // lv 4
  { minBonus:  15, maxBonus:  15, cost:   200 },  // lv 5
  { minBonus:  25, maxBonus:  25, cost:   500 },  // lv 6
  { minBonus:  30, maxBonus:  30, cost:  1000 },  // lv 7
  { minBonus:  40, maxBonus:  40, cost:  5000 },  // lv 8
  { minBonus:  50, maxBonus:  50, cost: 10000 },  // lv 9
  { minBonus: 100, maxBonus: 100, cost: 50000 },  // lv 10
];

/**
 * Max % Damage slot — boosts specific skills.
 * Not cumulative; each level replaces the previous.
 * cost = soul orbs required to unlock that level.
 * Fields: cb=Crushing Blows, gfb=GFB damage, hc=Hell's Core chance,
 *         dp=Deadly Precision chance, gs=Groundshaker chance, sd=Sudden Death chance.
 */
export const FORGE_PCT_DATA = [
  { cb: 0.02, gfb: 0.005, hc: 0.005, dp: 0.010, gs: 0.005, sd: 0.005, cost:    10 },  // lv 1
  { cb: 0.03, gfb: 0.010, hc: 0.005, dp: 0.015, gs: 0.005, sd: 0.005, cost:    20 },  // lv 2
  { cb: 0.04, gfb: 0.015, hc: 0.010, dp: 0.020, gs: 0.010, sd: 0.010, cost:    50 },  // lv 3
  { cb: 0.05, gfb: 0.020, hc: 0.010, dp: 0.025, gs: 0.010, sd: 0.010, cost:   100 },  // lv 4
  { cb: 0.06, gfb: 0.025, hc: 0.015, dp: 0.030, gs: 0.015, sd: 0.015, cost:   200 },  // lv 5
  { cb: 0.07, gfb: 0.030, hc: 0.015, dp: 0.035, gs: 0.015, sd: 0.015, cost:   500 },  // lv 6
  { cb: 0.08, gfb: 0.035, hc: 0.020, dp: 0.040, gs: 0.020, sd: 0.020, cost:  1000 },  // lv 7
  { cb: 0.09, gfb: 0.040, hc: 0.020, dp: 0.045, gs: 0.020, sd: 0.020, cost:  5000 },  // lv 8
  { cb: 0.10, gfb: 0.045, hc: 0.025, dp: 0.050, gs: 0.025, sd: 0.025, cost: 10000 },  // lv 9
  { cb: 0.11, gfb: 0.050, hc: 0.030, dp: 0.060, gs: 0.030, sd: 0.030, cost: 50000 },  // lv 10
];

/**
 * Economy slot — boosts gold/exp/boss spawn/essence drop/potion duration.
 * Not cumulative; each level replaces the previous.
 * cost = magic sulphur required to unlock that level.
 */
export const FORGE_ECON_DATA = [
  { gold: 0.02, exp: 0.005, boss: 0.005, ess: 0.010, pot: 0.005, cost:    10 },  // lv 1
  { gold: 0.03, exp: 0.010, boss: 0.005, ess: 0.015, pot: 0.005, cost:    20 },  // lv 2
  { gold: 0.04, exp: 0.015, boss: 0.010, ess: 0.020, pot: 0.010, cost:    50 },  // lv 3
  { gold: 0.05, exp: 0.020, boss: 0.010, ess: 0.025, pot: 0.010, cost:   100 },  // lv 4
  { gold: 0.06, exp: 0.025, boss: 0.015, ess: 0.030, pot: 0.015, cost:   200 },  // lv 5
  { gold: 0.07, exp: 0.030, boss: 0.015, ess: 0.035, pot: 0.015, cost:   500 },  // lv 6
  { gold: 0.08, exp: 0.035, boss: 0.020, ess: 0.040, pot: 0.020, cost:  1000 },  // lv 7
  { gold: 0.09, exp: 0.040, boss: 0.020, ess: 0.045, pot: 0.020, cost:  5000 },  // lv 8
  { gold: 0.10, exp: 0.045, boss: 0.025, ess: 0.050, pot: 0.025, cost: 10000 },  // lv 9
  { gold: 0.11, exp: 0.050, boss: 0.030, ess: 0.060, pot: 0.030, cost: 50000 },  // lv 10
];
