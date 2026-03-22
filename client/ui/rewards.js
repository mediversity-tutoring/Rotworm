/**
 * Rotworm Killer 3.0 — Hourly / Daily Reward Roulette UI
 *
 * Security model: The server rolls the winner. The client only animates.
 * The "COLLECT" button is revealed ONLY after the server confirms the reward.
 */

import { player } from '../systems/player.js';

// ── Reward item definitions ──────────────────────────────────────────────────
// Hourly rewards (smaller, shorter boosts)
const HOURLY_ITEMS = [
  { id: 'gold_pouch',    label: 'Gold Pouch',            sprite: 'sprites/loot/gold_pouch.gif',                desc: 'Gold equal to 100 × your level (goes to Loot tab)' },
  { id: 'exp_gem',       label: 'Experience Gem',         sprite: 'sprites/loot/experience_shard.gif',          desc: '15% of XP needed for next level (goes to Loot tab)' },
  { id: 'ess_pack',      label: 'Essence Pack',           sprite: 'sprites/loot/essence_pack.gif',              desc: '+3💚 +2💙 +1💛 essence' },
  { id: 'forge_pack',    label: 'Forging Pack',           sprite: 'sprites/loot/forging_pack.gif',              desc: '+1 Iron Ore, +1 Soul Orb, +1 Magic Sulphur' },
  { id: 'alchemist_bag', label: 'Alchemist Bag',          sprite: 'sprites/loot/alchemist_bag.gif',             desc: '1× each: Small Wealth, Wisdom & Swiftness potion' },
  { id: 'atk_boost',     label: 'Attack Boost (5 min)',   sprite: 'sprites/loot/atk_boost.gif',                 desc: '+10% click & archer attack for 5 minutes' },
  { id: 'rune_pack',     label: 'Rune Pack',              sprite: 'sprites/loot/rune_backpack.gif',             desc: '3× LMM + 2× HMM + 1× SD rune' },
  { id: 'cdr_boost',     label: 'CDR Boost (5 min)',      sprite: 'sprites/loot/cdr_boost.png',                 desc: '-10% all cooldowns for 5 minutes' },
  { id: 'dmg_boost',     label: 'Damage Boost (5 min)',   sprite: 'sprites/loot/dmg_boost.png',                 desc: '+10% click & archer damage for 5 minutes' },
  { id: 'exp_boost',     label: 'Double EXP (5 min)',     sprite: 'sprites/loot/xp_boost.gif',                  desc: '×2 EXP from kills for 5 minutes' },
  { id: 'loot_boost',    label: 'Double Loot (5 min)',    sprite: 'sprites/loot/loot_boost.png',                desc: '×2 gold, essences & mats for 5 minutes' },
];

// Daily rewards — bigger/longer versions
const DAILY_ITEMS = [
  { id: 'ultimate_gold_pouch', label: 'Ultimate Gold Pouch',    sprite: 'sprites/loot/ultimate_gold_pouch.gif',       desc: 'Gold equal to 1000 × your level (goes to Loot tab)' },
  { id: 'ultimate_exp_gem',    label: 'Ultimate Exp Gem',        sprite: 'sprites/loot/ultimate_experience_shard.gif', desc: '75% of XP needed for next level (goes to Loot tab)' },
  { id: 'big_ess_pack',        label: 'Big Essence Pack',        sprite: 'sprites/loot/essence_pack.gif',              desc: '+10💚 +7💙 +5💛 +3❤️ essence' },
  { id: 'big_forge_pack',      label: 'Big Forging Pack',        sprite: 'sprites/loot/forging_pack.gif',              desc: '+5 Iron Ore, +5 Soul Orb, +5 Magic Sulphur' },
  { id: 'big_alchemist_bag',   label: 'Large Alchemist Bag',     sprite: 'sprites/loot/alchemist_bag.gif',             desc: '1× each: Large Wealth, Wisdom & Swiftness potion' },
  { id: 'atk_boost_long',      label: 'Attack Boost (60 min)',   sprite: 'sprites/loot/atk_boost.gif',                 desc: '+15% archer attack for 60 minutes' },
  { id: 'big_rune_pack',       label: 'Large Rune Pack',         sprite: 'sprites/loot/rune_backpack.gif',             desc: '20× LMM + 10× HMM + 5× SD rune' },
  { id: 'cdr_boost_long',      label: 'CDR Boost (60 min)',      sprite: 'sprites/loot/cdr_boost.png',                 desc: '-15% all cooldowns for 60 minutes' },
  { id: 'dmg_boost_long',      label: 'Damage Boost (60 min)',   sprite: 'sprites/loot/dmg_boost.png',                 desc: '+15% click & archer damage for 60 minutes' },
  { id: 'exp_boost_long',      label: 'Double EXP (60 min)',     sprite: 'sprites/loot/exp_boost.gif',                  desc: '×2 EXP from kills for 60 minutes' },
  { id: 'loot_boost_long',     label: 'Double Loot (60 min)',    sprite: 'sprites/loot/loot_boost.png',                desc: '×2 gold, essences & mats for 60 minutes' },
];

