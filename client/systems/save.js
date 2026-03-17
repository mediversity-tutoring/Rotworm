import { getSerializable, loadState } from './player.js';
import { apiSave, apiLoad }            from './auth.js';

const SAVE_INTERVAL = 60_000; // 60 seconds

let _nextSaveAt = 0;

export function getNextSaveAt() { return _nextSaveAt; }

export function startAutoSave() {
  _nextSaveAt = Date.now() + SAVE_INTERVAL;
  setInterval(() => {
    saveNow();
    _nextSaveAt = Date.now() + SAVE_INTERVAL;
  }, SAVE_INTERVAL);
}

export async function saveNow() {
  try {
    const res = await apiSave(getSerializable());
    if (res && res.cheating) {
      console.warn('[Save] Rejected by server:', res.detail);
      const state = await apiLoad();
      if (state && !state.error) loadState(state);
    }
  } catch (err) {
    console.warn('[Save] Failed:', err);
  }
}
