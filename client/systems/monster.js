import { AREAS, BOARD_COLS, BOARD_ROWS, TILE_SIZE, RESPAWN_DELAY } from '../data/config.js';
import { player } from './player.js';

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export class Monster {
  constructor() {
    this.alive     = false;
    this.deathTime = null;
    this.spawn();
  }

  spawn() {
    const d       = AREAS[player.areaIndex].monster;
    this.name     = d.name;
    this.maxHp    = d.maxHp;
    this.hp       = d.maxHp;
    this.exp      = d.exp;
    this.goldMin  = d.goldMin;
    this.goldMax  = d.goldMax;
    this.size     = d.size;
    this.sprite   = d.sprite;
    this.alive    = true;
    // Random tile, 2-tile padding from each edge
    this.tileX    = randInt(2, BOARD_COLS - 3);
    this.tileY    = randInt(2, BOARD_ROWS - 3);
    this.x        = this.tileX * TILE_SIZE;
    this.y        = this.tileY * TILE_SIZE;
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) {
      this.alive     = false;
      this.deathTime = Date.now();
    }
  }

  /** Returns true when a fresh respawn just occurred. */
  checkRespawn() {
    if (!this.alive && Date.now() - this.deathTime >= RESPAWN_DELAY) {
      this.spawn();
      return true;
    }
    return false;
  }

  getGoldDrop() {
    return randInt(this.goldMin, this.goldMax);
  }
}
