import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRoom, leadingRoute, roundPhase } from './story.js';
test('room URLs only accept simple bounded room names', () => {
  assert.equal(readRoom('demo-24'), 'demo-24');
  for (const v of [null,'','party.room','a'.repeat(33),'this=that']) assert.equal(readRoom(v), 'block-1225');
});
test('outcomes are determined by persisted totals', () => {
  assert.equal(leadingRoute(0,0), 'empty');
  assert.equal(leadingRoute(1,1), 'tie');
  assert.equal(leadingRoute(3,1), 'lift');
  assert.equal(leadingRoute(1,3), 'pole');
});
import { liftFloorAt, liftClimbDuration, floorY, LIFT_TARGET, VOID_DECK } from './routes.js';
test('the lift stops at every floor before reaching the wrong one', () => {
  assert.equal(liftFloorAt(0), 0);
  assert.equal(liftFloorAt(0.5), 1);
  assert.equal(liftFloorAt(1.1), 2);
  assert.equal(liftFloorAt(liftClimbDuration() + 5), LIFT_TARGET);
  assert.equal(floorY(1), VOID_DECK);
  assert.ok(floorY(0.5) > 0 && floorY(0.5) < VOID_DECK);
});
import { trackSanta, formatCountdown } from './tracker.js';
test('Santa tracker follows local midnight and reaches Block 1225 at 00:00 SGT', () => {
  const before = trackSanta(Date.UTC(2026, 11, 10, 12));
  assert.equal(before.phase, 'before');
  assert.equal(before.home.at, Date.UTC(2026, 11, 24, 16));
  const flying = trackSanta(Date.UTC(2026, 11, 24, 15, 30));
  assert.equal(flying.phase, 'flying');
  assert.equal(flying.stops[flying.index].name, 'Tokyo');
  assert.ok(flying.progress > 0 && flying.progress < 1);
  assert.equal(trackSanta(Date.UTC(2026, 11, 25, 12)).phase, 'done');
  assert.equal(trackSanta(Date.UTC(2026, 11, 26)).phase, 'before');
  assert.equal(formatCountdown(90061000), '1d 01h 01m');
  assert.equal(formatCountdown(65000), '1m 05s');
});
test('round phase follows the server deadline and outcome', () => {
  const ends_at = '2026-12-24T16:00:12Z';
  assert.equal(roundPhase(null, 0), 'none');
  assert.equal(roundPhase({ ends_at, outcome: null }, Date.parse('2026-12-24T16:00:05Z')), 'open');
  assert.equal(roundPhase({ ends_at, outcome: null }, Date.parse('2026-12-24T16:00:13Z')), 'closing');
  assert.equal(roundPhase({ ends_at, outcome: 'tie' }, Date.parse('2026-12-24T16:00:05Z')), 'closed');
});
