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

  const tokens   = player.hellTokens ?? 0;
  const hellKeys = player.hellKeys   ?? 0;
  const canKey   = canForgeHellKey();
  const forgeSp  = hellForgeSp();
  const canSp    = canBuyHellForgeSp();
  const nextTokens = nextHellForgeSpCost();
  const nextGold   = nextHellForgeSpGold();

  // Key section - shows forge button if level 100 + 3 tokens
  let blockMsg = null;
  if (player.level < 100) {
    blockMsg = `Level 100 required (you are level ${player.level})`;
  } else if (tokens < 3) {
    const need = 3 - tokens;
    blockMsg = `Need ${need} more Hell Token${need > 1 ? 's' : ''} (have ${tokens}/3)`;
  }
  const keySection = `
    <div class="hf-row">
      <div class="hf-row-info">
        <span class="hf-icon">🗝️</span>
        <div>
          <div class="hf-name">Forge Hell Key</div>
          <div class="hf-desc">Craft a Hell Key to unlock one entry to the Other Dimension. Multiple keys can be forged.</div>
          <div class="hf-meta">You have: <strong style="color:#f0b028">${hellKeys} key${hellKeys === 1 ? '' : 's'}</strong></div>
          <div class="hf-cost">Costs: <span class="token-cost">3 🪙 tokens</span> &middot; Requires level 100</div>
          ${blockMsg ? `<div class="hf-block-reason">⚠ ${blockMsg}</div>` : ''}
        </div>
      </div>
      <button id="hf-btn-key" class="hf-btn ${canKey ? 'hf-btn-ready' : 'hf-btn-disabled'}" ${canKey ? '' : 'disabled'}>FORGE</button>
    </div>`;

  const spRows = forgeSp >= 5
    ? `<div class="hf-row hf-row-done">✅ All 5 bonus SP purchased!</div>`
    : player.level < 300
    ? `<div class="hf-row hf-row-locked">
        <div class="hf-row-info">
          <span class="hf-icon">🔒</span>
          <div>
            <div class="hf-name">Buy Bonus Skill Point (${forgeSp}/5)</div>
            <div class="hf-desc">These 5 bonus SPs can only be purchased after reaching <strong style="color:#f0b028">level 300</strong> (your current level: <strong style="color:#e85555">${player.level}</strong>).</div>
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
      // Sync tokens/level to DB before the server reads them
      await saveNow(true);
      const res = await apiForgeHellKey();
      if (res.ok) {
        player.hellKeys   = res.hellKeys   ?? (player.hellKeys || 0) + 1;
        player.hellTokens = res.hellTokens ?? Math.max(0, (player.hellTokens || 0) - 3);
        renderHellForgeBody(body);
        saveNow();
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
