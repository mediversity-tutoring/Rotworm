import { player, getWeapon } from '../systems/player.js';
import { ATTACK_COOLDOWN, AREAS } from '../data/config.js';
import { apiLogout }             from '../systems/auth.js';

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
  const frac   = Math.min(1, (now - player.lastAttackTime) / ATTACK_COOLDOWN);
  const weapon = getWeapon();

  document.getElementById('hud-level-val').textContent = player.level;
  document.getElementById('hud-exp-val').textContent   = `${player.exp} / ${player.expToNext}`;
  document.getElementById('hud-gold-val').textContent  = fmt(player.gold);
  document.getElementById('hud-exp-fill').style.width  = `${(player.exp / player.expToNext) * 100}%`;
  document.getElementById('hud-location-val').textContent = AREAS[player.areaIndex].name;

  // Only update weapon display when the weapon actually changes.
  // Use weaponIndex === -1 sentinel on _lastWeaponIndex so it always
  // populates on the very first refreshHud call, even for index 0.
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
}