// Kept for backward compatibility (roulette uses _currentItems)
const REWARD_ITEMS = HOURLY_ITEMS;
const ITEM_INDEX   = Object.fromEntries(HOURLY_ITEMS.map((r, i) => [r.id, i]));

// Rarity configuration (same weights for hourly and daily)
const _RARITY = [
  { label: 'Common',   cls: 'rarity-common',   pct: '25%' },
  { label: 'Common',   cls: 'rarity-common',   pct: '25%' },
  { label: 'Uncommon', cls: 'rarity-uncommon', pct: '15%' },
  { label: 'Uncommon', cls: 'rarity-uncommon', pct: '15%' },
  { label: 'Rare',     cls: 'rarity-rare',     pct: '5%'  },
  { label: 'Rare',     cls: 'rarity-rare',     pct: '5%'  },
  { label: 'Rare',     cls: 'rarity-rare',     pct: '5%'  },
  { label: 'Epic',     cls: 'rarity-epic',     pct: '2%'  },
  { label: 'Epic',     cls: 'rarity-epic',     pct: '2%'  },
  { label: 'Legendary',cls: 'rarity-legendary',pct: '1%'  },
];

// Roulette geometry
const ITEM_W     = 80;   // px per slot
const VISIBLE    = 5;    // slots shown at once
const REPS       = 5;    // how many full repetitions to show before stop
const WIN_REP    = 3;    // which repetition contains the winner (0-indexed)

// Helper: pick item list for the active tab
function _getItemsFor(type) { return type === 'daily' ? DAILY_ITEMS : HOURLY_ITEMS; }

// Module-level state
let _hourlyNextAt  = 0;   // unix ms when next hourly claim is available
let _dailyNextAt   = 0;   // unix ms when next daily claim is available
let _cdInterval    = null;
let _currentItems  = HOURLY_ITEMS; // set when tab is activated

// Countdown tick helpers
let _countdownInterval = null;

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Initialise with the last claimed timestamps from the server (unix seconds).
 * @param {number} hourlyClaimedAt   Unix timestamp (seconds) of last hourly claim
 * @param {number} dailyClaimedAt    Unix timestamp (seconds) of last daily claim
 */
export function initRewards(hourlyClaimedAt, dailyClaimedAt) {
  _hourlyNextAt = (hourlyClaimedAt + 3600) * 1000;    // 1 hour
  _dailyNextAt  = (dailyClaimedAt  + 86400) * 1000;   // 24 hours
  _startCountdown();
}

/**
 * Update nav button based on remaining cooldowns.
 * Called externally on a tick (e.g. from refreshNavCol).
 */
export function refreshRewardBtn() {
  const btn = document.getElementById('nav-rewards');
  if (!btn) return;

  // Show/hide based on level requirement
  if ((player.level || 0) < 8) { btn.style.display = 'none'; return; }
  btn.style.display = '';

  const now      = Date.now();
  const hReady   = now >= _hourlyNextAt;
  const dReady   = now >= _dailyNextAt;
  const anyReady = hReady || dReady;
  btn.classList.toggle('nav-glow', anyReady);

  const cd = document.getElementById('nav-rewards-cd');
  if (!cd) return;
  if (anyReady) {
    cd.style.display = 'none';
  } else {
    const nextMs  = Math.min(_hourlyNextAt, _dailyNextAt);
    const left    = Math.max(0, nextMs - now);
    cd.textContent = _fmtCountdown(left);
    cd.style.display = '';
  }
}

/**
 * Open the rewards modal. Called when the player clicks the nav button.
 * @param {function(string, string): Promise<{reward:string, nextAt:number}>} apiFn
 *   Function that calls the server: apiFn(type) → {reward, nextAt}
 * @param {function(string): void} onCollect
 *   Called when the player clicks COLLECT, after the roulette ends. Receives rewardId.
 */
