/**
 * Rotworm Killer 3.0 — Minotaur Archer
 * A stationary companion that stands at the bottom-left and fires bolts at monsters.
 */

import { getWeapon, gainGold, gainExp, gainEssence, gainCore, recordKill, player, gainBossKill, gainUberKill } from './player.js';
import * as sk from './skills.js';
import { rollEssenceDrop, rollCoreDrop } from '../data/loot.js';
import { rollChestDrop } from './chests.js';
import { getFlatDmgBonus } from './forge.js';

const SPRITE_NORMAL   = 'sprites/monsters/minotaur_archer.gif';
const SPRITE_UPGRADED = 'sprites/monsters/Minotaur_Hunter.gif';
const ARCHER_SIZE     = 80;
const ARCHER_X        = 20;   // fixed left offset on the board (px)
const ARCHER_BOTTOM   = 8;    // fixed bottom offset on the board (px)

let _el            = null;   // HTMLElement for archer
let _lastAtk       = 0;      // timestamp of last attack
let _lockedTarget  = null;   // monster we're currently focused on

let _currentSprite = null;  // track which sprite is loaded

export function initArcher(board) {
  if (_el) return;

  _el = document.createElement('div');
  _el.id = 'archer-entity';
  _el.style.cssText = [
    'position:absolute',
    `bottom:${ARCHER_BOTTOM}px`,
    `left:${ARCHER_X}px`,
    `width:${ARCHER_SIZE}px`,
    `height:${ARCHER_SIZE}px`,
    'pointer-events:none',
    'z-index:5',
    'display:none',
  ].join(';');

  const img    = document.createElement('img');
  img.id        = 'archer-sprite';
  img.draggable = false;
  img.style.cssText = `width:${ARCHER_SIZE}px;height:${ARCHER_SIZE}px;pointer-events:none;user-select:none;-webkit-user-drag:none;`;
  _el.appendChild(img);
  board.appendChild(_el);
}

/** Fires a visual bolt from the archer to a target board-coordinate. */
function _spawnBolt(targetX, targetY) {
  const board  = _el.parentElement;
  if (!board) return;
  const boardH = board.offsetHeight || 512;

  const ax = ARCHER_X + ARCHER_SIZE / 2;
  const ay = boardH - ARCHER_BOTTOM - ARCHER_SIZE / 2;

  const dx    = targetX - ax;
  const dy    = targetY - ay;
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;

  const bolt = document.createElement('div');
  bolt.className = 'archer-bolt';
  bolt.style.cssText = [
    'position:absolute',
    `left:${ax - 8}px`,
    `top:${ay - 1}px`,
    'pointer-events:none',
    'z-index:6',
    `transform:rotate(${angle}deg)`,
    'transform-origin:left center',
  ].join(';');
  board.appendChild(bolt);

  requestAnimationFrame(() => {
    bolt.style.transition = 'left 0.2s linear, top 0.2s linear';
    bolt.style.left = `${targetX - 8}px`;
    bolt.style.top  = `${targetY - 1}px`;
  });

  setTimeout(() => bolt.remove(), 350);
}

/**
 * Called once per game loop frame.
 * @param {number}    now           current timestamp
 * @param {Monster[]} aliveMonsters
 * @returns {Array<{m,dmg,killed,reward,hellToken}>|null}
 */
