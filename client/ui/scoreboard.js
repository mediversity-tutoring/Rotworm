/**
 * Rotworm Killer 3.0 — Scoreboard & Personal Stats Panel
 *
 * Two tabs:
 *   🏆 Scoreboard  — fetches /api/scoreboard, sortable by level/gold/kills
 *   📊 My Stats    — all-time records + owned items (rates shown on monster-screen overlay)
 */

import { player, fmt } from '../systems/player.js';
import {
  manualAttackCooldown, clickDmgMult,
  archerEnabled, archerCooldown, archerDmgPct, archerCritChance, archerDualChance, archerTripleChance, archerRainChance,
  missileEnabled, missileCooldown,
  fireballEnabled, fireballDmgPct, fireballCooldown, hellsCoreChance,
  bloodRageEnabled, bloodRageDmgBonus,
  suddenDeathEnabled, suddenDeathChance,
  goldMult, expMult, materialDropMult, potionDurationMult,
  bossSpawnBonus, hellTokenDropEnabled, hellTokenDropChances,
} from '../systems/skills.js';
import { getSwiftnessCDR } from '../systems/potions.js';

// ── Session tracking ──────────────────────────────────────────────────────────
let _sessionStart      = 0;
let _sessionKills      = 0;
let _sessionBossKills  = 0;
let _sessionUberKills  = 0;
let _sessionExp        = 0;
let _sessionGold       = 0;
let _sessionClicks     = 0;
let _username          = '';

export function setScoreboardUsername(name) { _username = name; }

export function initSessionStats() {
  _sessionStart     = Date.now();
  _sessionKills     = 0;
  _sessionBossKills = 0;
  _sessionUberKills = 0;
  _sessionExp       = 0;
  _sessionGold      = 0;
  _sessionClicks    = 0;
}

export function recordSessionKill()       { _sessionKills      += 1; }
export function recordSessionBossKill()   { _sessionBossKills  += 1; }
export function recordSessionUberKill()   { _sessionUberKills  += 1; }
export function recordSessionExp(amount)  { _sessionExp        += amount; }
export function recordSessionGold(amount) { _sessionGold       += amount; }
export function recordSessionClick()      { _sessionClicks     += 1; }

// ── Rate overlay (top-right of monster screen) ───────────────────────────────
export function buildRateOverlay(board) {
  const el     = document.createElement('div');
  el.id        = 'rate-overlay';
  board.appendChild(el);
}

export function refreshRateOverlay() {
  const el = document.getElementById('rate-overlay');
  if (!el) return;
  const elapsed = Math.max(1, (Date.now() - _sessionStart) / 60_000);
  el.innerHTML = [
    `<div>⚔ ${(_sessionKills  / elapsed).toFixed(1)}<span class="ro-unit">/min kills</span></div>`,
    `<div>💰 ${fmt(Math.round(_sessionGold  / elapsed))}<span class="ro-unit">/min gp</span></div>`,
    `<div>✨ ${fmt(Math.round(_sessionExp   / elapsed))}<span class="ro-unit">/min exp</span></div>`,
    `<div>🖱 ${(_sessionClicks / elapsed).toFixed(1)}<span class="ro-unit">/min clicks</span></div>`,
  ].join('');
}

// ── Panel state ───────────────────────────────────────────────────────────────
let _open       = false;
let _activeTab  = 'score';  // 'score' | 'stats'
let _sortBy     = 'level';  // 'level' | 'total_gold' | 'total_kills' | 'total_clicks'
let _scoreData  = [];
let _scoreCacheTime = 0;   // timestamp of last fetch
let _scoreCacheSort = '';  // sort key of cached data
const SCORE_CACHE_MS = 30_000; // cache scoreboard for 30s

export function toggleScoreboard(force) {
  _open = (force !== undefined) ? !!force : !_open;
  const panel = document.getElementById('scoreboard-panel');
  if (!panel) return _open;
  panel.classList.toggle('open', _open);
  if (_open) _switchTab(_activeTab);
  return _open;
}

