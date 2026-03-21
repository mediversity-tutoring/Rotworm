/**
 * Rotworm Killer 3.0 â€” Combat System v2
 * Manual click attacks using new skills 1â€“6.
 * All old K/A skill references removed.
 */

import { player, gainExp, gainGold, gainEssence, gainCore, getWeapon, recordKill, recordClick, gainBossKill, gainUberKill } from './player.js';
import * as sk from './skills.js';
import { isDoubleDmgActive } from './spells.js';
import { rollEssenceDrop, rollCoreDrop } from '../data/loot.js';
import { rollChestDrop } from './chests.js';

/**
 * Handle a manual click on a monster.
 * @param {Monster}   monster      Clicked monster.
 * @param {Monster[]} allMonsters  All currently active monsters (for skill effects).
 * @returns {{ dmg, killed, reward, extras, deadlyPrecision, hellToken }|null}
 */
export function tryAttack(monster, allMonsters = []) {
  const now = Date.now();
  if (now - player.lastAttackTime < sk.manualAttackCooldown()) return null;
  if (!monster.alive) return null;

  player.lastAttackTime = now;
  recordClick();

  const w    = getWeapon();
  const dbl  = isDoubleDmgActive() ? 1.5 : 1;  // Deadly Precision boost

  // â”€â”€ Base damage (skills 2 & 5) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let baseDmg = w.minDmg + Math.floor(Math.random() * (w.maxDmg - w.minDmg + 1));
  baseDmg = Math.round(baseDmg * sk.clickDmgMult() * (1 + sk.growingRageBonus()) * dbl);

  monster.takeDamage(baseDmg);

  const killed   = !monster.alive;
  let   reward   = null;
  let   deadlyPrecision = false;
  let   hellToken       = false;

  if (killed) {
    reward = _killReward(monster);
    hellToken = reward._hellToken;
    delete reward._hellToken;

    // Skill 4 â€” Deadly Precision: on boss kill, chance to activate DMG boost
    if (monster.type !== 'regular' && Math.random() < sk.deadlyPrecisionChance()) {
      player.deadlyPrecisionUntil = Date.now() + sk.deadlyPrecisionDuration();
      deadlyPrecision = true;
    }
  }

  // â”€â”€ Skill 3 â€” Front Sweep: chance to hit 1 extra monster â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const extras     = [];
  const liveOthers = allMonsters.filter(m => m !== monster && m.alive);

  if (liveOthers.length > 0 && Math.random() < sk.frontSweepChance()) {
    const em   = liveOthers[Math.floor(Math.random() * liveOthers.length)];
    const eDmg = Math.max(1, baseDmg);  // full damage â€” Front Sweep
    em.takeDamage(eDmg);
    let eReward = null;
    let eHellToken = false;
    if (!em.alive) {
      eReward    = _killReward(em);
      eHellToken = eReward._hellToken;
      delete eReward._hellToken;
    }
    extras.push({ monster: em, dmg: eDmg, killed: !em.alive, reward: eReward, hellToken: eHellToken });
  }

  // â”€â”€ Skill 6 â€” Groundshaker: chance to deal full DMG to ALL non-bosses â”€
  const groundshakeHits = [];
  if (Math.random() < sk.groundshakerChance()) {
    const usedSet = new Set([monster, ...extras.map(e => e.monster)]);
    allMonsters
      .filter(m => !usedSet.has(m) && m.alive && m.type === 'regular')
      .forEach(m => {
        const gDmg = Math.max(1, baseDmg);  // full damage
        m.takeDamage(gDmg);
        let gReward = null;
        let gHellToken = false;
        if (!m.alive) {
          gReward    = _killReward(m);
          gHellToken = gReward._hellToken;
          delete gReward._hellToken;
        }
        groundshakeHits.push({ monster: m, dmg: gDmg, killed: !m.alive, reward: gReward, hellToken: gHellToken, groundshake: true });
      });
  }

  return { dmg: baseDmg, killed, reward, extras: [...extras, ...groundshakeHits], deadlyPrecision, hellToken };
}

/**
 * Exported reward processor for rune-based instakills (LMM, HMM, explosion, passive SD).
 * Identical to _killReward — call AFTER takeDamage(m.hp) confirms the kill.
 * Returns { gold, exp, essence, core, chest, hellToken }.
 */
export function processKillReward(m) {
  const r = _killReward(m);
  const hellToken = r._hellToken;
  delete r._hellToken;
  return { ...r, hellToken };
}

/**
 * Instakill a monster (for Sudden Death rune) and collect full rewards.
 * Returns the reward object (chest, gold, exp, etc.) or null if already dead.
 */
export function applySuddenDeath(m) {
  if (!m.alive) return null;
  m.takeDamage(m.hp);
  if (m.alive) return null; // shouldn't happen but guard
  const reward = _killReward(m);
  const hellToken = reward._hellToken;
  delete reward._hellToken;
  return { ...reward, hellToken };
}

/**
 * Compute kill reward for a monster.
 * Returns the reward object with an internal `_hellToken` flag.
 */
function _killReward(m) {
  const mult    = sk.materialDropMult();
  const gold    = Math.round(m.getGoldDrop() * sk.goldMult());
  const exp     = Math.round(m.exp * sk.expMult());
  const essence = rollEssenceDrop(player.areaIndex, m.type, mult);
  const core    = rollCoreDrop(m.type, mult);
  const chest   = rollChestDrop(player.areaIndex, m.type);
  gainGold(gold);
  gainExp(exp);
  gainEssence(essence);
  if (core) gainCore(core);
  recordKill();
  if (m.type === 'uber')       gainUberKill();
  else if (m.type === 'boss')  gainBossKill();

  // Hell Token drop (skill 18) on boss/uber kill
  let _hellToken = false;
  if (sk.hellTokenDropEnabled() && m.type !== 'regular') {
    const chances = sk.hellTokenDropChances();
    const ch      = m.type === 'uber' ? chances.uber : chances.boss;
    if (Math.random() < ch) {
      player.hellTokens  = (player.hellTokens ?? 0) + 1;
      _hellToken = true;
    }
  }

  return { gold, exp, essence, core, chest, _hellToken };
}


/**
 * Attempt a manual click attack on a monster.
 *
 * @param {Monster}   monster      Primary click target.
 * @param {Monster[]} allMonsters  All active monsters (for K7/K8/K3 splash).
 * @returns {{dmg, killed, reward, extras, purge, forcedUber}|null}
 */
