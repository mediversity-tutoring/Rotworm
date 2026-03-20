import { player, getWeapon, settings, fmt } from '../systems/player.js';
import { AREAS, totalExpAt } from '../data/config.js';
import { apiLogout }         from '../systems/auth.js';
import { saveNow }           from '../systems/save.js';
import * as sk               from '../systems/skills.js';
import * as spells           from '../systems/spells.js';
import { getActivePotions, POTION_NAMES, POTION_EMOJI } from '../systems/potions.js';
import { buildRegisterModal } from './auth.js';

let _lastWeaponIndex = -1;
let _lastPotionKey   = '';  // cache key to avoid per-frame potion innerHTML rebuild

export function buildHud(username, isGuest = false) {
  document.getElementById('hud').innerHTML = `
    <div class="hud-section">
      <div class="hud-title">Character</div>
      <div class="hud-username">${isGuest ? '<span class="hud-guest-badge">GUEST</span>' : username}</div>
      <div class="hud-row"><span class="hud-label">Level</span><span id="hud-level-val">1</span></div>
      <div class="hud-row"><span class="hud-label">EXP</span><span id="hud-exp-val">0 / 100</span></div>
      <div class="hud-bar-wrap"><div id="hud-exp-fill" class="hud-exp-fill"></div></div>
      <div class="hud-row"><span class="hud-label">Gold</span><span id="hud-gold-val">0</span></div>
      <div class="hud-row"><span class="hud-label">Location</span><span id="hud-location-val" class="hud-location">Rookgaard</span></div>
    </div>

    <div class="hud-divider"></div>

    <div class="hud-section">
      <div class="hud-title">Weapon</div>
      <div class="hud-weapon-row">
        <img id="hud-weapon-icon" src="" alt="" class="hud-icon" />
        <div>
          <div id="hud-weapon-name" class="hud-weapon-name"></div>
          <div id="hud-weapon-dmg"  class="hud-weapon-dmg"></div>
        </div>
      </div>
    </div>

    <div class="hud-divider"></div>

    <div class="hud-section">
      <div class="hud-title">Attack Speed</div>
      <div class="hud-bar-wrap"><div id="hud-atk-fill" class="hud-atk-fill"></div></div>
      <div id="hud-atk-status" class="hud-atk-status ready">READY</div>
    </div>

    <div class="hud-divider" id="hud-spells-divider" style="display:none"></div>

    <div class="hud-section" id="hud-spells" style="display:none">
      <div class="hud-title">Auto &amp; Spells</div>
      <div id="hud-auto-wrap" class="spell-bar-wrap" style="display:none">
        <span class="spell-bar-icon">⚡</span>
        <div class="spell-bar-outer"><div id="hud-auto-fill" class="spell-bar-inner bar-auto"></div></div>
        <span class="spell-bar-label" id="hud-auto-lbl">—</span>
      </div>
      <div id="hud-fb-wrap" class="spell-bar-wrap" style="display:none">
        <span class="spell-bar-icon">🔥</span>
        <div class="spell-bar-outer"><div id="hud-fb-fill" class="spell-bar-inner bar-fireball"></div></div>
        <span class="spell-bar-label" id="hud-fb-lbl">—</span>
      </div>
      <div id="hud-mm-wrap" class="spell-bar-wrap" style="display:none">
        <span class="spell-bar-icon">💫</span>
        <div class="spell-bar-outer"><div id="hud-mm-fill" class="spell-bar-inner bar-missile"></div></div>
        <span class="spell-bar-label" id="hud-mm-lbl">—</span>
      </div>
      <div id="hud-sd-wrap" class="spell-bar-wrap" style="display:none">
        <span class="spell-bar-icon">💀</span>
        <div class="spell-bar-outer"><div id="hud-sd-fill" class="spell-bar-inner bar-sd"></div></div>
        <span class="spell-bar-label" id="hud-sd-lbl">—</span>
      </div>
      <div id="hud-double-dmg" class="double-dmg-indicator" style="display:none">⚡ DOUBLE DMG</div>
    </div>

    <div class="hud-divider" id="hud-potions-divider" style="display:none"></div>

    <div class="hud-section" id="hud-potions-section" style="display:none">
      <div class="hud-title">Active Potions</div>
      <div id="hud-potion-list"></div>
    </div>

    <div class="hud-divider"></div>

    <div class="hud-section">
      ${isGuest
        ? `<button id="save-progress-btn" class="hud-btn hud-btn-accent">Save Progress</button>`
        : `<button id="logout-btn" class="hud-btn hud-btn-danger">Logout</button>`
      }
    </div>

    <div class="hud-divider"></div>

    <div class="hud-section">
      <div class="hud-title">Display</div>
      <div class="hud-toggle-row">
        <span class="hud-label">Damage </span>
        <button class="hud-toggle-btn" id="tog-dmg">ON</button>
      </div>
      <div class="hud-toggle-row">
        <span class="hud-label">Gold</span>
        <button class="hud-toggle-btn" id="tog-gold">ON</button>
      </div>
      <div class="hud-toggle-row">
        <span class="hud-label">EXP</span>
        <button class="hud-toggle-btn" id="tog-exp">ON</button>
      </div>
      <div class="hud-toggle-row">
        <span class="hud-label">Loot</span>
        <button class="hud-toggle-btn" id="tog-loot">ON</button>
      </div>
      <div class="hud-toggle-row">
        <span class="hud-label">Numbers</span>
        <button class="hud-toggle-btn" id="tog-fmt">1.5M</button>
      </div>
    </div>
  `;

  if (isGuest) {
    document.getElementById('save-progress-btn').addEventListener('click', async () => {
      const registered = await buildRegisterModal();
      if (registered) {
        await saveNow();
        location.reload();
      }
    });
  } else {
    // Logout
    document.getElementById('logout-btn').addEventListener('click', async () => {
      await saveNow();
      await apiLogout();
      window.location.reload();
    });
  }

  // Display toggles
  const FMT_CYCLE  = ['abbr', 'comma', 'euro'];
  const FMT_LABELS = { abbr: '1.5M', comma: '1,500,000', euro: '1.500.000' };

  function _syncToggles() {
    const set = (id, active) => {
      const b = document.getElementById(id);
      if (!b) return;
      b.textContent = active ? 'ON' : 'OFF';
      b.classList.toggle('off', !active);
    };
    set('tog-dmg',  settings.showDmg);
    set('tog-gold', settings.showGold);
    set('tog-exp',  settings.showExp);
    set('tog-loot', settings.showLoot);
    const tFmt = document.getElementById('tog-fmt');
    if (tFmt) tFmt.textContent = FMT_LABELS[settings.numFmt] ?? '1.5M';
  }
  _syncToggles();

  document.getElementById('tog-dmg').addEventListener('click',  () => { settings.showDmg  = !settings.showDmg;  _syncToggles(); });
  document.getElementById('tog-gold').addEventListener('click', () => { settings.showGold = !settings.showGold; _syncToggles(); });
  document.getElementById('tog-exp').addEventListener('click',  () => { settings.showExp  = !settings.showExp;  _syncToggles(); });
  document.getElementById('tog-loot').addEventListener('click', () => { settings.showLoot = !settings.showLoot; _syncToggles(); });
  document.getElementById('tog-fmt').addEventListener('click',  () => {
    const idx = FMT_CYCLE.indexOf(settings.numFmt);
    settings.numFmt = FMT_CYCLE[(idx + 1) % FMT_CYCLE.length];
    _syncToggles();
  });
}

