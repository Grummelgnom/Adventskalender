import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkDoorUnlock,
  checkRiddleAnswer,
  getAvailableDoorCount,
  resolveActiveDate,
  toggleDoorState,
} from './adventLogic';
import { doorsContent } from './adventData';

test('locks all doors before December', () => {
  const nov26 = new Date('2026-11-26T12:00:00');
  assert.equal(getAvailableDoorCount(nov26), 0);
  const res1 = checkDoorUnlock(1, nov26);
  assert.equal(res1.unlocked, false);
  assert.equal(res1.reason, 'before-december');
  assert.match(res1.message, /Noch ein bisschen Geduld!/);
});

test('unlocks doors up to current day in December and locks future days', () => {
  const dec10 = new Date('2026-12-10T12:00:00');
  assert.equal(getAvailableDoorCount(dec10), 10);

  assert.equal(checkDoorUnlock(1, dec10).unlocked, true);
  assert.equal(checkDoorUnlock(10, dec10).unlocked, true);

  const res11 = checkDoorUnlock(11, dec10);
  assert.equal(res11.unlocked, false);
  assert.equal(res11.reason, 'future-day');
  assert.match(res11.message, /11\. Dezember/);

  const res24 = checkDoorUnlock(24, dec10);
  assert.equal(res24.unlocked, false);
});

test('unlocks all 24 doors on December 24 and 31', () => {
  const dec24 = new Date('2026-12-24T12:00:00');
  const dec31 = new Date('2026-12-31T12:00:00');
  assert.equal(getAvailableDoorCount(dec24), 24);
  assert.equal(getAvailableDoorCount(dec31), 24);
  assert.equal(checkDoorUnlock(24, dec24).unlocked, true);
});

test('toggleDoorState opens, closes, and blocks locked doors cleanly', () => {
  const dec5 = new Date('2026-12-05T12:00:00');
  const initial = new Set<number>();

  const openRes = toggleDoorState(initial, 3, dec5);
  assert.equal(openRes.action, 'opened');
  assert.equal(openRes.nextOpenDoors.has(3), true);

  const closeRes = toggleDoorState(openRes.nextOpenDoors, 3, dec5);
  assert.equal(closeRes.action, 'closed');
  assert.equal(closeRes.nextOpenDoors.has(3), false);

  const lockedRes = toggleDoorState(openRes.nextOpenDoors, 6, dec5);
  assert.equal(lockedRes.action, 'locked');
  assert.equal(lockedRes.nextOpenDoors.has(6), false);
});

test('resolveActiveDate parses valid test override date and falls back cleanly', () => {
  const overridden = resolveActiveDate('2026-12-15');
  assert.equal(overridden.getMonth(), 11);
  assert.equal(overridden.getDate(), 15);

  const invalid = resolveActiveDate('not-a-date');
  assert.equal(Number.isNaN(invalid.getTime()), false);
});

test('door 1 riddle and reward logic validates B as correct and hints on wrong options', () => {
  const door1 = doorsContent[1];
  assert.ok(door1.riddle);
  assert.ok(door1.reward);
  assert.equal(door1.reward.audioUrl, '/assets/aistudio/1-12-2026_0e8300e2.mp3');

  const wrongA = checkRiddleAnswer('A', door1.riddle.correctOptionId, door1.riddle.wrongHint);
  assert.equal(wrongA.correct, false);
  assert.equal(wrongA.feedback, 'Knapp daneben! Versuch es noch einmal.');

  const rightB = checkRiddleAnswer('B', door1.riddle.correctOptionId, door1.riddle.wrongHint);
  assert.equal(rightB.correct, true);
  assert.equal(rightB.feedback, null);
});

test('on December 1st only door 1 is unlocked and door 2 stays locked', () => {
  const dec1 = new Date('2026-12-01T12:00:00');
  assert.equal(getAvailableDoorCount(dec1), 1);
  assert.equal(checkDoorUnlock(1, dec1).unlocked, true);
  assert.equal(checkDoorUnlock(2, dec1).unlocked, false);
});
