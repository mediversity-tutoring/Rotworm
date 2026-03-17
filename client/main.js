/**
 * Rotworm Killer 3.0 — Client Entry Point
 */

import { BOARD_W, BOARD_H, monsterCount, AREAS }           from './data/config.js';
import { Monster }                                    from './systems/monster.js';
import { tryAttack }                                  from './systems/combat.js';
import { loadState, player, resetProgress,
         gainExp, gainGold }                          from './systems/player.js';
import { apiMe, apiLoad }                            from './systems/auth.js';
import { startAutoSave }                              from './systems/save.js';
import { buildHud, refreshHud }                      from './ui/hud.js';
import { buildWeaponShop, toggleShop, refreshShop }  from './ui/weapons.js';
import { buildTravelPanel, toggleTravel, refreshTravel, rebuildTravelList } from './ui/areas.js';
import { buildNavCol, refreshNavCol }                from './ui/nav.js';
import { buildAuthModal }                            from './ui/auth.js';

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

  function updateBoardBg() {
    board.style.backgroundImage = `url('${AREAS[player.areaIndex].floor}')`;
  }
  updateBoardBg();

  // ── HUD ───────────────────────────────────────────────────────
  buildHud(username);

  // ── Nav column ────────────────────────────────────────────────
  buildNavCol(
    () => { toggleShop(); toggleTravel(false); refreshShop(); },
    () => { toggleTravel(); toggleShop(false); },
  );

  // ── Weapon shop ───────────────────────────────────────────────
  buildWeaponShop();

  // ── Travel panel ─────────────────────────────────────────────
  buildTravelPanel(() => { updateBoardBg(); refreshShop(); rebuildTravelList(); });

  // ── Dev overlay ───────────────────────────────────────────────
  const devOverlay = document.createElement('div');
  devOverlay.id = 'dev-overlay';
  devOverlay.innerHTML = `
    <div class="dev-title">⚙ DEV</div>
    <button class="dev-btn" id="dev-1k-exp">+1K EXP</button>
    <button class="dev-btn" id="dev-100k-exp">+100K EXP</button>
    <button class="dev-btn" id="dev-1k-gp">+1K GP</button>
    <button class="dev-btn" id="dev-100k-gp">+100K GP</button>
    <button class="dev-btn dev-reset" id="dev-reset">⚠ RESET ALL</button>
  `;
  board.appendChild(devOverlay);

  document.getElementById('dev-1k-exp').addEventListener('click',   () => gainExp(1_000));
  document.getElementById('dev-100k-exp').addEventListener('click', () => gainExp(100_000));
  document.getElementById('dev-1k-gp').addEventListener('click',    () => { gainGold(1_000);   rebuildTravelList(); });
  document.getElementById('dev-100k-gp').addEventListener('click',  () => { gainGold(100_000); rebuildTravelList(); });
  document.getElementById('dev-reset').addEventListener('click', async () => {
    if (!confirm('Reset ALL progress? This cannot be undone.')) return;
    await fetch('/api/reset', { method: 'POST' });
    resetProgress();
    rebuildTravelList();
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
  const monsters   = [];
  let   _lastCount = 0;
  let   _lastAreaIndex = player.areaIndex;

  function applyMonsterVisuals(entry) {
    const { m, wrap, hpOuter, nameLabel, img } = entry;
    img.src             = m.sprite;
    img.style.width     = `${m.size}px`;
    img.style.height    = `${m.size}px`;
    wrap.style.width    = `${m.size}px`;
    hpOuter.style.width = `${m.size}px`;
    nameLabel.className = `monster-name${
      m.type === 'uber' ? ' uber-name' : m.type === 'boss' ? ' boss-name' : ''
    }`;
  }

  function makeMonsterEl(m) {
    const wrap = document.createElement('div');
    wrap.className = 'monster-wrap';

    const hpOuter = document.createElement('div');
    hpOuter.className = 'hp-bar-outer';
    const hpInner = document.createElement('div');
    hpInner.className = 'hp-bar-inner';
    hpOuter.appendChild(hpInner);

    const nameLabel = document.createElement('div');
    const img = document.createElement('img');
    img.className = 'monster-sprite';

    wrap.appendChild(nameLabel);
    wrap.appendChild(hpOuter);
    wrap.appendChild(img);
    board.appendChild(wrap);

    const entry = { m, wrap, hpOuter, hpInner, nameLabel, img };
    applyMonsterVisuals(entry);

    function handleAttack() {
      const result = tryAttack(m);
      if (!result) return;
      spawnFloater(m.x + m.size / 2, m.y - 4,  `-${result.dmg}`,             'var(--dmg-color)');
      if (result.reward) {
        spawnFloater(m.x + m.size / 2, m.y - 18, `+${result.reward.exp} exp`, 'var(--exp-color)');
        spawnFloater(m.x + m.size / 2, m.y - 32, `+${result.reward.gold} gp`, 'var(--gold-color)');
      }
    }
    img.addEventListener('click',  handleAttack);
    wrap.addEventListener('click', e => { if (e.target !== img) handleAttack(); });

    return entry;
  }

  function syncMonsterPool() {
    const needed = monsterCount(player.level);
    while (monsters.length < needed) {
      monsters.push(makeMonsterEl(new Monster()));
    }
    monsters.forEach((entry, i) => {
      entry.wrap.style.display = i < needed ? 'block' : 'none';
    });
  }

  function syncMonsters() {
    const needed = monsterCount(player.level);

    // Area change — force-respawn all monsters as regular type
    if (player.areaIndex !== _lastAreaIndex) {
      _lastAreaIndex = player.areaIndex;
      _lastCount     = 0;
      monsters.forEach(entry => { entry.m.spawn('regular'); applyMonsterVisuals(entry); });
    }

    if (needed !== _lastCount) {
      _lastCount = needed;
      syncMonsterPool();
    }
    const bossAlive = monsters.some((e, idx) => idx < needed && e.m.alive && e.m.type !== 'regular');
    monsters.forEach((entry, i) => {
      const { m, wrap, hpOuter, hpInner, nameLabel, img } = entry;
      if (i >= needed) return;
      const respawned = m.checkRespawn(bossAlive && m.type === 'regular');
      if (!m.alive) { wrap.style.display = 'none'; return; }
      if (respawned) applyMonsterVisuals(entry);

      wrap.style.display = 'block';
      wrap.style.left    = `${m.x}px`;
      wrap.style.top     = `${m.y}px`;

      const frac = m.hp / m.maxHp;
      hpInner.style.width           = `${frac * 100}%`;
      hpInner.style.backgroundColor = frac > 0.5 ? '#44dd44' : frac > 0.25 ? '#ffaa00' : '#ff2222';
      nameLabel.textContent         = `${m.name} (${m.hp}/${m.maxHp})`;
    });
  }

  // Initial pool
  syncMonsterPool();
  _lastCount = monsterCount(player.level);

  // ── Game loop ─────────────────────────────────────────────────
  function gameLoop() {
    syncMonsters();
    refreshHud();
    refreshNavCol();
    refreshTravel();
    requestAnimationFrame(gameLoop);
  }

  startAutoSave();
  gameLoop();
}

init();

