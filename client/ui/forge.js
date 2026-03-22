/**
 * Rotworm Killer 3.0 — Forge Panel UI
 * Rendered into the 🔨 Forge tab of the Crafting panel.
 */

import { player, fmt } from '../systems/player.js';
import {
  getForgeFlatLevel, getForgePctLevel, getForgeEconLevel,
  getIronOre, getSoulOrb, getMagicSulphur,
  canForgeFlat, canForgePct, canForgeEcon,
  forgeFlat, forgePct, forgeEcon,
} from '../systems/forge.js';
import { FORGE_FLAT_DATA, FORGE_PCT_DATA, FORGE_ECON_DATA, FORGE_LEVEL_COSTS } from '../data/forge.js';
import { saveNow } from '../systems/save.js';

export function renderForgeBody(container) {
  if (!container) return;
  container.innerHTML = _html();
  container.querySelector('#forge-btn-flat')?.addEventListener('click', () => {
    if (forgeFlat()) { saveNow(true); renderForgeBody(container); }
  });
  container.querySelector('#forge-btn-pct')?.addEventListener('click', () => {
    if (forgePct()) { saveNow(true); renderForgeBody(container); }
  });
  container.querySelector('#forge-btn-econ')?.addEventListener('click', () => {
    if (forgeEcon()) { saveNow(true); renderForgeBody(container); }
  });
  // Wire up "View all levels" toggle buttons
  container.querySelectorAll('.forge-levels-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const body   = btn.nextElementSibling;
      const isOpen = body.style.display === 'block';
      body.style.display = isOpen ? 'none' : 'block';
      btn.textContent    = isOpen ? '▸ 📋 View all 10 levels' : '▾ 📋 Hide level table';
    });
  });
}

function _html() {
  const ore      = getIronOre();
  const orb      = getSoulOrb();
  const sulphur  = getMagicSulphur();
  const bossCores = player.bossCores ?? 0;
  const uberCores = player.uberCores ?? 0;

  return `
    <div class="forge-materials">
      <span>⛏️ <b>${fmt(ore)}</b> Iron Ore</span>
      <span>🫧 <b>${fmt(orb)}</b> Soul Orb</span>
      <span>⚗️ <b>${fmt(sulphur)}</b> Magic Sulphur</span>
      <span>🔮 <b>${fmt(bossCores)}</b> Boss Core</span>
      <span>💜 <b>${fmt(uberCores)}</b> Uber Core</span>
    </div>
    <div class="forge-hint">Forge materials drop from bosses (3%) and uber bosses (5%) · Cores drop at 4% / 2%</div>
    ${_slotHtml('flat',  '🗡️', 'FLAT DAMAGE',   getForgeFlatLevel(), ore,     FORGE_FLAT_DATA)}
    ${_slotHtml('pct',   '🔮', 'MAX % DAMAGE',  getForgePctLevel(),  orb,     FORGE_PCT_DATA)}
    ${_slotHtml('econ',  '💰', 'ECONOMY',       getForgeEconLevel(), sulphur, FORGE_ECON_DATA)}
  `;
}

