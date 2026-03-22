/**
 * Rotworm Killer 3.0 — Hell Forge Panel
 * Lets the player forge the Hell Key (3 tokens) and buy extra SP (up to 5).
 */

import { player, fmt }          from '../systems/player.js';
import { canForgeHellKey,
         canBuyHellForgeSp, buyHellForgeSp,
         hellForgeSp, nextHellForgeSpCost, nextHellForgeSpGold,
         spSpent }               from '../systems/skills.js';
import { saveNow }              from '../systems/save.js';
import { apiForgeHellKey }      from '../systems/auth.js';

let _open = false;

export function buildHellForge() {
  if (document.getElementById('hellforge-panel')) return;

  const panel = document.createElement('div');
  panel.id        = 'hellforge-panel';
  panel.className = 'hellforge-panel';
  panel.style.display = 'none';
  panel.innerHTML = `
    <div class="hf-header">
      <span class="hf-title">🔥 HELL FORGE</span>
      <button id="hf-close" class="sk-close-btn">✕</button>
    </div>
    <div class="hf-body" id="hf-body"></div>
  `;
  document.body.appendChild(panel);

  document.getElementById('hf-close').addEventListener('click', () => toggleHellForge(false));
  panel.addEventListener('click', e => e.stopPropagation());
}

/**
 * Render Hell Forge content into any container element.
 * Used by both the standalone panel and the backpack-integrated tab.
 */
export function renderHellForgeBody(body) {
  if (!body) return;

  // Gate: requires Hell Forge skill (skill 18) to be unlocked
  if ((player.skillLevels?.['18'] ?? 0) < 1) {
    body.innerHTML = `
      <div style="padding:20px 16px;text-align:center">
        <div style="font-size:28px;margin-bottom:12px">🔥</div>
        <div style="color:#f0b028;font-size:13px;font-weight:bold;letter-spacing:1px;margin-bottom:10px">HELL FORGE LOCKED</div>
        <div style="color:#aaa;font-size:11px;line-height:1.7">
          You need to unlock access by having at least 1 point in the
          <strong style="color:#f0b028">Hell Forge</strong> skill
          (category: Economy, node E6 in the Skill Tree).
        </div>
      </div>
    `;
    return;
  }

  const tokens     = player.hellTokens    ?? 0;
  const hasKey     = player.hellKeyUnlocked ?? false;
  const forgeSp    = hellForgeSp();
  const canKey     = canForgeHellKey();
  const canSp      = canBuyHellForgeSp();
  const nextTokens = nextHellForgeSpCost();
  const nextGold   = nextHellForgeSpGold();

  const keySection = hasKey
    ? `<div class="hf-row hf-row-done">✅ <b>Hell Key</b> — already forged! Other Dimension unlocked.</div>`
    : (() => {
        const tokensHave = player.hellTokens ?? 0;
        const tokensNeed = 3;
        const blocked    = !canKey;
        const blockMsg   = tokensHave < tokensNeed
          ? `Need ${tokensNeed - tokensHave} more Hell Token${tokensNeed - tokensHave > 1 ? 's' : ''} (have ${tokensHave}/${tokensNeed})`
          : null;
        return `<div class="hf-row">
        <div class="hf-row-info">
          <span class="hf-icon">🗝</span>
          <div>
            <div class="hf-name">Forge Hell Key</div>
            <div class="hf-desc">Permanently unlocks the Other Dimension (lvl 400 + 1B gold required to enter).</div>
            <div class="hf-cost">Costs: <span class="token-cost">3 🪙 tokens</span></div>
            ${blocked && blockMsg ? `<div class="hf-block-reason">⚠ ${blockMsg}</div>` : ''}
          </div>
        </div>
        <button id="hf-btn-key" class="hf-btn ${canKey ? 'hf-btn-ready' : 'hf-btn-disabled'}" ${canKey ? '' : 'disabled'}>FORGE</button>
      </div>`;
      })();

  const spRows = forgeSp >= 5
    ? `<div class="hf-row hf-row-done">✅ All 5 bonus SP purchased!</div>`
    : player.level < 300
    ? `<div class="hf-row hf-row-locked">
        <div class="hf-row-info">
          <span class="hf-icon">🔒</span>
          <div>
            <div class="hf-name">Buy Bonus Skill Point (${forgeSp}/5)</div>
            <div class="hf-desc">These 5 bonus SPs extend beyond the normal level cap and can only be purchased after reaching <strong style="color:#f0b028">level 300</strong> (your current level: <strong style="color:#e85555">${player.level}</strong>).</div>
            <div class="hf-cost" style="color:#666">Unlocks at level 300</div>
          </div>
        </div>
        <button class="hf-btn hf-btn-disabled" disabled>LOCKED</button>
      </div>`
    : `<div class="hf-row">
        <div class="hf-row-info">
          <span class="hf-icon">⚡</span>
          <div>
            <div class="hf-name">Buy Bonus Skill Point (${forgeSp}/5)</div>
            <div class="hf-desc">Purchase one extra SP beyond the level cap. Cost increases each time.</div>
            <div class="hf-cost">
              Costs: <span class="token-cost">${nextTokens} 🪙 token${nextTokens > 1 ? 's' : ''}</span>
              + <span class="gold-cost">${fmt(nextGold)} gp</span>
            </div>
          </div>
        </div>
        <button id="hf-btn-sp" class="hf-btn ${canSp ? 'hf-btn-ready' : 'hf-btn-disabled'}" ${canSp ? '' : 'disabled'}>BUY SP</button>
      </div>`;

  body.innerHTML = `
    <div class="hf-tokens">
      <span>🪙 Your Hell Tokens: </span><strong>${tokens}</strong>
    </div>
    <div class="hf-divider"></div>
    ${keySection}
    <div class="hf-divider"></div>
    ${spRows}
  `;

  body.querySelector('#hf-btn-key')?.addEventListener('click', async () => {
    const btn = body.querySelector('#hf-btn-key');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = '⏳...';
    try {
      const res = await apiForgeHellKey();
      if (res.ok) {
        // Apply confirmed result from server
        player.hellKeyUnlocked = true;
        player.hellTokens = res.hellTokens ?? Math.max(0, (player.hellTokens || 0) - 3);
        renderHellForgeBody(body);
        saveNow(); // sync other fields; hell key is already in DB
      } else {
        btn.disabled = false;
        btn.textContent = 'FORGE';
        const reason = res.error || 'Server error';
        const errDiv = body.querySelector('.hf-block-reason') || document.createElement('div');
        errDiv.className = 'hf-block-reason';
        errDiv.textContent = `⚠ ${reason}`;
        btn.closest('.hf-row')?.querySelector('.hf-cost')?.insertAdjacentElement('afterend', errDiv);
      }
    } catch {
      btn.disabled = false;
      btn.textContent = 'FORGE';
    }
  });
  body.querySelector('#hf-btn-sp')?.addEventListener('click', () => {
    if (buyHellForgeSp()) { renderHellForgeBody(body); saveNow(true); }
  });
}

export function refreshHellForge() {
  if (!_open) return;
  renderHellForgeBody(document.getElementById('hf-body'));
}

export function toggleHellForge(force) {
  const panel = document.getElementById('hellforge-panel');
  if (!panel) return false;
  _open = force !== undefined ? force : !_open;
  panel.style.display = _open ? '' : 'none';
  if (_open) refreshHellForge();
  document.getElementById('nav-hellforge')?.classList.toggle('active', _open);
  return _open;
}
