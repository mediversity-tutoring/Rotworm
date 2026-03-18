import { getSerializable } from './player.js';
import { serializePotions } from './potions.js';
import { apiSave }          from './auth.js';

const SAVE_INTERVAL = 60_000; // 60 seconds
const MAX_RETRIES   = 2;

let _nextSaveAt = 0;

export function getNextSaveAt() { return _nextSaveAt; }

export function startAutoSave() {
  _nextSaveAt = Date.now() + SAVE_INTERVAL;
  setInterval(() => {
    saveNow();
    _nextSaveAt = Date.now() + SAVE_INTERVAL;
  }, SAVE_INTERVAL);

  // Save when the tab becomes hidden (user switches tab or minimises)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveNow();
  });

  // Last-resort save when the player closes/navigates away
  window.addEventListener('beforeunload', () => {
    try {
      const state = getSerializable();
      state.potions = serializePotions();
      navigator.sendBeacon('/api/save', new Blob(
        [JSON.stringify(state)], { type: 'application/json' }
      ));
    } catch (_) { /* best-effort */ }
  });
}

export async function saveNow() {
  const state = getSerializable();
  state.potions = serializePotions();
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      await apiSave(state);
      return;
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
      } else {
        console.warn('[Save] Failed after retries:', err);
      }
    }
  }
}
