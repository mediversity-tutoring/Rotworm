/**
 * Rotworm Killer 3.0 — Scoreboard & Personal Stats Panel
 *
 * Two tabs:
 *   🏆 Scoreboard  — fetches /api/scoreboard, sortable by level/gold/kills
 *   📊 My Stats    — session rates (kills/min, gold/min, exp/min) + all-time totals
 */

import { player, fmt } from '../systems/player.js';

// ── Session tracking ──────────────────────────────────────────────────────────
let _sessionStart   = 0;
let _sessionKills   = 0;
let _sessionExp     = 0;
let _sessionGold    = 0;
let _sessionClicks  = 0;
let _username       = '';

export function setScoreboardUsername(name) { _username = name; }

export function initSessionStats() {
  _sessionStart = Date.now();
  _sessionKills = 0;
  _sessionExp   = 0;
  _sessionGold  = 0;
  _sessionClicks = 0;
}

export function recordSessionKill()       { _sessionKills  += 1; }
export function recordSessionExp(amount)  { _sessionExp    += amount; }
export function recordSessionGold(amount) { _sessionGold   += amount; }
export function recordSessionClick()      { _sessionClicks += 1; }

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

// ── My Stats tab ──────────────────────────────────────────────────────────────
function _renderStats() {
  const body = document.getElementById('sc-body');
  if (!body) return;

  const elapsed   = Math.max(1, (Date.now() - _sessionStart) / 60_000); // minutes
  const kpm       = (_sessionKills / elapsed).toFixed(1);
  const cpm       = (_sessionClicks / elapsed).toFixed(1);
  const gpm       = fmt(Math.round(_sessionGold  / elapsed));
  const epm       = fmt(Math.round(_sessionExp   / elapsed));
  const sessTime  = _fmtDuration((Date.now() - _sessionStart) / 1000);

  body.innerHTML = `
    <div class="sc-stats-section">
      <div class="sc-stats-title">Session (${sessTime})</div>
      <div class="sc-stat-row"><span class="sc-stat-label">Kills / min</span><span class="sc-stat-val">${kpm}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Clicks / min</span><span class="sc-stat-val">${cpm}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Gold / min</span><span class="sc-stat-val">${gpm}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">EXP / min</span><span class="sc-stat-val">${epm}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total kills (session)</span><span class="sc-stat-val">${fmt(_sessionKills)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total clicks (session)</span><span class="sc-stat-val">${fmt(_sessionClicks)}</span></div>
    </div>
    <div class="sc-stats-section">
      <div class="sc-stats-title">All-Time</div>
      <div class="sc-stat-row"><span class="sc-stat-label">Level</span><span class="sc-stat-val">${fmt(player.level)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total kills</span><span class="sc-stat-val">${fmt(player.totalKills ?? 0)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total clicks</span><span class="sc-stat-val">${fmt(player.totalClicks ?? 0)}</span></div>
      <div class="sc-stat-row"><span class="sc-stat-label">Total gold earned</span><span class="sc-stat-val">${fmt(player.totalGold ?? 0)}</span></div>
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
