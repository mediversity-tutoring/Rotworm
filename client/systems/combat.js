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
import { getFlatDmgBonus } from './forge.js';
import { FORGE_MAT_BOSS_CHANCE, FORGE_MAT_UBER_CHANCE } from '../data/config.js';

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

  const w   = getWeapon();
  // Blood Rage (S11) boost via isDoubleDmgActive
  const dbl = isDoubleDmgActive() ? (1 + sk.bloodRageDmgBonus()) : 1;

  const { minBonus: _fMin, maxBonus: _fMax } = getFlatDmgBonus();
  const baseDmg = Math.round(
    ((w.minDmg + _fMin) + Math.floor(Math.random() * ((w.maxDmg + _fMax) - (w.minDmg + _fMin) + 1)))
    * sk.clickDmgMult() * dbl
  );

  monster.takeDamage(baseDmg);

  const killed = !monster.alive;
  let   reward    = null;
  let   hellToken = false;

  if (killed) {
    reward    = _killReward(monster);
    hellToken = reward._hellToken;
    delete reward._hellToken;
    const forgeMat = reward._forgeMaterial;
    delete reward._forgeMaterial;
    reward.forgeMaterial = forgeMat;
  }

  return { dmg: baseDmg, killed, reward, extras: [], deadlyPrecision: false, hellToken };
}

/**
 * Exported reward processor for rune-based instakills (LMM, HMM, explosion, passive SD).
 * Identical to _killReward — call AFTER takeDamage(m.hp) confirms the kill.
 * Returns { gold, exp, essence, core, chest, hellToken, forgeMaterial }.
 */
export function processKillReward(m) {
  const r = _killReward(m);
  const hellToken     = r._hellToken;
  const forgeMaterial = r._forgeMaterial;
  delete r._hellToken;
  delete r._forgeMaterial;
  return { ...r, hellToken, forgeMaterial };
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
  const hellToken     = reward._hellToken;
  const forgeMaterial = reward._forgeMaterial;
  delete reward._hellToken;
  delete reward._forgeMaterial;
  return { ...reward, hellToken, forgeMaterial };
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

  // Forge material drop (boss/uber only, 3%/5% chance, equal chance per type)
  let _forgeMaterial = null;
  if (m.type !== 'regular') {
    const matChance = m.type === 'uber' ? FORGE_MAT_UBER_CHANCE : FORGE_MAT_BOSS_CHANCE;
    if (Math.random() < matChance * mult) {
      const roll = Math.random();
      if (roll < 1 / 3) {
        player.ironOre = (player.ironOre || 0) + 1;
        _forgeMaterial = 'ironOre';
      } else if (roll < 2 / 3) {
        player.soulOrb = (player.soulOrb || 0) + 1;
        _forgeMaterial = 'soulOrb';
      } else {
        player.magicSulphur = (player.magicSulphur || 0) + 1;
        _forgeMaterial = 'magicSulphur';
      }
    }
  }

  return { gold, exp, essence, core, chest, _hellToken, _forgeMaterial };
}


/**
 * Attempt a manual click attack on a monster.
 *
 * @param {Monster}   monster      Primary click target.
 * @param {Monster[]} allMonsters  All active monsters (for K7/K8/K3 splash).
 * @returns {{dmg, killed, reward, extras, purge, forcedUber}|null}
 */