// ── Build ─────────────────────────────────────────────────────────────────────
export function buildScoreboardPanel() {
  const panel = document.createElement('div');
  panel.id        = 'scoreboard-panel';
  panel.innerHTML = `
    <div class="sc-header">
      <span class="sc-title">Leaderboard</span>
      <button class="sc-close-btn" id="sc-close">✕</button>
    </div>
    <div class="sc-tabs">
      <button class="sc-tab active" id="sc-tab-score" data-tab="score">🏆 Score</button>
      <button class="sc-tab"        id="sc-tab-stats" data-tab="stats">📊 My Stats</button>
    </div>
    <div class="sc-body" id="sc-body"></div>
  `;
  document.body.appendChild(panel);

  document.getElementById('sc-close').addEventListener('click', () => {
    toggleScoreboard(false);
    document.getElementById('nav-score')?.classList.remove('active');
  });

  panel.querySelectorAll('.sc-tab').forEach(btn => {
    btn.addEventListener('click', () => _switchTab(btn.dataset.tab));
  });
}

function _switchTab(tab) {
  _activeTab = tab;
  document.querySelectorAll('.sc-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  if (tab === 'score') _renderScoreboard();
  else                 _renderStats();
}

// ── Scoreboard tab ────────────────────────────────────────────────────────────
async function _renderScoreboard() {
  const body = document.getElementById('sc-body');
  if (!body) return;
  body.innerHTML = `
    <div class="sc-sort-row">
      Sort by:
      <button class="sc-sort-btn${_sortBy === 'level'        ? ' active' : ''}" data-sort="level">Level</button>
      <button class="sc-sort-btn${_sortBy === 'total_gold'   ? ' active' : ''}" data-sort="total_gold">Gold</button>
      <button class="sc-sort-btn${_sortBy === 'total_kills'  ? ' active' : ''}" data-sort="total_kills">Kills</button>
      <button class="sc-sort-btn${_sortBy === 'total_clicks' ? ' active' : ''}" data-sort="total_clicks">Clicks</button>
    </div>
    <div id="sc-table-wrap"><div class="sc-loading">Loading…</div></div>
  `;

  body.querySelectorAll('.sc-sort-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _sortBy = btn.dataset.sort;
      _renderScoreboard();
    });
  });

  const now = Date.now();
  if (_scoreCacheSort !== _sortBy || now - _scoreCacheTime > SCORE_CACHE_MS) {
    try {
      const res  = await fetch(`/api/scoreboard?sort=${_sortBy}`);
      const data = await res.json();
      _scoreData      = data.rows || [];
      _scoreCacheTime = now;
      _scoreCacheSort = _sortBy;
    } catch (_) {
      document.getElementById('sc-table-wrap').innerHTML = '<div class="sc-error">Failed to load data.</div>';
      return;
    }
  }

  const wrap = document.getElementById('sc-table-wrap');
  if (!wrap) return;

  // Non-ladder players are not included in the scoreboard
  if (player.ladder === 0) {
    wrap.innerHTML = `<div class="sc-nonladder">
      <div class="sc-nonladder-icon">🔒</div>
      <div class="sc-nonladder-title">Non-Ladder Player</div>
      <div class="sc-nonladder-msg">Non-Ladder Players do not participate in Highscores.<br>Your progress is private and will never appear here.</div>
    </div>`;
    return;
  }

  if (_scoreData.length === 0) {
    wrap.innerHTML = '<div class="sc-empty">No entries yet. Be the first!</div>';
    return;
  }

  const rows = _scoreData.map((r, i) => {
    const isSelf = r.username === _username;
    return `<tr class="${isSelf ? 'sc-self' : ''}">
      <td class="sc-rank">${i + 1}</td>
      <td class="sc-name">${_escHtml(r.username)}</td>
      <td class="sc-val">${fmt(r.level)}</td>
      <td class="sc-val">${fmt(r.total_gold)}</td>
      <td class="sc-val">${fmt(r.total_kills)}</td>
      <td class="sc-val">${fmt(r.total_clicks)}</td>
    </tr>`;
  }).join('');

  wrap.innerHTML = `
    <table class="sc-table">
      <thead><tr>
        <th>#</th><th>Player</th>
        <th class="${_sortBy === 'level'        ? 'sc-sorted' : ''}">Level</th>
        <th class="${_sortBy === 'total_gold'   ? 'sc-sorted' : ''}">Gold</th>
        <th class="${_sortBy === 'total_kills'  ? 'sc-sorted' : ''}">Kills</th>
        <th class="${_sortBy === 'total_clicks' ? 'sc-sorted' : ''}">Clicks</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

// ── Bonus section helper ──────────────────────────────────────────────────────
function _bRow(label, value) {
  return `<div class="sc-stat-row"><span class="sc-stat-label">${label}</span><span class="sc-stat-val">${value}</span></div>`;
}

function _buildBonusSection() {
  const rows = [];
  const slv  = id => (player.skillLevels?.[id] ?? 0);

  const cdr = getSwiftnessCDR();
  if (cdr > 0) rows.push(_bRow('⚗ Swiftness (potion)', `−${Math.round(cdr * 100)}% all CDs`));
  rows.push(_bRow('Click speed', `800ms (fixed)`));
  if (clickDmgMult() > 1.001) rows.push(_bRow('Click DMG', `+${Math.round((clickDmgMult() - 1) * 100)}%`));

  // Summoning (S1-S6)
  rows.push(_bRow('S1 Archer CD',  `${archerCooldown()}ms`));
  if (slv('2') > 0) rows.push(_bRow('S2 Archer DMG',   `${Math.round(archerDmgPct() * 100)}% weapon`));
  if (slv('3') > 0) rows.push(_bRow('S3 Archer Crit',  `${Math.round(archerCritChance() * 100)}% crit chance`));
  if (slv('4') > 0) rows.push(_bRow('S4 Dual Crossbow',`${Math.round(archerDualChance() * 100)}% dual hit`));
  if (slv('5') > 0) rows.push(_bRow('S5 Rain of Bolts',`${Math.round(archerRainChance() * 100)}% rain proc`));
  if (slv('6') > 0) rows.push(_bRow('S6 Triple Bolt',  `${Math.round(archerTripleChance() * 100)}% triple hit`));

  // Offensive Spells (S7-S12)
  if (missileEnabled())  rows.push(_bRow('S7 HMM CD',       `${(missileCooldown() / 1000).toFixed(1)}s`));
  if (fireballEnabled()) rows.push(_bRow('S8 Fireball DMG', `${Math.round(fireballDmgPct() * 100)}% HP`));
  if (fireballEnabled()) rows.push(_bRow('S8 Fireball CD',  `${(fireballCooldown() / 1000).toFixed(1)}s`));
  if (slv('10') > 0)     rows.push(_bRow("S10 Hell's Core", `${Math.round(hellsCoreChance() * 100)}% chance`));
  if (bloodRageEnabled()) rows.push(_bRow('S11 Blood Rage', `+${Math.round(bloodRageDmgBonus() * 100)}% dmg burst every 60s`));
  if (suddenDeathEnabled()) rows.push(_bRow('S12 Sudden Death', `${(suddenDeathChance() * 100).toFixed(1)}% passive`));

  const gm = goldMult();
  const em = expMult();
  if (gm > 1.001) rows.push(_bRow('E1 Gold mult',    `×${gm.toFixed(2)}`));
  if (em > 1.001) rows.push(_bRow('E2 EXP mult',     `×${em.toFixed(2)}`));
  if (slv('15') > 0) rows.push(_bRow('E3 Drop rate', `×${materialDropMult().toFixed(2)}`));
  if (slv('16') > 0) rows.push(_bRow('E4 Potion dur',`×${potionDurationMult().toFixed(2)}`));

  const bsp = bossSpawnBonus();
  if (bsp.boss > 0.0001 || bsp.uber > 0.0001) {
    rows.push(_bRow('E5 Boss spawn', `+${(bsp.boss * 100).toFixed(2)}pp boss / +${(bsp.uber * 100).toFixed(2)}pp uber`));
  }
  if (hellTokenDropEnabled()) {
    const htc = hellTokenDropChances();
    rows.push(_bRow('E6 Hell Forge', `Boss ${Math.round(htc.boss * 100)}% · Uber ${Math.round(htc.uber * 100)}% token drop`));
  }

  if (rows.length === 0) {
    rows.push('<div class="sc-stat-row"><span class="sc-stat-label" style="color:#777">Level up skills to see bonuses here!</span></div>');
  }

  return rows.join('\n      ');
}

// ── My Stats tab ──────────────────────────────────────────────────────────────
function _renderStats() {
  const body = document.getElementById('sc-body');
  if (!body) return;

  const sessTime  = _fmtDuration((Date.now() - _sessionStart) / 1000);
  const ess       = player.essences || {};

  body.innerHTML = `
    <div class="sc-stats-section">
      <div class="sc-stats-title">This Session (${sessTime})</div>
      <div class="sc-stat-row"><span class="sc-stat-label">Kills</span><span class="sc-stat-val">${fmt(_sessionKills)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Boss kills</span><span class="sc-stat-val">${fmt(_sessionBossKills)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Uber boss kills</span><span class="sc-stat-val">${fmt(_sessionUberKills)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Gold earned</span><span class="sc-stat-val">${fmt(_sessionGold)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Exp earned</span><span class="sc-stat-val">${fmt(_sessionExp)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Clicks</span><span class="sc-stat-val">${fmt(_sessionClicks)}</span></div>
    </div>
    <div class="sc-stats-section">
      <div class="sc-stats-title">All-Time Records</div>
      <div class="sc-stat-row"><span class="sc-stat-label">Level</span><span class="sc-stat-val">${fmt(player.level)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total kills</span><span class="sc-stat-val">${fmt(player.totalKills ?? 0)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Boss kills</span><span class="sc-stat-val">${fmt(player.totalBossKills ?? 0)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Uber boss kills</span><span class="sc-stat-val">${fmt(player.totalUberKills ?? 0)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total gold earned</span><span class="sc-stat-val">${fmt(player.totalGold ?? 0)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total clicks</span><span class="sc-stat-val">${fmt(player.totalClicks ?? 0)}</span></div>
    </div>
    <div class="sc-stats-section">
      <div class="sc-stats-title">Owned</div>
      <div class="sc-stat-row"><span class="sc-stat-label">Gold</span><span class="sc-stat-val">${fmt(player.gold ?? 0)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Essences</span><span class="sc-stat-val">
        <span style="color:#44cc44">💚 ${fmt(ess.green ?? 0)}</span>
        &nbsp;<span style="color:#4488ff">💙 ${fmt(ess.blue ?? 0)}</span>
        &nbsp;<span style="color:#ffcc00">💛 ${fmt(ess.yellow ?? 0)}</span>
        &nbsp;<span style="color:#ff4444">❤ ${fmt(ess.red ?? 0)}</span>
      </span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Boss Cores</span><span class="sc-stat-val">${fmt(player.bossCores ?? 0)} 🔮</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Uber Cores</span><span class="sc-stat-val">${fmt(player.uberCores ?? 0)} 💜</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Hell Tokens</span><span class="sc-stat-val">${fmt(player.hellTokens ?? 0)} 🪙</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Hell Forge SP</span><span class="sc-stat-val">${fmt(player.hellForgeSp ?? 0)} / 5</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Respec SP</span><span class="sc-stat-val">${fmt(player.respecSp ?? 0)}</span></div>
    </div>
    <div class="sc-stats-section">
      <div class="sc-stats-title">Active Bonuses</div>
      ${_buildBonusSection()}
    </div>
  `;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function _fmtDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function _escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
