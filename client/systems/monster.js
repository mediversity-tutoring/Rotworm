import { AREAS, BOARD_COLS, BOARD_ROWS, TILE_SIZE, RESPAWN_DELAY } from '../data/config.js';
import { player } from './player.js';
import * as sk from './skills.js';
import { getEffectiveRespawnDelay } from './potions.js';

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

const UBER_CHANCE = 0.01; // 1%  — checked first
const BOSS_CHANCE = 0.02; // 2%  — checked if uber roll failed

export class Monster {
  constructor() {
    this.alive     = false;
    this.deathTime = null;
    this.spawn('regular');
  }

  spawn(type = 'regular') {
    const area = AREAS[player.areaIndex];
    const base = area.monster;
    const mult = type === 'uber' ? 20 : type === 'boss' ? 10 : 1;

    this.type    = type;
    this.name    = type === 'uber' ? `Uber ${area.boss.name}`
                 : type === 'boss' ? area.boss.name
                 : base.name;
    this.sprite  = type !== 'regular' ? area.boss.sprite : base.sprite;
    this.maxHp   = base.maxHp * mult;
    this.hp      = this.maxHp;
    this.exp     = base.exp * mult;
    this.goldMin = base.goldMin * mult;
    this.goldMax = base.goldMax * mult;
    this.size    = type === 'uber' ? base.size * 2
                 : type === 'boss' ? Math.round(base.size * 5 / 3)
                 : base.size;
    this.alive   = true;

    // Bosses occupy 2 tiles — use slightly larger edge padding
    const pad  = type !== 'regular' ? 3 : 2;
    this.tileX = randInt(pad, BOARD_COLS - pad - 1);
    this.tileY = randInt(pad, BOARD_ROWS - pad - 1);
    this.x     = this.tileX * TILE_SIZE;
    this.y     = this.tileY * TILE_SIZE;
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) {
      this.alive     = false;
      this.deathTime = Date.now();
    }
  }

  /** Returns true when a fresh respawn just occurred.
   * @param {boolean} bossAlive - if true, boss/uber rolls are suppressed */
  checkRespawn(bossAlive = false) {
    if (!this.alive && Date.now() - this.deathTime >= getEffectiveRespawnDelay(RESPAWN_DELAY)) {
      let type = 'regular';
      if (this._forceUber) {
        // K10: forced uber boss next spawn
        type = 'uber';
        this._forceUber = false;
      } else if (!bossAlive) {
        const bonus      = sk.bossSpawnBonus();
        const uberChance = UBER_CHANCE + bonus.uber;
        const bossChance = BOSS_CHANCE + bonus.boss;
        const roll       = Math.random();
        type = roll < uberChance                   ? 'uber'
             : roll < uberChance + bossChance      ? 'boss'
             : 'regular';
      }
      this.spawn(type);
      return true;
    }
    return false;
  }

  getGoldDrop() {
    return randInt(this.goldMin, this.goldMax);
  }
}