function _slotHtml(key, icon, label, lv, matCount, data) {
  const isMax = lv >= 10;
  const d     = lv > 0 ? data[lv - 1] : null;
  const nd    = !isMax ? data[lv] : null;
  const c     = !isMax ? FORGE_LEVEL_COSTS[lv] : null;
  const hi    = { flat: '⛏️', pct: '🫧', econ: '⚗️' }[key];

  let effect = '<span class="forge-unforged">— not yet forged —</span>';
  if (lv > 0 && d) {
    if (key === 'flat')  effect = `+${d.minBonus}&nbsp;min / +${d.maxBonus}&nbsp;max flat damage added to every click and archer shot`;
    if (key === 'pct')   effect = [
      `+${(d.cb  * 100).toFixed(0)}% Crushing Blows (click damage)`,
      `+${(d.gfb * 100).toFixed(1)}% Great Fireball damage`,
      `+${(d.hc  * 100).toFixed(1)}% Hell's Core proc chance`,
      `+${(d.dp  * 100).toFixed(0)}% Deadly Precision double-hit`,
      `+${(d.gs  * 100).toFixed(1)}% Groundshaker proc chance`,
      `+${(d.sd  * 100).toFixed(1)}% Sudden Death chance`,
    ].join('<br>');
    if (key === 'econ')  effect = [
      `+${(d.gold * 100).toFixed(0)}% gold from all sources`,
      `+${(d.exp  * 100).toFixed(1)}% experience from all kills`,
      `+${(d.boss * 100).toFixed(1)}% boss spawn chance`,
      `+${(d.ess  * 100).toFixed(0)}% essence drop chance`,
      `+${(d.pot  * 100).toFixed(1)}% potion duration`,
    ].join('<br>');
  }

  let footer = '';
  if (isMax) {
    footer = `<div class="forge-maxed">✨ MAX LEVEL</div>`;
  } else if (nd && c) {
    const matCost = nd.cost;
    const bOK = (player.bossCores  || 0) >= c.bossCores;
    const uOK = c.uberCores === 0 || (player.uberCores || 0) >= c.uberCores;
    const gOK = player.gold >= c.gold;
    const mOK = matCount >= matCost;
    const allOK = mOK && bOK && uOK && gOK;
    const _s = (ok, txt) => ok ? txt : `<span class="forge-need">${txt}</span>`;
    const costs = [
      _s(mOK, `${hi} ${fmt(matCost)}`),
      _s(bOK, `🔮 ${fmt(c.bossCores)}`),
      ...(c.uberCores > 0 ? [_s(uOK, `💜 ${fmt(c.uberCores)}`)] : []),
      _s(gOK, `${fmt(c.gold)} gp`),
    ];
    footer = `
      <div class="forge-cost">${costs.join(' <span class="forge-plus">+</span> ')}</div>
      <button class="forge-btn${allOK ? ' forge-btn-ready' : ' forge-btn-disabled'}" id="forge-btn-${key}">
        ⚒ FORGE → lv ${lv + 1}
      </button>
    `;
  }

  // Next level preview
  let nextLine = '';
  if (!isMax && nd) {
    if (key === 'flat')  nextLine = `Next: +${nd.minBonus} min / +${nd.maxBonus} max flat damage`;
    if (key === 'pct')   nextLine = `Next: Crushing Blows +${(nd.cb*100).toFixed(0)}% · Fireball +${(nd.gfb*100).toFixed(1)}% · Hell's Core +${(nd.hc*100).toFixed(1)}% · Deadly Prec. +${(nd.dp*100).toFixed(0)}% · Groundshaker +${(nd.gs*100).toFixed(1)}% · SD +${(nd.sd*100).toFixed(1)}%`;
    if (key === 'econ')  nextLine = `Next: Gold +${(nd.gold*100).toFixed(0)}% · EXP +${(nd.exp*100).toFixed(1)}% · Boss spawn +${(nd.boss*100).toFixed(1)}% · Essences +${(nd.ess*100).toFixed(0)}% · Potions +${(nd.pot*100).toFixed(1)}%`;
  }

  // All-levels reference table
  const allLevels = _allLevelsHtml(key, lv, data, hi);

  return `
    <div class="forge-slot">
      <div class="forge-slot-header">${icon} ${label} <span class="forge-lv">lv ${lv}/10</span></div>
      <div class="forge-effect">${effect}</div>
      ${nextLine ? `<div class="forge-next">${nextLine}</div>` : ''}
      ${footer}
      ${allLevels}
    </div>
  `;
}

function _allLevelsHtml(key, currentLv, data, matIcon) {
  const rows = data.map((d, i) => {
    const lvNum = i + 1;
    const c = FORGE_LEVEL_COSTS[i];
    let stats;
    if (key === 'flat') {
      stats = `+${d.minBonus} min / +${d.maxBonus} max flat dmg`;
    } else if (key === 'pct') {
      stats = `CB +${(d.cb*100).toFixed(0)}%&nbsp; GFB +${(d.gfb*100).toFixed(1)}%&nbsp; HC +${(d.hc*100).toFixed(1)}%&nbsp; DP +${(d.dp*100).toFixed(0)}%&nbsp; GS +${(d.gs*100).toFixed(1)}%&nbsp; SD +${(d.sd*100).toFixed(1)}%`;
    } else {
      stats = `Gold +${(d.gold*100).toFixed(0)}%&nbsp; EXP +${(d.exp*100).toFixed(1)}%&nbsp; Boss +${(d.boss*100).toFixed(1)}%&nbsp; Ess +${(d.ess*100).toFixed(0)}%&nbsp; Pot +${(d.pot*100).toFixed(1)}%`;
    }
    const uberPart = c.uberCores > 0 ? ` + 💜 ${c.uberCores}` : '';
    const cost = `${matIcon} ${fmt(d.cost)} + 🔮 ${c.bossCores}${uberPart} + ${fmt(c.gold)} gp`;
    const rowClass = lvNum === currentLv ? ' forge-tbl-current' : lvNum < currentLv ? ' forge-tbl-done' : '';
    return `<tr class="forge-tbl-row${rowClass}">
      <td class="forge-tbl-lv">Lv ${lvNum}</td>
      <td class="forge-tbl-stats">${stats}</td>
      <td class="forge-tbl-cost">${cost}</td>
    </tr>`;
  }).join('');

  let header = '';
  if (key === 'pct') {
    header = `<div class="forge-abbr">CB = Crushing Blows &nbsp;·&nbsp; GFB = Great Fireball &nbsp;·&nbsp; HC = Hell's Core &nbsp;·&nbsp; DP = Deadly Precision &nbsp;·&nbsp; GS = Groundshaker &nbsp;·&nbsp; SD = Sudden Death</div>`;
  } else if (key === 'econ') {
    header = `<div class="forge-abbr">Ess = Essence drop rate &nbsp;·&nbsp; Pot = Potion duration &nbsp;·&nbsp; Boss = Boss spawn chance</div>`;
  }

  return `
    <div class="forge-all-levels">
      <button class="forge-levels-toggle-btn">▸ 📋 View all 10 levels</button>
      <div class="forge-levels-body" style="display:none">
        ${header}
        <table class="forge-levels-tbl">
          <thead><tr><th>Level</th><th>Bonus (replaces previous)</th><th>Upgrade cost</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}
