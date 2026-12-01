import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAdventProgress,
  loadAdventProgress,
  PROGRESS_STORAGE_KEY,
  saveAdventProgress,
  type StorageLike,
} from './adventStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('fresh storage always starts with all doors closed', () => {
  const storage = createMemoryStorage();
  storage.setItem('adventskalender-3d-open-doors-v1', JSON.stringify([1]));

  const loaded = loadAdventProgress(storage);
  assert.deepEqual(loaded, {
    openDoors: [],
    solvedDoors: [],
    openedHistory: [],
  });
});

test('saves and reloads openDoors, solvedDoors, and openedHistory cleanly', () => {
  const storage = createMemoryStorage();
  saveAdventProgress(
    {
      openDoors: [1, 3, 99, -1],
      solvedDoors: [1],
      openedHistory: [1, 3],
    },
    storage,
  );

  const loaded = loadAdventProgress(storage);
  assert.deepEqual(loaded.openDoors, [1, 3]);
  assert.deepEqual(loaded.solvedDoors, [1]);
  assert.deepEqual(loaded.openedHistory, [1, 3]);
});

test('closing an already-opened door persists closed state while preserving progress', () => {
  const storage = createMemoryStorage();
  saveAdventProgress(
    { openDoors: [], solvedDoors: [1], openedHistory: [1] },
    storage,
  );

  const loaded = loadAdventProgress(storage);
  assert.deepEqual(loaded.openDoors, []);
  assert.deepEqual(loaded.solvedDoors, [1]);
  assert.deepEqual(loaded.openedHistory, [1]);
});

test('clearAdventProgress removes current and legacy storage keys', () => {
  const storage = createMemoryStorage();
  storage.setItem('adventskalender-3d-open-doors-v1', JSON.stringify([1]));
  saveAdventProgress(
    { openDoors: [1], solvedDoors: [1], openedHistory: [1] },
    storage,
  );
  assert.ok(storage.getItem(PROGRESS_STORAGE_KEY));

  clearAdventProgress(storage);
  assert.equal(storage.getItem(PROGRESS_STORAGE_KEY), null);
  assert.equal(storage.getItem('adventskalender-3d-open-doors-v1'), null);

  const reloaded = loadAdventProgress(storage);
  assert.deepEqual(reloaded, {
    openDoors: [],
    solvedDoors: [],
    openedHistory: [],
  });
});
