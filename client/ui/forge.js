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
    if (key === 'flat')  effect = `+${d.minBonus}&nbsp;min / +${d.maxBonus}&nbsp;max flat damage (click &amp; archer)`;
    if (key === 'pct')   effect = [
      `+${(d.cb  * 100).toFixed(0)}% Crushing Blows`,
      `+${(d.gfb * 100).toFixed(1)}% Fireball dmg`,
      `+${(d.hc  * 100).toFixed(1)}% Hell's Core chance`,
      `+${(d.dp  * 100).toFixed(0)}% Deadly Precision`,
      `+${(d.gs  * 100).toFixed(1)}% Groundshaker`,
      `+${(d.sd  * 100).toFixed(1)}% Sudden Death`,
    ].join(' &nbsp;·&nbsp; ');
    if (key === 'econ')  effect = [
      `+${(d.gold * 100).toFixed(0)}% gold`,
      `+${(d.exp  * 100).toFixed(1)}% exp`,
      `+${(d.boss * 100).toFixed(1)}% boss spawn`,
      `+${(d.ess  * 100).toFixed(0)}% essence drop`,
      `+${(d.pot  * 100).toFixed(1)}% potion duration`,
    ].join(' &nbsp;·&nbsp; ');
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
    if (key === 'pct')   nextLine = `Next: +${(nd.cb*100).toFixed(0)}% CB · +${(nd.gfb*100).toFixed(1)}% GFB · +${(nd.hc*100).toFixed(1)}% HC · +${(nd.dp*100).toFixed(0)}% DP · +${(nd.gs*100).toFixed(1)}% GS · +${(nd.sd*100).toFixed(1)}% SD`;
    if (key === 'econ')  nextLine = `Next: +${(nd.gold*100).toFixed(0)}% gold · +${(nd.exp*100).toFixed(1)}% exp · +${(nd.boss*100).toFixed(1)}% boss · +${(nd.ess*100).toFixed(0)}% ess · +${(nd.pot*100).toFixed(1)}% pot`;
  }

  return `
    <div class="forge-slot">
      <div class="forge-slot-header">${icon} ${label} <span class="forge-lv">lv ${lv}/10</span></div>
      <div class="forge-effect">${effect}</div>
      ${nextLine ? `<div class="forge-next">${nextLine}</div>` : ''}
      ${footer}
    </div>
  `;
}
