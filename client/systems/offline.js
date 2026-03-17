/**
 * Rotworm Killer 3.0 — Offline Progress Calculator
 * Called on login to award resources earned while the player was away.
 * Uses only the raw saved state (not the live player object) so it can
 * be called before loadState() applies the state.
 */

import { AREAS, WEAPONS } from '../data/config.js';

const MAX_OFFLINE_MS = 8 * 60 * 60 * 1000; // 8 hours cap

/**
 * @param {number} elapsedMs   Time since last save in milliseconds
 * @param {Object} state       Raw saved state (from apiLoad)
 * @returns {{ gold: number, exp: number, seconds: number }}
 */
export function computeOfflineGains(elapsedMs, state) {
  const elapsed = Math.min(elapsedMs, MAX_OFFLINE_MS);
  const sl = state.skillLevels || {};
  const lv = (id) => sl[id] ?? 0;

  // Auto-attack must be unlocked for any offline combat.
  const autoLvl = lv('A1');
  if (autoLvl === 0) return { gold: 0, exp: 0, seconds: elapsed / 1000 };

  const area   = AREAS[Math.min(state.areaIndex ?? 0, AREAS.length - 1)];
  const base   = area.monster;
  const weapon = WEAPONS[Math.min(state.weaponIndex ?? 0, WEAPONS.length - 1)];

  const avgWeaponDmg  = (weapon.minDmg + weapon.maxDmg) / 2;
  const autoCD        = Math.max(200, 700 - 50 * autoLvl);   // ms
  const atkDmgMult    = (1 + 0.1 * lv('A2')) * (1 + 0.1 * lv('A4'));
  const avgDmg        = avgWeaponDmg * atkDmgMult;

  // Expected targets per swing (A3, A4 multi-target)
  const a3Chance  = Math.min(1, 0.1 * lv('A3'));
  const a4Chance  = Math.min(1, 0.1 * lv('A4'));
  const avgTargets = 1 + a3Chance + (a3Chance * a4Chance);

  // Kills per second from auto-attack
  const attacksPerSec   = 1000 / autoCD;
  const killsPerSec     = (avgDmg * attacksPerSec * avgTargets) / base.maxHp;

  // Add fireball contribution
  let fbKillsPerSec = 0;
  if (lv('C1') > 0) {
    const fbCD    = Math.max(10000, 20000 - 1000 * lv('C2'));
    const fbDmgPct = (5 + 5 * lv('C1')) / 100;
    // Fireball hits multiple monsters; assume average of 3 in range
    fbKillsPerSec = (fbDmgPct / 1) * (1000 / fbCD) * 3;
  }

  // Add missile contribution
  let mmKillsPerSec = 0;
  if (lv('S1') > 0) {
    const mmCD      = Math.max(2000, 15000 - 500 * lv('S1') - 500 * lv('S2'));
    const mmDmgPct  = 0.07 * lv('S1');
    const mmTargets = 1 + Math.floor(0.5 * lv('S2'));
    mmKillsPerSec   = (mmDmgPct / 1) * (1000 / mmCD) * mmTargets;
  }

  const totalKillsPerSec = killsPerSec + fbKillsPerSec + mmKillsPerSec;
  const elapsedSec       = elapsed / 1000;
  const totalKills       = totalKillsPerSec * elapsedSec;

  const goldMult = 1 + 0.05 * lv('B1');
  const expMult  = 1 + 0.05 * lv('B2');
  const avgGold  = (base.goldMin + base.goldMax) / 2;

  return {
    gold:    Math.floor(totalKills * avgGold * goldMult),
    exp:     Math.floor(totalKills * base.exp * expMult),
    seconds: elapsedSec,
  };
}
