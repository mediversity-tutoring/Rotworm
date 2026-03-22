/**
 * Rotworm Killer 3.0 — Chest System
 *
 * Chests drop from killed monsters based on area + monster type.
 * Each chest requires 10 manual clicks to open (shown as a blue HP bar).
 * On opening, a loot item is rolled from a weighted table and applied.
 */

import { player, gainExp, gainGold, gainEssence, gainHellToken, addLootGoldReport, addLootExpReport } from './player.js';
import { CHEST_DROP_DATA, CHEST_LOOT_ITEMS, CHEST_ROLL_TABLES } from '../data/loot.js';
import { BOARD_W, BOARD_H, totalExpAt, expForLevel,
         EXP_GEM_FRACTION, LG_EXP_GEM_FRACTION, ULT_EXP_GEM_FRACTION } from '../data/config.js';

// ── Roll chest drop on kill ───────────────────────────────────────────────────
/**
 * @param {number} areaIndex   0-17
 * @param {string} monsterType 'regular'|'boss'|'uber'
 * @returns {string|null}  'small'|'treasure'|'exaltation'|'magnificent' or null
 */
export function rollChestDrop(areaIndex, monsterType) {
  const data = CHEST_DROP_DATA[areaIndex];
  if (!data || !data[1]) return null;
  const [baseChance, chestType] = data;
  const mult = monsterType === 'uber' ? 2.0 : monsterType === 'boss' ? 1.25 : 1.0;
  if (Math.random() >= baseChance * mult) return null;
  return chestType;
}

// ── Roll loot item for an opened chest ───────────────────────────────────────
/**
 * @param {string} chestType  'small'|'treasure'|'exaltation'|'magnificent'
 * @returns {object}  item from CHEST_LOOT_ITEMS
 */
export function rollChestLoot(chestType) {
  const table = CHEST_ROLL_TABLES[chestType];
  const r     = Math.random() * 100;
  for (let i = 0; i < table.length; i++) {
    if (r < table[i]) return CHEST_LOOT_ITEMS[i];
  }
  return CHEST_LOOT_ITEMS[CHEST_LOOT_ITEMS.length - 2]; // fallback: yellow essence
}

// ── Apply loot effect ─────────────────────────────────────────────────────────
/**
 * Apply the loot effect for a given item id.
 * Some rune effects (LMM, HMM, explosion) need board-level access,
 * so this function returns an action descriptor instead of applying directly.
 *
 * @param {string} lootId
 * @returns {{ rune: string, count: number }|null}  action descriptor, or null if handled
 */
export function applyChestLoot(lootId) {
  switch (lootId) {
    case 'exp_gem':  { const e = Math.max(50, Math.round(expForLevel(player.level) * EXP_GEM_FRACTION));     gainExp(e);   addLootExpReport(e);  return null; }
    case 'gold_pouch': { const g = 100  * player.level; gainGold(g);  addLootGoldReport(g); return null; }
    case 'lg_exp':   { const e = Math.max(50, Math.round(expForLevel(player.level) * LG_EXP_GEM_FRACTION));    gainExp(e);   addLootExpReport(e);  return null; }
    case 'lg_gold':  { const g = 500  * player.level; gainGold(g);  addLootGoldReport(g); return null; }
    case 'ult_exp':  { const e = Math.max(50, Math.round(expForLevel(player.level) * ULT_EXP_GEM_FRACTION));   gainExp(e);   addLootExpReport(e);  return null; }
    case 'ult_gold': { const g = 1000 * player.level; gainGold(g); addLootGoldReport(g); return null; }
    case 'lmm':        return { rune: 'lmm',       count: 1 };
    case 'hmm1':       return { rune: 'hmm',       count: 1 };
    case 'hmm3':       return { rune: 'hmm',       count: 3 };
    case 'hmm':        return { rune: 'hmm',       count: 1 };
    case 'sd1':        return { rune: 'sd', count: 1 };
    case 'sd3':        return { rune: 'sd', count: 3 };
    case 'sd':         return { rune: 'sd', count: 1 };
    case 'ult_expl':          return { rune: 'explosion', count: 1 };
    case 'ultimate_gold_pouch': { const g = 1000 * player.level; gainGold(g); addLootGoldReport(g); return null; }
    case 'ultimate_exp_gem':    { const e = Math.max(50, Math.round(expForLevel(player.level) * ULT_EXP_GEM_FRACTION)); gainExp(e); addLootExpReport(e); return null; }
    case 'ess_green5': for (let i = 0; i < 5; i++) gainEssence('green');  return null;
    case 'ess_blue5':  for (let i = 0; i < 5; i++) gainEssence('blue');   return null;
    case 'ess_red5':   for (let i = 0; i < 5; i++) gainEssence('red');    return null;
    case 'ess_yel3':   for (let i = 0; i < 3; i++) gainEssence('yellow'); return null;
    case 'hell_token': gainHellToken();                                          return null;
    default:           return null;
  }
}

