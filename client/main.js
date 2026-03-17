/**
 * Rotworm Killer 3.0 — Client Entry Point
 */

import { BOARD_W, BOARD_H, monsterCount }        from './data/config.js';
import { Monster }                                from './systems/monster.js';
import { tryAttack }                              from './systems/combat.js';
import { loadState, player }                      from './systems/player.js';
import { apiMe, apiLoad }                         from './systems/auth.js';
import { startAutoSave }                          from './systems/save.js';
import { buildHud, refreshHud }                  from './ui/hud.js';
import { buildWeaponShop, toggleShop, refreshShop } from './ui/weapons.js';
import { buildAuthModal }                         from './ui/auth.js';

async function init() {
  // ── Auth ─────────────────────────────────────────────────────
  const me = await apiMe().catch(() => ({ loggedIn: false }));
  const username = me.loggedIn
    ? me.username
    : await buildAuthModal();

  // ── Load saved state ─────────────────────────────────────────
  try {
    const state = await apiLoad();
    if (state && !state.error) loadState(state);
  } catch (_) { /* first visit or network issue — start fresh */ }

  // ── Board ─────────────────────────────────────────────────────
  const board = document.getElementById('game-board');
  board.style.width  = `${BOARD_W}px`;
  board.style.height = `${BOARD_H}px`;

  // ── HUD + weapon shop ─────────────────────────────────────────
  buildHud(username);
  buildWeaponShop();
  document.getElementById('shop-btn').addEventListener('click', () => {
    toggleShop();
    refreshShop();
  });

  // ── Floating numbers ──────────────────────────────────────────
  function spawnFloater(x, y, text, color) {
    const el       = document.createElement('div');
    el.className   = 'floater';
    el.textContent = text;
    el.style.left  = `${x}px`;
    el.style.top   = `${y}px`;
    el.style.color = color;
    board.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

  // ── Monster pool ──────────────────────────────────────────────
  const monsters  = []; // { monster, wrap, hpOuter, hpInner, nameLabel, img }
  let   _lastCount = 0;

  function makeMonsterEl(monster) {
    const wrap = document.createElement('div');
    wrap.className = 'monster-wrap';

    const hpOuter = document.createElement('div');
    hpOuter.className = 'hp-bar-outer';
    const hpInner = document.createElement('div');
    hpInner.className = 'hp-bar-inner';
    hpOuter.appendChild(hpInner);

    const nameLabel = document.createElement('div');
    nameLabel.className = 'monster-name';

    const img = document.createElement('img');
    img.className = 'monster-sprite';
    img.src       = monster.sprite;
    img.alt       = monster.name;

    wrap.appendChild(nameLabel);
    wrap.appendChild(hpOuter);
    wrap.appendChild(img);
    board.appendChild(wrap);

    const entry = { monster, wrap, hpOuter, hpInner, nameLabel, img };

    function handleAttack() {
      const result = tryAttack(monster);
      if (!result) return;
      spawnFloater(monster.x + monster.size / 2, monster.y - 4,  `-${result.dmg}`,            'var(--dmg-color)');
      if (result.reward) {
        spawnFloater(monster.x + monster.size / 2, monster.y - 18, `+${result.reward.exp} exp`, 'var(--exp-color)');
        spawnFloater(monster.x + monster.size / 2, monster.y - 32, `+${result.reward.gold} gp`, 'var(--gold-color)');
      }
    }

    img.addEventListener('click',  handleAttack);
    wrap.addEventListener('click', e => { if (e.target !== img) handleAttack(); });

    return entry;
  }

  function syncMonsterPool() {
    const needed = monsterCount(player.level);

    // Grow pool if needed
    if (needed > monsters.length) {
      while (monsters.length < needed) {
        const m = new Monster();
        monsters.push(makeMonsterEl(m));
      }
    }

    // Show/hide based on cap (don't destroy DOM, just hide excess)
    monsters.forEach((entry, i) => {
      const active = i < needed;
      entry.wrap.style.display = active ? 'block' : 'none';
    });
  }

  function syncMonsters() {
    // Adjust pool size to current level
    if (monsterCount(player.level) !== _lastCount) {
      _lastCount = monsterCount(player.level);
      syncMonsterPool();
    }

    monsters.forEach(({ monster, wrap, hpInner, nameLabel, img }, i) => {
      if (i >= monsterCount(player.level)) return;

      const respawned = monster.checkRespawn();
      if (!monster.alive) {
        wrap.style.display = 'none';
        return;
      }
      if (respawned) img.src = monster.sprite;

      wrap.style.display = 'block';
      wrap.style.left    = `${monster.x}px`;
      wrap.style.top     = `${monster.y}px`;

      const frac = monster.hp / monster.maxHp;
      hpInner.style.width           = `${frac * 100}%`;
      hpInner.style.backgroundColor = frac > 0.5 ? '#44dd44' : frac > 0.25 ? '#ffaa00' : '#ff2222';
      nameLabel.textContent         = `${monster.name} (${monster.hp}/${monster.maxHp})`;
    });
  }

  // Initial pool
  syncMonsterPool();
  _lastCount = monsterCount(player.level);

  // ── Game loop ─────────────────────────────────────────────────
  function gameLoop() {
    syncMonsters();
    refreshHud();
    requestAnimationFrame(gameLoop);
  }

  // ── Auto-save ─────────────────────────────────────────────────
  startAutoSave();

  gameLoop();
}

init();


async function init() {
  // ── Auth ─────────────────────────────────────────────────────
  const me = await apiMe().catch(() => ({ loggedIn: false }));
  const username = me.loggedIn
    ? me.username
    : await buildAuthModal();

  // ── Load saved state ─────────────────────────────────────────
  try {
    const state = await apiLoad();
    if (state && !state.error) loadState(state);
  } catch (_) { /* first visit or network issue — start fresh */ }

  // ── Board ─────────────────────────────────────────────────────
  const board = document.getElementById('game-board');
  board.style.width  = `${BOARD_W}px`;
  board.style.height = `${BOARD_H}px`;

  // ── HUD + weapon shop ─────────────────────────────────────────
  buildHud(username);
  buildWeaponShop();
  document.getElementById('shop-btn').addEventListener('click', () => toggleShop());

  // ── Monster DOM ───────────────────────────────────────────────
  const monster     = new Monster();
  const monsterWrap = document.createElement('div');
  monsterWrap.className = 'monster-wrap';

  const hpBarOuter = document.createElement('div');
  hpBarOuter.className = 'hp-bar-outer';
  const hpBarInner = document.createElement('div');
  hpBarInner.className = 'hp-bar-inner';
  hpBarOuter.appendChild(hpBarInner);

  const nameLabel = document.createElement('div');
  nameLabel.className = 'monster-name';

  const monsterImg = document.createElement('img');
  monsterImg.className = 'monster-sprite';
  monsterImg.src       = monster.sprite;
  monsterImg.alt       = monster.name;

  monsterWrap.appendChild(nameLabel);
  monsterWrap.appendChild(hpBarOuter);
  monsterWrap.appendChild(monsterImg);
  board.appendChild(monsterWrap);

  // ── Attack ────────────────────────────────────────────────────
  function handleAttack() {
    const result = tryAttack(monster);
    if (!result) return;
    spawnFloater(monster.x + monster.size / 2, monster.y - 4,  `-${result.dmg}`,           'var(--dmg-color)');
    if (result.reward) {
      spawnFloater(monster.x + monster.size / 2, monster.y - 18, `+${result.reward.exp} exp`, 'var(--exp-color)');
      spawnFloater(monster.x + monster.size / 2, monster.y - 32, `+${result.reward.gold} gp`, 'var(--gold-color)');
    }
  }

  monsterImg.addEventListener('click', handleAttack);
  monsterWrap.addEventListener('click', e => { if (e.target !== monsterImg) handleAttack(); });

  // ── Floating numbers ──────────────────────────────────────────
  function spawnFloater(x, y, text, color) {
    const el       = document.createElement('div');
    el.className   = 'floater';
    el.textContent = text;
    el.style.left  = `${x}px`;
    el.style.top   = `${y}px`;
    el.style.color = color;
    board.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

  // ── Game loop ─────────────────────────────────────────────────
  function syncMonster() {
    const respawned = monster.checkRespawn();
    if (!monster.alive) {
      monsterWrap.style.display = 'none';
      return;
    }
    if (respawned) monsterImg.src = monster.sprite;
    monsterWrap.style.display = 'block';
    monsterWrap.style.left    = `${monster.x}px`;
    monsterWrap.style.top     = `${monster.y}px`;

    const frac = monster.hp / monster.maxHp;
    hpBarInner.style.width           = `${frac * 100}%`;
    hpBarInner.style.backgroundColor = frac > 0.5 ? '#44dd44' : frac > 0.25 ? '#ffaa00' : '#ff2222';
    nameLabel.textContent            = `${monster.name} (${monster.hp}/${monster.maxHp})`;
  }

  function gameLoop() {
    syncMonster();
    refreshHud();
    requestAnimationFrame(gameLoop);
  }

  // ── Auto-save ─────────────────────────────────────────────────
  startAutoSave();

  gameLoop();
}

init();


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

