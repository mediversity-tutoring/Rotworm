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
      <span><img src="sprites/loot/iron_ore.gif" class="forge-mat-icon"> <b>${fmt(ore)}</b> Iron Ore</span>
      <span><img src="sprites/loot/soul_orb.gif" class="forge-mat-icon"> <b>${fmt(orb)}</b> Soul Orb</span>
      <span><img src="sprites/loot/magic_sulphur.gif" class="forge-mat-icon"> <b>${fmt(sulphur)}</b> Magic Sulphur</span>
      <span>🔮 <b>${fmt(bossCores)}</b> Boss Core</span>
      <span>💜 <b>${fmt(uberCores)}</b> Uber Core</span>
    </div>
    <div class="forge-hint">Forge materials drop from bosses (30%) and uber bosses (50%) · Cores drop at 40% / 20% · [10× testing rates]</div>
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

  // All-levels tooltip (same hover approach as loot chest items)
  const titleText = _allLevelsTitle(key, lv, data, hi);

  return `
    <div class="forge-slot" title="${titleText}">
      <div class="forge-slot-header">${icon} ${label} <span class="forge-lv">lv ${lv}/10</span> <span class="forge-tooltip-hint">📋 hover for all levels</span></div>
      <div class="forge-effect">${effect}</div>
      ${nextLine ? `<div class="forge-next">${nextLine}</div>` : ''}
      ${footer}
    </div>
  `;
}

function _allLevelsTitle(key, currentLv, data, matIcon) {
  const label = key === 'flat' ? 'FLAT DAMAGE' : key === 'pct' ? 'MAX % DAMAGE' : 'ECONOMY';
  const lines = [`── ${label} — All 10 Levels ──`];
  data.forEach((d, i) => {
    const lvNum = i + 1;
    const c = FORGE_LEVEL_COSTS[i];
    let stats;
    if (key === 'flat') {
      stats = `+${d.minBonus} min / +${d.maxBonus} max flat dmg`;
    } else if (key === 'pct') {
      stats = `CB +${(d.cb*100).toFixed(0)}%  GFB +${(d.gfb*100).toFixed(1)}%  HC +${(d.hc*100).toFixed(1)}%  DP +${(d.dp*100).toFixed(0)}%  GS +${(d.gs*100).toFixed(1)}%  SD +${(d.sd*100).toFixed(1)}%`;
    } else {
      stats = `Gold +${(d.gold*100).toFixed(0)}%  EXP +${(d.exp*100).toFixed(1)}%  Boss +${(d.boss*100).toFixed(1)}%  Ess +${(d.ess*100).toFixed(0)}%  Pot +${(d.pot*100).toFixed(1)}%`;
    }
    const uberPart = c.uberCores > 0 ? ` + 💜${c.uberCores}` : '';
    const cost = `Cost: ${matIcon}${d.cost} + 🔮${c.bossCores}${uberPart} + ${fmt(c.gold)}gp`;
    const mark = lvNum === currentLv ? ' ◄ current' : lvNum < currentLv ? ' ✓' : '';
    lines.push(`Lv ${lvNum}: ${stats}   ${cost}${mark}`);
  });
  if (key === 'pct') lines.push('(CB=Crushing Blows  GFB=Great Fireball  HC=Hell\'s Core  DP=Deadly Precision  GS=Groundshaker  SD=Sudden Death)');
  if (key === 'econ') lines.push('(Ess=Essence drop rate  Pot=Potion duration  Boss=Boss spawn chance)');
  return lines.join('\n');
}
