/**
 * Rotworm Killer 3.0 — Minotaur Archer
 * A companion entity that walks across the board and fires bolts at monsters.
 */

import { getWeapon, gainGold, gainExp, gainEssence, gainCore, recordKill, player } from './player.js';
import * as sk from './skills.js';
import { rollEssenceDrop, rollCoreDrop } from '../data/loot.js';

const SPRITE_NORMAL   = 'sprites/monsters/minotaur_archer.gif';
const SPRITE_UPGRADED = 'sprites/monsters/Minotaur_Hunter.gif';
const WALK_HALF_MS    = 3000;  // ms to walk from one side to the other
const ARCHER_SIZE     = 40;

let _el       = null;   // HTMLElement for archer
let _lastAtk  = 0;      // timestamp of last attack
let _lastMove = 0;      // timestamp of last direction flip
let _dir      = 1;      // 1 = walking right, -1 = walking left
let _boardW   = 512;    // board pixel width (set in initArcher)

export function initArcher(board) {
  if (_el) return;
  _boardW = board.offsetWidth || 512;

  _el = document.createElement('div');
  _el.id = 'archer-entity';
  _el.style.cssText = [
    'position:absolute',
    'bottom:8px',
    'left:0px',
    `width:${ARCHER_SIZE}px`,
    `height:${ARCHER_SIZE}px`,
    `transition:left ${WALK_HALF_MS}ms linear`,
    'pointer-events:none',
    'z-index:5',
    'display:none',
  ].join(';');

  const img    = document.createElement('img');
  img.id       = 'archer-sprite';
  img.style.cssText = `width:${ARCHER_SIZE}px;height:${ARCHER_SIZE}px;`;
  _el.appendChild(img);
  board.appendChild(_el);
}

/**
 * Called once per game loop frame.
 * @param {number}    now           current timestamp
 * @param {Monster[]} aliveMonsters
 * @returns {Array<{m,dmg,killed,reward,hellToken}>|null}
 */
export function tickArcher(now, aliveMonsters) {
  if (!sk.archerEnabled()) {
    if (_el) _el.style.display = 'none';
    return null;
  }
  if (!_el) return null;

  _el.style.display = '';

  const img = document.getElementById('archer-sprite');
  if (img) img.src = sk.archerMaxSprite() ? SPRITE_UPGRADED : SPRITE_NORMAL;

  // Move: flip direction every WALK_HALF_MS and slide to opposite side
  if (now - _lastMove > WALK_HALF_MS) {
    _lastMove = now;
    _dir      = _dir === 1 ? -1 : 1;
    _el.style.left = `${_dir === 1 ? 0 : _boardW - ARCHER_SIZE}px`;
  }

  // Attack cooldown
  const cd = sk.archerCooldown();
  if (now - _lastAtk < cd)       return null;
  if (aliveMonsters.length === 0) return null;

  _lastAtk = now;

  const w      = getWeapon();
  const dmgPct = sk.archerDmgPct();
  const base   = w.minDmg + Math.floor(Math.random() * (w.maxDmg - w.minDmg + 1));
  const dmg    = Math.max(1, Math.round(base * dmgPct));

  // Target: prefer bosses; otherwise random
  const bosses = aliveMonsters.filter(m => m.type !== 'regular');
  const target = bosses.length > 0
    ? bosses[Math.floor(Math.random() * bosses.length)]
    : aliveMonsters[Math.floor(Math.random() * aliveMonsters.length)];

  target.takeDamage(dmg);

  let reward    = null;
  let hellToken = false;

  if (!target.alive) {
    const mult    = sk.materialDropMult();
    const gold    = Math.round(target.getGoldDrop() * sk.goldMult());
    const exp     = Math.round(target.exp * sk.expMult());
    const essence = rollEssenceDrop(player.areaIndex, target.type, mult);
    const core    = rollCoreDrop(target.type, mult);
    gainGold(gold);
    gainExp(exp);
    gainEssence(essence);
    if (core) gainCore(core);
    recordKill();

    // Hell Token drop (skill 18) on boss/uber kill
    if (sk.hellTokenDropEnabled() && target.type !== 'regular') {
      const chances = sk.hellTokenDropChances();
      const ch      = target.type === 'uber' ? chances.uber : chances.boss;
      if (Math.random() < ch) {
        player.hellTokens  = (player.hellTokens ?? 0) + 1;
        hellToken = true;
      }
    }

    reward = { gold, exp, essence, core };
  }

  return [{ m: target, dmg, killed: !target.alive, reward, hellToken }];
}

export function getArcherFrac() {
  const cd = sk.archerCooldown();
  return cd === Infinity ? 0 : Math.min(1, (Date.now() - _lastAtk) / cd);
}

export function getArcherLastAttack() { return _lastAtk; }
