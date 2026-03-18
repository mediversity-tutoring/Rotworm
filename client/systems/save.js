import { getSerializable } from './player.js';
import { serializePotions } from './potions.js';
import { apiSave }          from './auth.js';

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
    const state = getSerializable();
    state.potions = serializePotions();
    await apiSave(state);
  } catch (err) {
    console.warn('[Save] Failed:', err);
  }
}
