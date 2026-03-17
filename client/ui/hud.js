import { player } from '../systems/player.js';
import { ATTACK_COOLDOWN, WEAPON } from '../data/config.js';

export function buildHud() {
  document.getElementById('hud').innerHTML = `
    <div class="hud-section">
      <div class="hud-title">Character</div>
      <div class="hud-row">
        <span class="hud-label">Level</span>
        <span id="hud-level-val">1</span>
      </div>
      <div class="hud-row">
        <span class="hud-label">EXP</span>
        <span id="hud-exp-val">0 / 100</span>
      </div>
      <div class="hud-bar-wrap">
        <div id="hud-exp-fill" class="hud-exp-fill"></div>
      </div>
      <div class="hud-row">
        <span class="hud-label">Gold</span>
        <span id="hud-gold-val">0</span>
      </div>
    </div>

    <div class="hud-divider"></div>

    <div class="hud-section">
      <div class="hud-title">Weapon</div>
      <div class="hud-weapon-row">
        <img src="${WEAPON.sprite}" alt="${WEAPON.name}" class="hud-icon" />
        <div>
          <div class="hud-weapon-name">${WEAPON.name}</div>
          <div class="hud-weapon-dmg">${WEAPON.minDmg}&ndash;${WEAPON.maxDmg} dmg</div>
        </div>
      </div>
    </div>

    <div class="hud-divider"></div>

    <div class="hud-section">
      <div class="hud-title">Attack Speed</div>
      <div class="hud-bar-wrap">
        <div id="hud-atk-fill" class="hud-atk-fill"></div>
      </div>
      <div id="hud-atk-status" class="hud-atk-status ready">READY</div>
    </div>
  `;
}

export function refreshHud() {
  const now     = Date.now();
  const elapsed = now - player.lastAttackTime;
  const frac    = Math.min(1, elapsed / ATTACK_COOLDOWN);

  document.getElementById('hud-level-val').textContent = player.level;
  document.getElementById('hud-exp-val').textContent   = `${player.exp} / ${player.expToNext}`;
  document.getElementById('hud-gold-val').textContent  = player.gold;

  document.getElementById('hud-exp-fill').style.width = `${(player.exp / player.expToNext) * 100}%`;

  document.getElementById('hud-atk-fill').style.width   = `${frac * 100}%`;
  const statusEl = document.getElementById('hud-atk-status');
  if (frac >= 1) {
    statusEl.textContent = 'READY';
    statusEl.className   = 'hud-atk-status ready';
  } else {
    statusEl.textContent = 'COOLDOWN';
    statusEl.className   = 'hud-atk-status';
  }
}
