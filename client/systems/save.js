import { getSerializable, loadState, clearSaveState } from './player.js';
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

  // Shared beacon helper — fetch gets cancelled when tab hides, sendBeacon doesn't
  function _beacon() {
    try {
      const state = getSerializable();
      state.potions = serializePotions();
      navigator.sendBeacon('/api/save', new Blob(
        [JSON.stringify(state)], { type: 'application/json' }
      ));
    } catch (_) { /* best-effort */ }
  }

  // Save when the tab becomes hidden (switch tab, minimise, lock screen)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) _beacon();
  });

  // Save when the player closes or navigates away
  window.addEventListener('beforeunload', _beacon);
}

export async function saveNow() {
  const state = getSerializable();
  state.potions = serializePotions();
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await apiSave(state);
      // Snap client state to the server's authoritative response, then clear the queue
      if (res && res.ok && res.state) {
        loadState(res.state);
        clearSaveState();
      }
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