export function tickArcher(now, aliveMonsters) {
  if (!_el) return null;

  // Archer is always active (archerEnabled is always true)
  _el.style.display = '';

  const img = document.getElementById('archer-sprite');
  if (img) {
    const wantedSprite = sk.archerMaxSprite() ? SPRITE_UPGRADED : SPRITE_NORMAL;
    if (wantedSprite !== _currentSprite) {
      _currentSprite = wantedSprite;
      img.src = '';
      img.src = wantedSprite + '?r=' + Date.now();
    }
  }

  const cd = sk.archerCooldown();
  if (now - _lastAtk < cd)       return null;
  if (aliveMonsters.length === 0) return null;

  _lastAtk = now;

  // Target priority: uber boss > boss > regular
  const ubers  = aliveMonsters.filter(m => m.type === 'uber');
  const bosses = aliveMonsters.filter(m => m.type === 'boss');
  if (ubers.length > 0 && (!_lockedTarget || _lockedTarget.type !== 'uber')) {
    _lockedTarget = ubers[Math.floor(Math.random() * ubers.length)];
  } else if (bosses.length > 0 && (!_lockedTarget || _lockedTarget.type === 'regular')) {
    _lockedTarget = bosses[Math.floor(Math.random() * bosses.length)];
  }
  if (!_lockedTarget || !_lockedTarget.alive || !aliveMonsters.includes(_lockedTarget)) {
    _lockedTarget = aliveMonsters[Math.floor(Math.random() * aliveMonsters.length)];
  }

  const w      = getWeapon();
  const dmgPct = sk.archerDmgPct();
  const { minBonus: _fMin, maxBonus: _fMax } = getFlatDmgBonus();

  // Helper: roll one archer shot on a monster and return the hit result
  const _rollHit = (m) => {
    const base     = (w.minDmg + _fMin) + Math.floor(Math.random() * ((w.maxDmg + _fMax) - (w.minDmg + _fMin) + 1));
    const isCrit   = Math.random() < sk.archerCritChance();
    const critMult = isCrit ? sk.archerCritDmgMult() : 1;
    const dmg      = Math.max(1, Math.round(base * dmgPct * critMult));
    _spawnBolt(m.x + m.size / 2, m.y + m.size / 2);
    m.takeDamage(dmg);

    let reward    = null;
    let hellToken = false;
    if (!m.alive) {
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
      if (m.type === 'uber')      gainUberKill();
      else if (m.type === 'boss') gainBossKill();

      if (sk.hellTokenDropEnabled() && m.type !== 'regular') {
        const chances = sk.hellTokenDropChances();
        const ch = m.type === 'uber' ? chances.uber : chances.boss;
        if (Math.random() < ch) {
          player.hellTokens = (player.hellTokens ?? 0) + 1;
          hellToken = true;
        }
      }

      let forgeMaterial = null;
      if (m.type !== 'regular') {
        const matChance = m.type === 'uber' ? 0.05 : 0.03;
        if (Math.random() < matChance) {
          const roll = Math.random();
          if (roll < 1 / 3)      { player.ironOre     = (player.ironOre     || 0) + 1; forgeMaterial = 'ironOre'; }
          else if (roll < 2 / 3) { player.soulOrb     = (player.soulOrb     || 0) + 1; forgeMaterial = 'soulOrb'; }
          else                   { player.magicSulphur = (player.magicSulphur || 0) + 1; forgeMaterial = 'magicSulphur'; }
        }
      }
      const chest = rollChestDrop(player.areaIndex, m.type);
      reward = { gold, exp, essence, core, chest, forgeMaterial };
    }
    return { m, dmg, killed: !m.alive, reward, hellToken };
  };

  const results = [];
  const target  = _lockedTarget;
  results.push(_rollHit(target));

  // S4 Dual Crossbow: chance to hit a second random alive target
  const aliveOthers = aliveMonsters.filter(m => m !== target && m.alive);
  if (aliveOthers.length > 0 && Math.random() < sk.archerDualChance()) {
    const second = aliveOthers[Math.floor(Math.random() * aliveOthers.length)];
    results.push(_rollHit(second));

    // S6 Triple Bolt Crossbow: chance to hit a third random alive target
    const aliveThird = aliveOthers.filter(m => m !== second && m.alive);
    if (aliveThird.length > 0 && Math.random() < sk.archerTripleChance()) {
      results.push(_rollHit(aliveThird[Math.floor(Math.random() * aliveThird.length)]));
    }
  }

  // S5 Rain of Bolts: chance to deal % max HP damage to ALL non-boss monsters
  if (sk.archerRainChance() > 0 && Math.random() < sk.archerRainChance()) {
    const rainPct   = sk.archerRainHpPct();
    const nonBosses = aliveMonsters.filter(m => m.type === 'regular' && m.alive);
    for (const m of nonBosses) {
      const rainDmg = Math.max(1, Math.round(m.maxHp * rainPct));
      m.takeDamage(rainDmg);
      let reward    = null;
      let hellToken = false;
      if (!m.alive) {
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
        const chest = rollChestDrop(player.areaIndex, m.type);
        reward = { gold, exp, essence, core, chest, forgeMaterial: null };
      }
      results.push({ m, dmg: rainDmg, killed: !m.alive, reward, hellToken });
    }
  }

  return results.length > 0 ? results : null;
}

export function getArcherFrac() {
  const cd = sk.archerCooldown();
  return cd === Infinity ? 0 : Math.min(1, (Date.now() - _lastAtk) / cd);
}

export function getArcherLastAttack() { return _lastAtk; }

/** Consume the archer's attack slot (sets timer) without attacking any monster. */
export function consumeArcherAttack(now) { _lastAtk = now; }
