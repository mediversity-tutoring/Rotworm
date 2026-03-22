import { getNextSaveAt, saveNow } from '../systems/save.js';
import { player } from '../systems/player.js';
import { WEAPONS, AREAS } from '../data/config.js';
import { SKILLS } from '../data/skills.js';
import { spAvailable, canAddPoint } from '../systems/skills.js';

let _glowTick = 0;
// Tracks the highest weapon index the player could buy when they last opened the panel.
// Persisted in localStorage so a page refresh doesn't re-trigger the glow spuriously.
const _LS_KEY = 'rwk_weaponsSeen';
let _lastSeenBestBuyableIdx = parseInt(localStorage.getItem(_LS_KEY) ?? '-1', 10);

const MANUAL_SAVE_CD = 30_000;
let _manualSaveAvailableAt = 0;
let _isSaving = false;

function _getBestBuyableWeaponIdx() {
  let best = -1;
  WEAPONS.forEach((w, i) => {
    if (!player.unlockedWeapons.has(i) && player.level >= w.level && player.gold >= w.cost) {
      if (i > best) best = i;
    }
  });
  return best;
}

/** Called by weapons.js whenever the shop panel renders its contents. */
export function markWeaponsSeen() {
  _lastSeenBestBuyableIdx = _getBestBuyableWeaponIdx();
  localStorage.setItem(_LS_KEY, String(_lastSeenBestBuyableIdx));
}

export function buildNavCol(onShopToggle, onTravelToggle, onSkillsToggle, onBackpackToggle, onScoreToggle, onAchievementsToggle, onRewardsToggle) {
  const col = document.getElementById('nav-col');
  col.innerHTML = `
    <button class="nav-btn" id="nav-weapons">
      <span class="nav-icon">⚔</span>
      <span class="nav-label">Weapons</span>
    </button>
    <button class="nav-btn" id="nav-travel">
      <span class="nav-icon">🗺</span>
      <span class="nav-label">Travel</span>
    </button>
    <button class="nav-btn" id="nav-skills">
      <span class="nav-icon">⚡</span>
      <span class="nav-label">Skills</span>
    </button>
    <button class="nav-btn" id="nav-backpack">
      <span class="nav-icon">⚗</span>
      <span class="nav-label">Crafting</span>
    </button>
    <button class="nav-btn" id="nav-achievements" title="Achievements">
      <span class="nav-icon">🏅</span>
      <span class="nav-label">Achiev.</span>
    </button>
    <button class="nav-btn" id="nav-score" title="Scoreboard & Stats">
      <span class="nav-icon">🏆</span>
      <span class="nav-label">Score</span>
    </button>
    <button class="nav-btn" id="nav-rewards" title="Claim Rewards" style="display:none">
      <span class="nav-icon">🎁</span>
      <span class="nav-label">Rewards</span>
      <span id="nav-rewards-cd" class="nav-rewards-cd" style="display:none"></span>
    </button>
    <div class="nav-spacer"></div>
    <button class="nav-btn" id="nav-announce" title="News &amp; Announcements">
      <span class="nav-icon">📢</span>
      <span class="nav-label">News</span>
    </button>
    <a href="/docs" target="_blank" rel="noopener" class="nav-btn" title="Player Guide">
      <span class="nav-icon">📖</span>
      <span class="nav-label">Guide</span>
    </a>
    <a href="https://discord.gg/d8rE8qSk" target="_blank" rel="noopener" class="nav-btn nav-discord" title="Join our Discord!">
      <span class="nav-icon">💬</span>
      <span class="nav-label">Discord</span>
    </a>
    <a href="https://buymeacoffee.com/ripp1337" target="_blank" rel="noopener" class="nav-btn nav-donate" title="Support the dev!">
      <span class="nav-icon">☕</span>
      <span class="nav-label">Donate</span>
    </a>
    <div class="nav-save-wrap">
      <div class="nav-save-label">AUTO-SAVE</div>
      <div class="nav-bar-outer"><div id="nav-save-fill" class="nav-save-fill"></div></div>
      <div id="nav-save-status" class="nav-save-status">60s</div>
      <button id="nav-save-btn" class="nav-save-btn" title="Save now">💾 Save</button>
    </div>
  `;

  document.getElementById('nav-weapons').addEventListener('click', () => {
    onShopToggle();
  });

  document.getElementById('nav-travel').addEventListener('click', () => {
    document.getElementById('nav-travel').classList.toggle('active');
    onTravelToggle();
  });

  document.getElementById('nav-skills').addEventListener('click', () => {
    document.getElementById('nav-skills').classList.toggle('active');
    onSkillsToggle();
  });

  document.getElementById('nav-backpack').addEventListener('click', () => {
    document.getElementById('nav-backpack').classList.toggle('active');
    onBackpackToggle();
  });

  if (onScoreToggle) {
    document.getElementById('nav-score').addEventListener('click', () => {
      document.getElementById('nav-score').classList.toggle('active');
      onScoreToggle();
    });
  }

  if (onAchievementsToggle) {
    document.getElementById('nav-achievements').addEventListener('click', () => {
      document.getElementById('nav-achievements').classList.toggle('active');
      onAchievementsToggle();
    });
  }

  if (onRewardsToggle) {
    document.getElementById('nav-rewards').addEventListener('click', () => {
      onRewardsToggle();
    });
  }

  document.getElementById('nav-save-btn').addEventListener('click', async () => {
    const btn = document.getElementById('nav-save-btn');
    if (!btn || Date.now() < _manualSaveAvailableAt) return;
    _manualSaveAvailableAt = Date.now() + MANUAL_SAVE_CD;
    _isSaving = true;
    btn.disabled = true;
    btn.textContent = '⏳ Saving...';
    const result = await saveNow(true);
    _isSaving = false;
    if (result === 'skipped') {
      btn.textContent = '⚠ Try again';
      _manualSaveAvailableAt = 0; // release cooldown immediately so they can retry
    } else if (result === 'error') {
      btn.textContent = '✘ Error';
      _manualSaveAvailableAt = 0;
      setTimeout(() => {
        const b = document.getElementById('nav-save-btn');
        if (b && b.textContent === '✘ Error') b.textContent = '💾 Save';
      }, 3000);
    } else {
      btn.textContent = '✔ Saved!';
      // After 1.5s the countdown text takes over via refreshNavCol
      setTimeout(() => {
        const b = document.getElementById('nav-save-btn');
        if (b && b.textContent === '✔ Saved!') b.textContent = '💾 Save';
      }, 1500);
    }
  });

}

