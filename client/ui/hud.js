import { player, getWeapon } from '../systems/player.js';
import { AREAS }             from '../data/config.js';
import { apiLogout }         from '../systems/auth.js';
import * as sk               from '../systems/skills.js';
import * as spells           from '../systems/spells.js';

function fmt(n) {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (n >= 1_000)         return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  return n.toLocaleString();
}

let _lastWeaponIndex = -1;

export function buildHud(username) {
  document.getElementById('hud').innerHTML = `
    <div class="hud-section">
      <div class="hud-title">Character</div>
      <div class="hud-username">${username}</div>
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

    <div class="hud-divider"></div>

    <div class="hud-section">
      <button id="logout-btn" class="hud-btn hud-btn-danger">Logout</button>
    </div>
  `;

  // Logout
  document.getElementById('logout-btn').addEventListener('click', async () => {
    await apiLogout();
    window.location.reload();
  });
}

export function refreshHud() {
  const now    = Date.now();
  const manCd  = sk.manualAttackCooldown();
  const frac   = Math.min(1, (now - player.lastAttackTime) / manCd);
  const weapon = getWeapon();

  document.getElementById('hud-level-val').textContent = player.level;
  document.getElementById('hud-exp-val').textContent   = `${player.exp} / ${player.expToNext}`;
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
}

function _updateSpellBar(wrapId, fillId, lblId, show, frac) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  wrap.style.display = show ? '' : 'none';
  if (!show) return;
  document.getElementById(fillId).style.width = `${frac * 100}%`;
  document.getElementById(lblId).textContent  = frac >= 1 ? 'READY' : `${Math.round(frac * 100)}%`;
}

