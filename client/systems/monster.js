import { AREAS, BOARD_COLS, BOARD_ROWS, TILE_SIZE, RESPAWN_DELAY,
         BOSS_SPAWN_CHANCE, UBER_SPAWN_CHANCE } from '../data/config.js';
import { player } from './player.js';
import * as sk from './skills.js';
import { getEffectiveRespawnDelay } from './potions.js';

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export class Monster {
  // Tracks occupied tile keys ("tileX,tileY") to prevent spawning on top of each other
  static _occupiedTiles = new Set();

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

    // Bosses/ubers use larger edge padding; sprite size prevents edge overflow
    const pad       = type !== 'regular' ? 3 : 2;
    const sizeTiles = Math.ceil(this.size / TILE_SIZE);
    const maxTileX  = BOARD_COLS - pad - sizeTiles;
    const maxTileY  = BOARD_ROWS - pad - sizeTiles;

    // Release ALL tiles previously occupied by this monster before re-spawning
    if (this._occupiedKeys) {
      for (const k of this._occupiedKeys) Monster._occupiedTiles.delete(k);
    }

    // Try up to 15 positions to avoid overlap with any occupied tile
    let tx = pad, ty = pad;
    for (let attempt = 0; attempt < 15; attempt++) {
      tx = randInt(pad, Math.max(pad, maxTileX));
      ty = randInt(pad, Math.max(pad, maxTileY));
      let conflict = false;
      outer: for (let dx = 0; dx < sizeTiles; dx++) {
        for (let dy = 0; dy < sizeTiles; dy++) {
          if (Monster._occupiedTiles.has(`${tx + dx},${ty + dy}`)) { conflict = true; break outer; }
        }
      }
      if (!conflict) break;
    }
    this.tileX = tx;
    this.tileY = ty;
    this.x     = this.tileX * TILE_SIZE;
    this.y     = this.tileY * TILE_SIZE;

    // Register ALL tiles this monster footprint covers
    this._occupiedKeys = [];
    for (let dx = 0; dx < sizeTiles; dx++) {
      for (let dy = 0; dy < sizeTiles; dy++) {
        const k = `${tx + dx},${ty + dy}`;
        Monster._occupiedTiles.add(k);
        this._occupiedKeys.push(k);
      }
    }
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) {
      this.alive     = false;
      this.deathTime = Date.now();
      if (this._occupiedKeys) {
        for (const k of this._occupiedKeys) Monster._occupiedTiles.delete(k);
        this._occupiedKeys = [];
      }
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
        const uberChance = UBER_SPAWN_CHANCE + bonus.uber;
        const bossChance = BOSS_SPAWN_CHANCE + bonus.boss;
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