export function refreshNavCol() {
  const nextSave = getNextSaveAt();
  if (!nextSave) return;
  const remaining = Math.max(0, nextSave - Date.now());
  const secs      = Math.ceil(remaining / 1000);
  const frac      = remaining / 60_000;
  const fill   = document.getElementById('nav-save-fill');
  const status = document.getElementById('nav-save-status');
  if (fill)   fill.style.width    = `${(1 - frac) * 100}%`;
  if (status) status.textContent  = `${secs}s`;

  // Update manual save button cooldown countdown
  const saveBtn = document.getElementById('nav-save-btn');
  if (saveBtn && !_isSaving && saveBtn.textContent !== '✔ Saved!') {
    const cdLeft = Math.max(0, _manualSaveAvailableAt - Date.now());
    if (cdLeft > 0) {
      saveBtn.disabled = true;
      saveBtn.textContent = `⏳ ${Math.ceil(cdLeft / 1000)}s`;
    } else {
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 Save';
    }
  }
  if (++_glowTick % 60 !== 0) return;

  const weaponsBtn = document.getElementById('nav-weapons');
  const travelBtn  = document.getElementById('nav-travel');
  const skillsBtn  = document.getElementById('nav-skills');

  if (weaponsBtn && !weaponsBtn.classList.contains('active')) {
    const bestNow = _getBestBuyableWeaponIdx();
    // Glow only when a weapon BETTER than what the player saw last visit is available
    weaponsBtn.classList.toggle('nav-glow', bestNow > _lastSeenBestBuyableIdx);
  }

  if (travelBtn && !travelBtn.classList.contains('active')) {
    const nextIdx   = player.maxAreaIndex + 1;
    const canTravel = nextIdx < AREAS.length &&
      player.level >= AREAS[nextIdx].minLevel &&
      player.gold  >= AREAS[nextIdx].cost;
    travelBtn.classList.toggle('nav-glow', canTravel);
  }

  if (skillsBtn && !skillsBtn.classList.contains('active')) {
    const hasAllocatable = spAvailable() > 0 && Object.keys(SKILLS).some(id => canAddPoint(id));
    skillsBtn.classList.toggle('nav-glow', hasAllocatable);
  }
}