export function refreshHud() {
  const now    = Date.now();
  const manCd  = sk.manualAttackCooldown();
  const frac   = Math.min(1, (now - player.lastAttackTime) / manCd);
  const weapon = getWeapon();

  document.getElementById('hud-level-val').textContent = player.level;
  const curTotal  = totalExpAt(player.level) + player.exp;
  const nextTotal = totalExpAt(player.level + 1);
  document.getElementById('hud-exp-val').textContent   = `${fmt(curTotal)} / ${fmt(nextTotal)}`;
  document.getElementById('hud-gold-val').textContent  = fmt(player.gold);
  document.getElementById('hud-exp-fill').style.width  = `${(player.exp / player.expToNext) * 100}%`;
  document.getElementById('hud-location-val').textContent = AREAS[player.areaIndex].name;

  // Only update weapon display when the weapon actually changes.
  if (player.weaponIndex !== _lastWeaponIndex) {
    _lastWeaponIndex = player.weaponIndex;
    document.getElementById('hud-weapon-icon').src     = weapon.sprite;
    document.getElementById('hud-weapon-icon').alt     = weapon.name;
    document.getElementById('hud-weapon-name').textContent = weapon.name;
    document.getElementById('hud-weapon-dmg').textContent  = `${weapon.minDmg}–${weapon.maxDmg} dmg`;
  }

  document.getElementById('hud-atk-fill').style.width = `${frac * 100}%`;
  const statusEl = document.getElementById('hud-atk-status');
  if (frac >= 1) {
    statusEl.textContent = 'READY';
    statusEl.className   = 'hud-atk-status ready';
  } else {
    statusEl.textContent = 'COOLDOWN';
    statusEl.className   = 'hud-atk-status';
  }

  // ── Spell cooldown bars ─────────────────────────────────────────
  const hasAuto = sk.autoAttackEnabled();
  const hasFB   = sk.fireballEnabled();
  const hasMM   = sk.missileEnabled();
  const hasSD   = sk.suddenDeathEnabled();
  const hasAny  = hasAuto || hasFB || hasMM || hasSD;

  document.getElementById('hud-spells-divider').style.display = hasAny ? '' : 'none';
  document.getElementById('hud-spells').style.display         = hasAny ? '' : 'none';

  _updateSpellBar('hud-auto-wrap', 'hud-auto-fill', 'hud-auto-lbl', hasAuto, spells.getAutoFrac());
  _updateSpellBar('hud-fb-wrap',   'hud-fb-fill',   'hud-fb-lbl',   hasFB,   spells.getFBFrac());
  _updateSpellBar('hud-mm-wrap',   'hud-mm-fill',   'hud-mm-lbl',   hasMM,   spells.getMissileFrac());
  _updateSpellBar('hud-sd-wrap',   'hud-sd-fill',   'hud-sd-lbl',   hasSD,   spells.getSDFrac());

  const ddEl = document.getElementById('hud-double-dmg');
  if (ddEl) ddEl.style.display = spells.isDoubleDmgActive() ? '' : 'none';

  // ── Active potions (update ~1/sec, not every frame) ────────
  const active      = getActivePotions();
  const activeVals  = Object.values(active);
  const potSect     = document.getElementById('hud-potions-section');
  const potDivider  = document.getElementById('hud-potions-divider');
  const potList     = document.getElementById('hud-potion-list');
  if (potSect && potDivider && potList) {
    const show = activeVals.length > 0;
    potSect.style.display    = show ? '' : 'none';
    potDivider.style.display = show ? '' : 'none';
    if (show) {
      // Build a cache key from types + remaining-seconds to skip identical rebuilds
      const potionKey = activeVals.map(({ type, remainingMs }) =>
        `${type}:${Math.ceil(remainingMs / 1000)}`
      ).join('|');
      if (potionKey !== _lastPotionKey) {
        _lastPotionKey = potionKey;
        potList.innerHTML = activeVals.map(({ type, remainingMs }) => {
          const name  = POTION_NAMES[type] ?? type;
          const cat   = Object.keys(POTION_EMOJI).find(k => type.toLowerCase().startsWith(k)) ?? 'wealth';
          const emoji = POTION_EMOJI[cat] ?? '🧪';
          const secs  = Math.ceil(remainingMs / 1000);
          const mins  = Math.floor(secs / 60);
          const s     = secs % 60;
          return `<div class="hud-potion-row">
            <span class="hud-potion-icon">${emoji}</span>
            <span class="hud-potion-name">${name}</span>
            <span class="hud-potion-timer">${mins}:${String(s).padStart(2,'0')}</span>
          </div>`;
        }).join('');
      }
    } else if (_lastPotionKey !== '') {
      _lastPotionKey = '';
      potList.innerHTML = '';
    }
  }
}

function _updateSpellBar(wrapId, fillId, lblId, show, frac) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  wrap.style.display = show ? '' : 'none';
  if (!show) return;
  document.getElementById(fillId).style.width = `${frac * 100}%`;
  document.getElementById(lblId).textContent  = frac >= 1 ? 'READY' : `${Math.round(frac * 100)}%`;
}

