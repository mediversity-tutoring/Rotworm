import { player, gainExp, gainGold, gainEssence, gainCore, getWeapon, recordKill, recordClick } from './player.js';
import * as sk from './skills.js';
import { isDoubleDmgActive } from './spells.js';
import { rollEssenceDrop, rollCoreDrop } from '../data/loot.js';
import { activatePotion } from './potions.js';
import { CRAFTING_RECIPES } from '../data/crafting.js';

/**
 * Attempt a manual click attack on a monster.
 *
 * @param {Monster}   monster      Primary click target.
 * @param {Monster[]} allMonsters  All active monsters (for K7/K8/K3 splash).
 * @returns {{dmg, killed, reward, extras, purge, forcedUber}|null}
 */
export function tryAttack(monster, allMonsters = []) {
  const now = Date.now();
  if (now - player.lastAttackTime < sk.manualAttackCooldown()) return null;
  if (!monster.alive) return null;

  player.lastAttackTime = now;
  recordClick();

  const w    = getWeapon();
  const dbl  = isDoubleDmgActive() ? 2 : 1;

  // ── Base damage with K1 + K2 + K12 momentum + double-buff ────────
  let baseDmg = w.minDmg + Math.floor(Math.random() * (w.maxDmg - w.minDmg + 1));
  baseDmg = Math.round(baseDmg * sk.clickDmgMult() * (1 + player.momentumMult) * dbl);
  baseDmg += Math.floor(monster.maxHp * sk.clickMaxHpBonus());

  // Boss damage multipliers (S9, S10)
  if (monster.type !== 'regular') {
    baseDmg = Math.round(baseDmg * sk.bossDmgBonus() * sk.bossDefReduction());
  }

  // K9: instakill boss on click
  if (monster.type !== 'regular' && Math.random() < sk.decapChance()) {
    baseDmg = monster.hp;
  }

  // K4: double-strike
  if (Math.random() < sk.doubleStrikeChance()) baseDmg *= 2;

  monster.takeDamage(baseDmg);

  const killed   = !monster.alive;
  let   reward   = null;
  let   forcedUber = false;
  let   purge    = [];

  if (killed) {
    reward = _killReward(monster);

    // K6: adrenaline reset on kill
    if (Math.random() < sk.adrenalineResetChance()) player.lastAttackTime = 0;

    // K10: force uber boss on next respawn
    if (monster.type !== 'uber' && Math.random() < sk.forcedUberChance()) {
      monster._forceUber = true;
      forcedUber = true;
    }

    // K11: battlefield purge on boss kill
    if (monster.type !== 'regular' && Math.random() < sk.battlefieldPurgeChance()) {
      purge = allMonsters
        .filter(m => m !== monster && m.alive && m.type === 'regular')
        .map(m => { m.takeDamage(m.hp); return { monster: m, reward: _killReward(m) }; });
    }
  }

  // K12: momentum accumulator
  player.momentumMult += sk.momentumDmgPerClick();

  // ── Splash hits (K7 / K8) ────────────────────────────────────────
  const extras = [];
  const liveOthers = allMonsters.filter(m => m !== monster && m.alive);

  if (liveOthers.length > 0) {
    // K7: +1 extra target at 70% damage
    if (Math.random() < sk.sweptExtraChance()) {
      const em  = liveOthers[Math.floor(Math.random() * liveOthers.length)];
      const eDmg = Math.max(1, Math.floor(baseDmg * 0.7));
      em.takeDamage(eDmg);
      extras.push({ monster: em, dmg: eDmg, killed: !em.alive, reward: em.alive ? null : _killReward(em) });
    }

    // K8: +2 additional targets at 50% damage
    if (Math.random() < sk.whirlwindDoubleChance()) {
      const usedInExtras = new Set(extras.map(e => e.monster));
      const pool2  = liveOthers.filter(m => !usedInExtras.has(m) && m.alive).slice(0, 2);
      pool2.forEach(m => {
        const mDmg = Math.max(1, Math.floor(baseDmg * 0.5));
        m.takeDamage(mDmg);
        extras.push({ monster: m, dmg: mDmg, killed: !m.alive, reward: m.alive ? null : _killReward(m) });
      });
    }
  }

  // K3: AoE cleave — %maxHp damage to all non-boss alive monsters
  if (sk.clickAoEPct() > 0) {
    const usedSet = new Set([monster, ...extras.map(e => e.monster)]);
    allMonsters
      .filter(m => !usedSet.has(m) && m.alive && m.type === 'regular')
      .forEach(m => {
        const cDmg = Math.max(1, Math.floor(m.maxHp * sk.clickAoEPct()));
        m.takeDamage(cDmg);
        extras.push({ monster: m, dmg: cDmg, killed: !m.alive, reward: m.alive ? null : _killReward(m) });
      });
  }

  return { dmg: baseDmg, killed, reward, extras, purge, forcedUber };
}

function _killReward(m) {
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

  return { gold, exp, essence, core, alchemistPotion };
}
