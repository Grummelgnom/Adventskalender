/**
 * Reine, testbare Datums- und Zustandslogik für den 3D-Adventskalender.
 *
 * Um das Verhalten außerhalb des Dezembers einfach zu testen, kann `TEST_DATE`
 * im Code gesetzt oder über die Benutzeroberfläche / URL (?datum=2026-12-15)
 * überschrieben werden.
 */

// Beispiel zum Testen im Code: '2026-12-15' setzen (oder null für echtes new Date()).
export const DEFAULT_TEST_DATE: string | null = null;

export interface DoorUnlockStatus {
  unlocked: boolean;
  reason: 'unlocked' | 'before-december' | 'future-day';
  message: string;
}

/**
 * Löst das aktive Prüfdatum auf (entweder Testdatum oder echtes Systemdatum via new Date()).
 */
export function resolveActiveDate(testDateOverride?: string | null): Date {
  const candidate = testDateOverride ?? DEFAULT_TEST_DATE;
  if (candidate) {
    const parsed = new Date(`${candidate}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

/**
 * Prüft, ob ein Türchen (1–24) am angegebenen Datum geöffnet werden darf.
 * Hinweis: `getMonth()` liefert in JavaScript 0-basiert (Dezember = 11).
 */
export function checkDoorUnlock(day: number, referenceDate: Date = new Date()): DoorUnlockStatus {
  if (day < 1 || day > 24 || !Number.isInteger(day)) {
    return {
      unlocked: false,
      reason: 'future-day',
      message: 'Ungültiges Türchen.',
    };
  }

  const month = referenceDate.getMonth(); // 0 = Januar ... 11 = Dezember
  const currentDay = referenceDate.getDate();

  if (month < 11) {
    return {
      unlocked: false,
      reason: 'before-december',
      message: `Noch ein bisschen Geduld! Türchen ${day} öffnet sich am ${day}. Dezember.`,
    };
  }

  if (currentDay < day) {
    return {
      unlocked: false,
      reason: 'future-day',
      message: `Noch ein bisschen Geduld! Türchen ${day} öffnet sich am ${day}. Dezember.`,
    };
  }

  return {
    unlocked: true,
    reason: 'unlocked',
    message: `Türchen ${day} ist geöffnet.`,
  };
}

/**
 * Berechnet, wie viele Türchen am angegebenen Datum maximal verfügbar sind.
 */
export function getAvailableDoorCount(referenceDate: Date = new Date()): number {
  const month = referenceDate.getMonth();
  if (month < 11) return 0;
  return Math.min(24, Math.max(0, referenceDate.getDate()));
}

/**
 * Schaltet den Öffnungszustand eines Türchens um (wenn erlaubt) und gibt
 * das neue Set geöffneter Türchen sowie den Status zurück.
 */
export function toggleDoorState(
  openDoors: ReadonlySet<number>,
  day: number,
  referenceDate: Date = new Date(),
): {
  nextOpenDoors: Set<number>;
  action: 'opened' | 'closed' | 'locked';
  status: DoorUnlockStatus;
} {
  const status = checkDoorUnlock(day, referenceDate);
  if (!status.unlocked) {
    return {
      nextOpenDoors: new Set(openDoors),
      action: 'locked',
      status,
    };
  }

  const next = new Set(openDoors);
  if (next.has(day)) {
    next.delete(day);
    return { nextOpenDoors: next, action: 'closed', status };
  }

  next.add(day);
  return { nextOpenDoors: next, action: 'opened', status };
}

/**
 * Formatiert ein Datum für die dezente Anzeige in deutscher Sprache.
 */
export function formatGermanDate(date: Date): string {
  return date.toLocaleDateString('de-DE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Prüft die Antwort auf ein Türchen-Rätsel.
 */
export function checkRiddleAnswer(
  selectedOptionId: string,
  correctOptionId: string,
  wrongHint: string,
): { correct: boolean; feedback: string | null } {
  if (selectedOptionId === correctOptionId) {
    return { correct: true, feedback: null };
  }
  return { correct: false, feedback: wrongHint };
}
