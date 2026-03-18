/**
 * Rotworm Killer 3.0 — Spell & Auto-Attack System
 * Tick functions called every game loop frame.
 * Each returns null when not ready / inactive, or a result object when fired.
 */

import { player, gainExp, gainGold, gainEssence, gainCore, getWeapon } from './player.js';
import * as sk from './skills.js';
import { rollEssenceDrop, rollCoreDrop } from '../data/loot.js';
import { activatePotion } from './potions.js';
import { CRAFTING_RECIPES } from '../data/crafting.js';

// ── Internal state ───────────────────────────────────────────────────
let _autoLastTime  = 0;
let _autoTarget    = null; // sticky target — kept until it dies
let _fbLastTime    = 0;
let _mmLastTime    = 0;
let _sdLastTime    = 0;

/** Timestamp until double-damage buff expires (0 = not active). */
export let doubleDmgUntil = 0;

export const isDoubleDmgActive = () => Date.now() < doubleDmgUntil;

// Cooldown fraction helpers (0 = just fired, 1 = fully ready)
export const getAutoFrac    = () => {
  const cd = sk.autoAttackCooldown();
  return cd === Infinity ? 0 : Math.min(1, (Date.now() - _autoLastTime) / cd);
};
export const getFBFrac      = () => Math.min(1, (Date.now() - _fbLastTime)   / sk.fireballCooldown());
export const getMissileFrac = () => Math.min(1, (Date.now() - _mmLastTime)   / sk.missileCooldown());
export const getSDFrac      = () => Math.min(1, (Date.now() - _sdLastTime)   / sk.suddenDeathCooldown());

