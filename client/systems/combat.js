import { ATTACK_COOLDOWN, WEAPON } from '../data/config.js';
import { player, gainExp, gainGold } from './player.js';

/**
 * Attempt to attack a monster.
 * Returns null if still on cooldown or monster is dead.
 * Returns { dmg, killed, reward } otherwise (reward is non-null on kill).
 */
export function tryAttack(monster) {
  const now = Date.now();
  if (now - player.lastAttackTime < ATTACK_COOLDOWN) return null;
  if (!monster.alive) return null;

  player.lastAttackTime = now;

  const dmg = WEAPON.minDmg + Math.floor(Math.random() * (WEAPON.maxDmg - WEAPON.minDmg + 1));
  monster.takeDamage(dmg);

  const result = { dmg, killed: !monster.alive, reward: null };

  if (result.killed) {
    const gold = monster.getGoldDrop();
    gainExp(monster.exp);
    gainGold(gold);
    result.reward = { exp: monster.exp, gold };
  }

  return result;
}
