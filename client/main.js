/**
 * Rotworm Killer 3.0 — Client Entry Point
 */

import { BOARD_W, BOARD_H } from './data/config.js';
import { Monster }           from './systems/monster.js';
import { tryAttack }         from './systems/combat.js';
import { buildHud, refreshHud } from './ui/hud.js';

// ── Board sizing ──────────────────────────────────────────────
const board = document.getElementById('game-board');
board.style.width  = `${BOARD_W}px`;
board.style.height = `${BOARD_H}px`;

// ── HUD ───────────────────────────────────────────────────────
buildHud();

// ── Monster ───────────────────────────────────────────────────
const monster = new Monster();

// Monster DOM: wrapper → hp bar + name label + sprite image
const monsterWrap = document.createElement('div');
monsterWrap.className = 'monster-wrap';

const hpBarOuter = document.createElement('div');
hpBarOuter.className = 'hp-bar-outer';
const hpBarInner = document.createElement('div');
hpBarInner.className = 'hp-bar-inner';
hpBarOuter.appendChild(hpBarInner);

const nameLabel = document.createElement('div');
nameLabel.className   = 'monster-name';
nameLabel.textContent = monster.name;

const monsterImg = document.createElement('img');
monsterImg.className = 'monster-sprite';
monsterImg.src       = monster.sprite;
monsterImg.alt       = monster.name;

monsterWrap.appendChild(nameLabel);
monsterWrap.appendChild(hpBarOuter);
monsterWrap.appendChild(monsterImg);
board.appendChild(monsterWrap);

// ── Attack click ──────────────────────────────────────────────
monsterImg.addEventListener('click', () => {
  const result = tryAttack(monster);
  if (!result) return;

  spawnFloater(monster.x + monster.size / 2, monster.y - 4, `-${result.dmg}`, 'var(--dmg-color)');

  if (result.reward) {
    spawnFloater(monster.x + monster.size / 2, monster.y - 18, `+${result.reward.exp} exp`, 'var(--exp-color)');
    spawnFloater(monster.x + monster.size / 2, monster.y - 32, `+${result.reward.gold} gp`,  'var(--gold-color)');
  }
});

// Also allow clicking anywhere on the wrap when monster is alive
monsterWrap.addEventListener('click', (e) => {
  if (e.target !== monsterImg) monsterImg.click();
});

// ── Floating damage numbers ───────────────────────────────────
function spawnFloater(x, y, text, color) {
  const el = document.createElement('div');
  el.className   = 'floater';
  el.textContent = text;
  el.style.left  = `${x}px`;
  el.style.top   = `${y}px`;
  el.style.color = color;
  board.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

// ── Render / game loop ────────────────────────────────────────
function syncMonsterEl() {
  const respawned = monster.checkRespawn();

  if (!monster.alive) {
    monsterWrap.style.display = 'none';
    return;
  }

  if (respawned) {
    monsterImg.src = monster.sprite;
  }

  monsterWrap.style.display = 'block';
  monsterWrap.style.left    = `${monster.x}px`;
  monsterWrap.style.top     = `${monster.y}px`;

  const frac = monster.hp / monster.maxHp;
  hpBarInner.style.width           = `${frac * 100}%`;
  hpBarInner.style.backgroundColor =
    frac > 0.5 ? '#44dd44' : frac > 0.25 ? '#ffaa00' : '#ff2222';
  nameLabel.textContent = `${monster.name} (${monster.hp}/${monster.maxHp})`;
}

function gameLoop() {
  syncMonsterEl();
  refreshHud();
  requestAnimationFrame(gameLoop);
}

gameLoop();

