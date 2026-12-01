export const PROGRESS_STORAGE_KEY = 'rumpelqueens-adventskalender-progress-v2';
const OLD_STORAGE_KEYS = [
  'adventskalender-3d-open-doors-v1',
  'rumpelqueens-adventskalender-progress-v1',
];

export interface AdventProgress {
  openDoors: number[];
  solvedDoors: number[];
  openedHistory: number[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function sanitizeDayList(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const unique = new Set<number>();
  for (const item of value) {
    if (Number.isInteger(item) && item >= 1 && item <= 24) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;
  } catch {
    return null;
  }
}

/**
 * Lädt den dauerhaften Kalender-Fortschritt aus dem localStorage.
 * Startet immer mit geschlossenen Türchen, solange der Nutzer noch nichts
 * ausdrücklich geöffnet und gespeichert hat (keine automatische Öffnung).
 */
export function loadAdventProgress(
  storage: StorageLike | null = getDefaultStorage(),
): AdventProgress {
  const empty: AdventProgress = {
    openDoors: [],
    solvedDoors: [],
    openedHistory: [],
  };
  if (!storage) return empty;

  try {
    const raw = storage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return empty;

    const parsed = JSON.parse(raw) as Partial<AdventProgress> | null;
    if (parsed && typeof parsed === 'object') {
      const openDoors = sanitizeDayList(parsed.openDoors);
      const solvedDoors = sanitizeDayList(parsed.solvedDoors);
      const historySet = new Set<number>([
        ...sanitizeDayList(parsed.openedHistory),
        ...openDoors,
      ]);
      return {
        openDoors,
        solvedDoors,
        openedHistory: Array.from(historySet).sort((a, b) => a - b),
      };
    }
  } catch {
    return empty;
  }

  return empty;
}

/**
 * Speichert geöffnete Türchen und Fortschritt dauerhaft im localStorage.
 */
export function saveAdventProgress(
  progress: AdventProgress,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  const openDoors = sanitizeDayList(progress.openDoors);
  const solvedDoors = sanitizeDayList(progress.solvedDoors);
  const historySet = new Set<number>([
    ...sanitizeDayList(progress.openedHistory),
    ...openDoors,
  ]);

  const payload: AdventProgress = {
    openDoors,
    solvedDoors,
    openedHistory: Array.from(historySet).sort((a, b) => a - b),
  };

  try {
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorieren, falls localStorage deaktiviert oder voll ist
  }
}

/**
 * Leert alle gespeicherten Kalender-Daten im localStorage.
 */
export function clearAdventProgress(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(PROGRESS_STORAGE_KEY);
    for (const key of OLD_STORAGE_KEYS) {
      storage.removeItem(key);
    }
  } catch {
    // Ignorieren, falls localStorage blockiert ist
  }
}