// ── Private helpers ──────────────────────────────────────────────────
function randItem(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function processKill(m) {
  const mult    = sk.materialDropMult();
  const gold    = Math.round(m.getGoldDrop() * sk.goldMult());
  const exp     = Math.round(m.exp * sk.expMult());
  const essence = rollEssenceDrop(player.areaIndex, m.type, mult);
  const core    = rollCoreDrop(m.type, mult);
  gainExp(exp);
  gainGold(gold);
  gainEssence(essence);
  if (core) gainCore(core);
  player.totalKills = (player.totalKills ?? 0) + 1;

  // S8 – Grand Alchemist: chance for boss kills to trigger a random potion
  let alchemistPotion = null;
  if (m.type !== 'regular' && Math.random() < sk.grandAlchemistChance()) {
    const eligible = Object.keys(CRAFTING_RECIPES).filter(
      type => player.level >= CRAFTING_RECIPES[type].levelReq
    );
    if (eligible.length > 0) {
      alchemistPotion = eligible[Math.floor(Math.random() * eligible.length)];
      activatePotion(alchemistPotion);
    }
  }

  return { exp, gold, essence, core, alchemistPotion };
}

function dmgMult() { return isDoubleDmgActive() ? 2 : 1; }

// ── Auto-attack ──────────────────────────────────────────────────────
/**
 * @param {Monster[]} aliveMonsters
 * @returns {Array<{m, dmg, killed, reward}>|null}
 */
export function tickAutoAttack(aliveMonsters) {
  if (!sk.autoAttackEnabled()) return null;
  const cd  = sk.autoAttackCooldown();
  const now = Date.now();
  if (now - _autoLastTime < cd) return null;
  if (aliveMonsters.length === 0) return null;

  _autoLastTime = now;

  const w       = getWeapon();
  const atkMult = sk.autoAttackDmgMult() * dmgMult();

  // Sticky target: keep attacking the same monster until it dies.
  // Bosses/ubers always take priority — switch to one if it appears.
  const bosses = aliveMonsters.filter(m => m.type !== 'regular');
  if (bosses.length > 0) {
    // If current target isn't a boss, or target is dead/gone, switch to first boss
    if (!_autoTarget || _autoTarget.type === 'regular' || !aliveMonsters.includes(_autoTarget)) {
      _autoTarget = bosses[0];
    }
  } else {
    // No boss — keep sticky regular target if still alive, else pick a new one
    if (!_autoTarget || !aliveMonsters.includes(_autoTarget)) {
      _autoTarget = randItem(aliveMonsters);
    }
  }
  const primary = _autoTarget;

  const doHit = (m) => {
    const base = w.minDmg + Math.floor(Math.random() * (w.maxDmg - w.minDmg + 1));
    // Apply boss damage multipliers for boss/uber targets
    const bossFactor = m.type !== 'regular' ? sk.bossDmgBonus() * sk.bossDefReduction() : 1;
    const dmg = Math.round(base * atkMult * bossFactor);
    m.takeDamage(dmg);
    const reward = m.alive ? null : processKill(m);
    return { m, dmg, killed: !m.alive, reward };
  };

  const results = [];
  results.push(doHit(primary));

  // A3: chance to hit a 2nd target
  if (Math.random() < sk.autoMultiChance()) {
    const pool2 = aliveMonsters.filter(m => m !== primary && m.alive);
    if (pool2.length > 0) results.push(doHit(randItem(pool2)));
  }

  // A4: chance to hit a 3rd target
  if (Math.random() < sk.autoThirdChance()) {
    const used  = new Set(results.map(r => r.m));
    const pool3 = aliveMonsters.filter(m => !used.has(m) && m.alive);
    if (pool3.length > 0) results.push(doHit(randItem(pool3)));
  }

  return results;
}

// ── Fireball ─────────────────────────────────────────────────────────
/**
 * @param {Monster[]} aliveMonsters
 * @returns {{hits: Array, cx: number, cy: number}|null}
 */
export function tickFireball(aliveMonsters) {
  if (!sk.fireballEnabled()) return null;
  const now = Date.now();
  if (now - _fbLastTime < sk.fireballCooldown()) return null;
  if (aliveMonsters.length === 0) return null;

  // C4: chance to reset cooldown on next cast
  _fbLastTime = Math.random() < sk.fireballResetChance() ? 0 : now;

  // Target: monster whose center has the most neighbors within fireball radius
  const RADIUS_TL = 5;
  const TS = 32;
  const countNeighbors = (m) => {
    const cx = m.x + m.size / 2;
    const cy = m.y + m.size / 2;
    return aliveMonsters.filter(n => {
      const nx = n.x + n.size / 2;
      const ny = n.y + n.size / 2;
      return (Math.abs(nx - cx) + Math.abs(ny - cy)) / TS <= RADIUS_TL + 0.5;
    }).length;
  };
  const target = aliveMonsters.reduce((best, m) =>
    countNeighbors(m) > countNeighbors(best) ? m : best
  );
  const cx = target.x + target.size / 2;
  const cy = target.y + target.size / 2;

  const RADIUS    = RADIUS_TL;
  const TILE_SIZE = TS;
  const hits = [];

  aliveMonsters.forEach(m => {
    const mCx      = m.x + m.size / 2;
    const mCy      = m.y + m.size / 2;
    const distTiles = (Math.abs(mCx - cx) + Math.abs(mCy - cy)) / TILE_SIZE;
    if (distTiles > RADIUS + 0.5) return; // outside diamond

    // C3: instakill non-boss
    let dmg = Math.round(m.maxHp * sk.fireballDmgPct() * dmgMult());
    if (m.type === 'regular' && Math.random() < sk.fireballInstakillChance()) {
      dmg = m.hp;
    }
    m.takeDamage(dmg);
    const reward = m.alive ? null : processKill(m);
    hits.push({ m, dmg, killed: !m.alive, reward });
  });

  return { hits, cx, cy };
}

// ── Magic Missile ─────────────────────────────────────────────────────
/**
 * @param {Monster[]} aliveMonsters
 * @returns {{hits: Array, explosion: boolean}|null}
 */
export function tickMissile(aliveMonsters) {
  if (!sk.missileEnabled()) return null;
  const now = Date.now();
  if (now - _mmLastTime < sk.missileCooldown()) return null;
  if (aliveMonsters.length === 0) return null;

  _mmLastTime = now;

  // S4: ultimate explosion — wipe all non-bosses
  if (Math.random() < sk.ultimateExplosionChance()) {
    const hits = aliveMonsters
      .filter(m => m.type === 'regular')
      .map(m => {
        m.takeDamage(m.hp);
        return { m, dmg: m.maxHp, killed: true, reward: processKill(m) };
      });
    return { hits, explosion: true };
  }

  // Standard: fire at missileTargets() targets; S3 chance for 3 extras
  let targetCount = sk.missileTargets();
  if (Math.random() < sk.tripleMissileChance()) targetCount += 3;

  const pool = [...aliveMonsters];
  const hits = [];
  for (let i = 0; i < targetCount && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    const m   = pool.splice(idx, 1)[0];
    const dmg = Math.round(m.maxHp * sk.missileDmgPct() * dmgMult());
    m.takeDamage(dmg);
    const reward = m.alive ? null : processKill(m);
    hits.push({ m, dmg, killed: !m.alive, reward });
  }
  return { hits, explosion: false };
}

// ── Sudden Death ─────────────────────────────────────────────────────
/**
 * @param {Monster[]} aliveMonsters
 * @returns {{m, dmg, killed, reward}|null}
 */
export function tickSuddenDeath(aliveMonsters) {
  if (!sk.suddenDeathEnabled()) return null;
  const now = Date.now();
  if (now - _sdLastTime < sk.suddenDeathCooldown()) return null;

  const bosses = aliveMonsters.filter(m => m.type !== 'regular');
  if (bosses.length === 0) return null;

  _sdLastTime = now;

  const w   = getWeapon();
  const dmg = Math.round(
    (w.minDmg + Math.floor(Math.random() * (w.maxDmg - w.minDmg + 1)))
    * 5
    * sk.bossDmgBonus()
    * sk.bossDefReduction()
    * dmgMult(),
  );

  const m      = bosses[0];
  m.takeDamage(dmg);
  const reward = m.alive ? null : processKill(m);

  // S12: activate double-damage buff
  const buffDur = sk.doubleBuffDuration();
  if (buffDur > 0) {
    doubleDmgUntil = Date.now() + buffDur;
  }

  return { m, dmg, killed: !m.alive, reward };
}

// ── Offline replay ───────────────────────────────────────────────────
/** Force timestamp resets so all spells fire immediately on next tick (used after offline catch-up). */
export function resetSpellTimers() {
  _autoLastTime = 0;
  _fbLastTime   = 0;
  _mmLastTime   = 0;
  _sdLastTime   = 0;
}
