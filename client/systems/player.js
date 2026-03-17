import { WEAPON } from '../data/config.js';

export const player = {
  gold:          0,
  exp:           0,
  level:         1,
  expToNext:     100,
  weapon:        { ...WEAPON },
  lastAttackTime: 0,
};

export function gainExp(amount) {
  player.exp += amount;
  while (player.exp >= player.expToNext) {
    player.exp      -= player.expToNext;
    player.level    += 1;
    player.expToNext = player.level * 100;
  }
}

export function gainGold(amount) {
  player.gold += amount;
}
