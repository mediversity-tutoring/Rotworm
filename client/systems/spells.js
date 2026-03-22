/**
 * Rotworm Killer 3.0 â€” Spell System v2
 * Only Fireball (skills 9/10/11) remains. Auto-attack, Magic Missile,
 * and Sudden Death have been removed.
 * Deadly Precision "double-damage" now reads player.deadlyPrecisionUntil.
 */

import { player, gainGold, gainExp, gainEssence, gainCore, getWeapon, recordKill } from './player.js';
import * as sk from './skills.js';
import { rollEssenceDrop, rollCoreDrop } from '../data/loot.js';

// â”€â”€ Internal state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
let _fbLastTime  = 0;
let _hmmLastTime = 0;

// â”€â”€ Exports â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/** True while Deadly Precision boost is active (set in combat.js on boss kill). */
/** True while Blood Rage (S11) boost is active. */
export const isDoubleDmgActive = () => Date.now() < (player.bloodRageUntil ?? 0);

/** Fireball cooldown fraction: 0 = just fired, 1 = ready. */
export const getFBFrac = () => {
  const cd = sk.fireballCooldown();
  return Math.min(1, (Date.now() - _fbLastTime) / cd);
};

/** Reset cooldown timers (called after offline catch-up). */
export function resetSpellTimers() {
  _fbLastTime  = 0;
  _hmmLastTime = 0;
}

// â”€â”€ Private helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function _dmgMult() {
  return isDoubleDmgActive() ? (1 + sk.bloodRageDmgBonus()) : 1;
}

function _processKill(m) {
  const mult    = sk.materialDropMult();
  const gold    = Math.round(m.getGoldDrop() * sk.goldMult());
  const exp     = Math.round(m.exp * sk.expMult());
  const essence = rollEssenceDrop(player.areaIndex, m.type, mult);
  const core    = rollCoreDrop(m.type, mult);
  gainGold(gold);
  gainExp(exp);
  gainEssence(essence);
  if (core) gainCore(core);
  recordKill();

  let hellToken = false;
  if (sk.hellTokenDropEnabled() && m.type !== 'regular') {
    const chances = sk.hellTokenDropChances();
    const ch      = m.type === 'uber' ? chances.uber : chances.boss;
    if (Math.random() < ch) {
      player.hellTokens = (player.hellTokens ?? 0) + 1;
      hellToken = true;
    }
  }

  return { gold, exp, essence, core, hellToken };
}

// â”€â”€ Fireball (skills 9 / 10 / 11) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/**
 * @param {Monster[]} aliveMonsters
 * @returns {{ pending: Array, cx: number, cy: number, hellsCoreProc: boolean }|null}
 */
export function tickFireball(aliveMonsters) {
  if (!sk.fireballEnabled()) return null;
  const now = Date.now();
  if (now - _fbLastTime < sk.fireballCooldown()) return null;
  if (aliveMonsters.length === 0) return null;

  _fbLastTime = now;

  // Fireball only hits regular monsters — bosses and ubers are immune
  const regulars = aliveMonsters.filter(m => m.type === 'regular');
  if (regulars.length === 0) return null;

  // Target the regular monster at the center of the largest cluster (Euclidean)
  const RADIUS_PX = 200;  // ~6-tile blast radius
  const neighbors = (m) => {
    const cx = m.x + m.size / 2;
    const cy = m.y + m.size / 2;
    return regulars.filter(n => {
      const nx = n.x + n.size / 2;
      const ny = n.y + n.size / 2;
      return Math.sqrt((nx - cx) ** 2 + (ny - cy) ** 2) <= RADIUS_PX;
    }).length;
  };
  const center = regulars.reduce((best, m) => neighbors(m) > neighbors(best) ? m : best);
  const cx     = center.x + center.size / 2;
  const cy     = center.y + center.size / 2;

  // Build a pending list — damage is NOT applied here; it is applied later
  // by applyFireballPending() after the visual animation has started.
  const pending    = [];
  const pendingSet = new Set();

  regulars.forEach(m => {
    const mCx = m.x + m.size / 2;
    const mCy = m.y + m.size / 2;
    if (Math.sqrt((mCx - cx) ** 2 + (mCy - cy) ** 2) > RADIUS_PX) return;

    const dmg = Math.round(m.maxHp * sk.fireballDmgPct() * _dmgMult());
    pending.push({ m, dmg, hellsCore: false });
    pendingSet.add(m);
  });

  // ─ Hell's Core (skill 11): proc chance → nuke ALL regular monsters ──
  let hellsCoreProc = false;
  if (sk.hellsCoreChance() > 0 && Math.random() < sk.hellsCoreChance()) {
    hellsCoreProc = true;
    const w       = getWeapon();
    const wDmg    = (w.minDmg + w.maxDmg) / 2;
    const coreDmg = Math.round(
      (center.maxHp * sk.hellsCoreHpPct() + wDmg * 2.5 * sk.hellsCoreWeaponMult())
      * sk.globalDmgMult()
    );
    aliveMonsters.filter(m => m.type === 'regular').forEach(m => {
      if (!pendingSet.has(m)) {
        pending.push({ m, dmg: coreDmg, hellsCore: true });
      } else {
        // Upgrade existing radial hit to use the higher Hell's Core damage
        const entry = pending.find(h => h.m === m);
        if (entry) { entry.dmg = Math.max(entry.dmg, coreDmg); entry.hellsCore = true; }
      }
    });
  }

  return { pending, cx, cy, hellsCoreProc };
}

/**
 * Apply previously calculated fireball hits.
 * Called from main.js after the animation has started (~900 ms delay).
 * @param {Array} pending  — array of { m, dmg, hellsCore }
 * @returns {Array} hits   — array of { m, dmg, killed, reward, hellsCore }
 */
export function applyFireballPending(pending) {
  const hits = [];
  pending.forEach(({ m, dmg, hellsCore }) => {
    if (!m.alive) return;   // already killed by a click/archer during the delay
    m.takeDamage(dmg);
    const reward = m.alive ? null : _processKill(m);
    hits.push({ m, dmg, killed: !m.alive, reward, hellsCore });
  });
  return hits;
}

// â”€â”€ Stubs kept for backward compat (main.js may still import them) â”€â”€â”€
export const getAutoFrac    = () => 0;
export const getMissileFrac = () => {
  const cd = sk.missileCooldown();
  return sk.missileEnabled() ? Math.min(1, (Date.now() - _hmmLastTime) / cd) : 0;
};
export const getSDFrac      = () => 0;
export function tickAutoAttack()   { return null; }
export function tickMissile(aliveMonsters) {
  if (!sk.missileEnabled()) return null;
  const now = Date.now();
  if (now - _hmmLastTime < sk.missileCooldown()) return null;
  const regulars = (aliveMonsters || []).filter(m => m.type === 'regular' && m.alive);
  if (regulars.length === 0) return null;

  _hmmLastTime = now;

  // Shuffle and pick up to 3 targets
  const targets = regulars.sort(() => Math.random() - 0.5).slice(0, 3);
  const hits = [];
  for (const m of targets) {
    if (!m.alive) continue;
    const prevHp = m.hp;
    m.hp = 0;
    m.alive = false;
    const reward = _processKill(m);
    hits.push({ m, dmg: prevHp, killed: true, reward, hellToken: reward.hellToken });
  }
  return hits.length > 0 ? hits : null;
}
export function tickSuddenDeath()  { return null; }