export function openRewardsModal(apiFn, onCollect) {
  // Remove existing modal if any
  document.getElementById('rewards-modal')?.remove();
  _currentItems = HOURLY_ITEMS; // default to hourly items

  const now       = Date.now();
  const hReady    = now >= _hourlyNextAt;
  const dReady    = now >= _dailyNextAt;

  const modal = document.createElement('div');
  modal.id        = 'rewards-modal';
  modal.className = 'rewards-modal';
  modal.innerHTML = `
    <div class="rewards-panel">
      <button class="rewards-close-btn" id="rewards-close" title="Close">✕</button>
      <h2 class="rewards-title">🎁 Rewards</h2>
      <div class="rewards-tabs">
        <button class="rewards-tab ${hReady ? 'reward-ready' : ''}" id="rtab-hourly" data-type="hourly">
          ⏰ Hourly${hReady ? ' <span class="reward-badge">READY</span>' : ''}
        </button>
        <button class="rewards-tab ${dReady ? 'reward-ready' : ''}" id="rtab-daily" data-type="daily">
          📅 Daily${dReady ? ' <span class="reward-badge">READY</span>' : ''}
        </button>
      </div>
      <div id="rewards-content" class="rewards-content">
        ${_buildTabContent('hourly', hReady, _hourlyNextAt)}
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  // Tab switching
  modal.querySelector('#rtab-hourly').addEventListener('click', () => {
    _setTab('hourly', hReady, _hourlyNextAt);
    modal.querySelector('#rtab-hourly').classList.add('active');
    modal.querySelector('#rtab-daily').classList.remove('active');
  });
  modal.querySelector('#rtab-daily').addEventListener('click', () => {
    _setTab('daily', dReady, _dailyNextAt);
    modal.querySelector('#rtab-daily').classList.add('active');
    modal.querySelector('#rtab-hourly').classList.remove('active');
  });
  modal.querySelector('#rtab-hourly').classList.add('active');

  // Close button and backdrop click
  modal.querySelector('#rewards-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });

  // Claim button handler (delegated)
  modal.addEventListener('click', async e => {
    const btn = e.target.closest('.reward-claim-btn');
    if (!btn || btn.disabled) return;
    const type = btn.dataset.type;
    btn.disabled = true;
    btn.textContent = '⏳ Rolling...';

    let result;
    try {
      result = await apiFn(type);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = '🎲 Claim';
      _showRewardError(err.message || 'Server error. Try again.');
      return;
    }

    const { reward, nextAt } = result;
    // Update local cooldown immediately
    if (type === 'hourly') _hourlyNextAt = nextAt * 1000;
    else                   _dailyNextAt  = nextAt * 1000;

    // Run the roulette animation then reveal COLLECT
    _runRoulette(reward, () => {
      _showCollectButton(reward, type, onCollect);
    });
  });
}

// ── Internal helpers ─────────────────────────────────────────────────────────

function _setTab(type, ready, nextAt) {
  _currentItems = _getItemsFor(type);
  const content = document.getElementById('rewards-content');
  if (content) content.innerHTML = _buildTabContent(type, ready, nextAt);
}

function _buildTabContent(type, ready, nextAt) {
  const label = type === 'hourly' ? 'Hourly' : 'Daily';
  const items = _getItemsFor(type);
  if (ready) {
    return `
      <p class="rewards-desc">Spin the wheel to claim your <b>${label} Reward</b>!</p>
      <div class="roulette-container" id="roulette-container">
        ${_buildRouletteStrip(items)}
      </div>
      <div id="reward-result-area" class="reward-result-area"></div>
      <button class="reward-claim-btn" data-type="${type}">🎲 Claim ${label} Reward</button>
      ${_buildPrizePool(type)}
    `;
  }
  const msLeft = Math.max(0, nextAt - Date.now());
  return `
    <p class="rewards-desc">Your <b>${label} Reward</b> will be available in:</p>
    <div class="reward-countdown">${_fmtCountdown(msLeft)}</div>
    <p class="rewards-subdesc">Come back soon!</p>
    <div class="roulette-container roulette-preview" id="roulette-container">
      ${_buildRouletteStrip(items)}
    </div>
    ${_buildPrizePool(type)}
  `;
}

function _buildRouletteStrip(items) {
  const allItems = [];
  for (let r = 0; r < REPS; r++) for (const item of items) allItems.push(item);
  const itemsHtml = allItems.map((item, i) => `
    <div class="roulette-item" data-idx="${i}">
      <div class="roulette-icon-wrap">
        <img src="${item.sprite}" class="roulette-item-sprite" alt="${item.label}" title="${item.label}">
      </div>
      <span class="roulette-item-label">${item.label}</span>
    </div>
  `).join('');
  return `
    <div class="roulette-window">
      <div class="roulette-strip" id="roulette-strip">${itemsHtml}</div>
      <div class="roulette-pointer"></div>
    </div>
  `;
}

function _buildPrizePool(type) {
  const items = _getItemsFor(type);
  const rows = items.map((item, i) => {
    const r = _RARITY[i] || { label: '?', cls: 'rarity-common', pct: '?' };
    return `<div class="prize-pool-row">
      <div class="prize-pool-icon-wrap"><img src="${item.sprite}" class="prize-pool-sprite" alt="${item.label}"></div>
      <span class="prize-pool-name">${item.label}</span>
      <span class="prize-pool-rarity ${r.cls}">${r.label} (${r.pct})</span>
    </div>`;
  }).join('');
  return `<details class="prize-pool-details"><summary class="prize-pool-summary">ℹ️ Prize Pool</summary><div class="prize-pool-grid">${rows}</div></details>`;
}

function _runRoulette(rewardId, onDone) {
  const strip     = document.getElementById('roulette-strip');
  if (!strip) { onDone(); return; }

  const winnerIdx = _currentItems.findIndex(i => i.id === rewardId);
  const safeIdx   = winnerIdx < 0 ? 0 : winnerIdx;
  // Land on the winner in WIN_REP repetition (WIN_REP = 3, 0-indexed)
  const stripIdx  = WIN_REP * _currentItems.length + safeIdx;
  // Center the winner: offset = stripIdx * ITEM_W − (VISIBLE/2 − 0.5) * ITEM_W
  const targetX   = stripIdx * ITEM_W - Math.floor(VISIBLE / 2) * ITEM_W;

  strip.style.transition = 'none';
  strip.style.transform  = 'translateX(0)';

  // Force reflow then animate
  void strip.offsetWidth;
  strip.style.transition = `transform 3.2s cubic-bezier(0.12, 0.8, 0.25, 1)`;
  strip.style.transform  = `translateX(-${targetX}px)`;

  // Highlight winner after animation
  strip.addEventListener('transitionend', () => {
    const items = strip.querySelectorAll('.roulette-item');
    if (items[stripIdx]) items[stripIdx].classList.add('roulette-winner');
    onDone();
  }, { once: true });
}

function _showCollectButton(rewardId, type, onCollect) {
  const area = document.getElementById('reward-result-area');
  if (!area) return;
  const item = _currentItems.find(i => i.id === rewardId);
  if (!item) return;
  area.innerHTML = `
    <div class="reward-won">
      <div class="reward-icon-wrap"><img src="${item.sprite}" class="reward-won-sprite" alt="${item.label}"></div>
      <div class="reward-won-info">
        <div class="reward-won-label">${item.label}</div>
        <div class="reward-won-desc">${item.desc}</div>
      </div>
    </div>
    <button class="reward-collect-btn" id="reward-collect-btn">✔ Collect</button>
  `;
  document.getElementById('reward-collect-btn').addEventListener('click', () => {
    onCollect(rewardId);
    // Update tab to show cooldown, refresh button
    const modal = document.getElementById('rewards-modal');
    if (modal) {
      const now = Date.now();
      const nextAt = type === 'hourly' ? _hourlyNextAt : _dailyNextAt;
      _setTab(type, false, nextAt);
      // Update tab button
      const tabBtn = modal.querySelector(`#rtab-${type}`);
      if (tabBtn) {
        tabBtn.classList.remove('reward-ready');
        tabBtn.innerHTML = type === 'hourly' ? '⏰ Hourly' : '📅 Daily';
      }
    }
    refreshRewardBtn();
  }, { once: true });
}

function _showRewardError(msg) {
  const area = document.getElementById('reward-result-area');
  if (area) {
    area.innerHTML = `<p class="reward-error">⚠ ${msg}</p>`;
  }
}

function _fmtCountdown(ms) {
  if (ms <= 0) return 'NOW';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function _startCountdown() {
  if (_cdInterval) clearInterval(_cdInterval);
  _cdInterval = setInterval(() => {
    refreshRewardBtn();
    // Also refresh open modal countdown if visible
    const cd = document.querySelector('.reward-countdown');
    if (cd) {
      const activeTab = document.querySelector('.rewards-tab.active');
      if (activeTab) {
        const type   = activeTab.dataset.type;
        const nextAt = type === 'hourly' ? _hourlyNextAt : _dailyNextAt;
        const left   = Math.max(0, nextAt - Date.now());
        cd.textContent = _fmtCountdown(left);
        // Auto-refresh tab to show claim button when ready
        if (left <= 0) {
          const ready = true;
          _setTab(type, ready, nextAt);
          activeTab.innerHTML = `${type === 'hourly' ? '⏰ Hourly' : '📅 Daily'} <span class="reward-badge">READY</span>`;
          activeTab.classList.add('reward-ready');
        }
      }
    }
  }, 1000);
}