// ── Chest entity (lives on the board) ────────────────────────────────────────
const CHEST_COLORS = {
  small:       { border: '#c8901a', glow: '#c8901a' },
  treasure:    { border: '#ffd700', glow: '#ffd700' },
  exaltation:  { border: '#cc44ff', glow: '#cc44ff' },
  magnificent: { border: '#ff3333', glow: '#ff3333' },
};

const CHEST_SPRITES = {
  small:       'sprites/loot/small_chest.gif',
  treasure:    'sprites/loot/treasure_chest.gif',
  exaltation:  'sprites/loot/exaltation_chest.gif',
  magnificent: 'sprites/loot/magnificent_trunk.gif',
};

const CHEST_SIZE = 48;
const CHEST_HP   = 10;

export class Chest {
  /**
   * @param {string} type       'small'|'treasure'|'exaltation'|'magnificent'
   * @param {number} spawnX     pixel x (from killed monster)
   * @param {number} spawnY     pixel y
   */
  constructor(type, spawnX, spawnY) {
    this.type = type;
    this.hp   = CHEST_HP;
    // Place near the monster but clamped to board edges
    this.x = Math.max(4, Math.min(BOARD_W - CHEST_SIZE - 4, spawnX - CHEST_SIZE / 2));
    this.y = Math.max(4, Math.min(BOARD_H - CHEST_SIZE - 20, spawnY - CHEST_SIZE / 2));
  }

  get alive() { return this.hp > 0; }

  click() {
    if (this.hp <= 0) return false;
    this.hp -= 1;
    return true;
  }

  buildEl() {
    const c       = CHEST_COLORS[this.type];
    const wrap    = document.createElement('div');
    wrap.className = 'chest-wrap';
    wrap.style.cssText = [
      `left:${this.x}px`,
      `top:${this.y}px`,
      `width:${CHEST_SIZE}px`,
      `border:2px solid ${c.border}`,
      `box-shadow:0 0 8px ${c.glow}66`,
    ].join(';');

    const icon    = document.createElement('img');
    icon.className = 'chest-icon';
    icon.src       = CHEST_SPRITES[this.type];
    icon.draggable = false;

    const hpOuter = document.createElement('div');
    hpOuter.className = 'chest-hp-outer';
    const hpInner = document.createElement('div');
    hpInner.className = 'chest-hp-inner';
    hpOuter.appendChild(hpInner);

    wrap.appendChild(icon);
    wrap.appendChild(hpOuter);

    this._wrap    = wrap;
    this._hpInner = hpInner;
    this._updateHp();
    return wrap;
  }

  updateEl() {
    this._updateHp();
  }

  _updateHp() {
    if (this._hpInner) {
      this._hpInner.style.width = `${(this.hp / CHEST_HP) * 100}%`;
    }
  }

  removeEl() {
    this._wrap?.remove();
    this._wrap    = null;
    this._hpInner = null;
  }
}
