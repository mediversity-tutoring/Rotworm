import { getNextSaveAt } from '../systems/save.js';

let _shopOpen = false;

export function buildNavCol(onShopToggle, onTravelToggle, onSkillsToggle, onBackpackToggle, onScoreToggle, onChatToggle) {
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
    <button class="nav-btn" id="nav-score" title="Scoreboard & Stats">
      <span class="nav-icon">🏆</span>
      <span class="nav-label">Score</span>
    </button>
    <button class="nav-btn" id="nav-chat" title="Chat">
      <span class="nav-icon">💬</span>
      <span class="nav-label">Chat</span>
    </button>
    <a href="https://buymeacoffee.com/ripp1337" target="_blank" rel="noopener" class="nav-btn nav-donate" title="Support the dev!">
      <span class="nav-icon">☕</span>
      <span class="nav-label">Donate</span>
    </a>
    <div class="nav-save-wrap">
      <div class="nav-save-label">AUTO-SAVE</div>
      <div class="nav-bar-outer"><div id="nav-save-fill" class="nav-save-fill"></div></div>
      <div id="nav-save-status" class="nav-save-status">60s</div>
    </div>
  `;

  document.getElementById('nav-weapons').addEventListener('click', () => {
    _shopOpen = !_shopOpen;
    document.getElementById('nav-weapons').classList.toggle('active', _shopOpen);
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

  if (onChatToggle) {
    document.getElementById('nav-chat').addEventListener('click', () => {
      document.getElementById('nav-chat').classList.toggle('active');
      onChatToggle();
    });
  }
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
}
