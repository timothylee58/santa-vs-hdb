import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRoom, leadingRoute } from './story.js';
test('room URLs only accept simple bounded room names', () => {
  assert.equal(readRoom('demo-24'), 'demo-24');
  for (const v of [null,'','party.room','a'.repeat(33),'this=that']) assert.equal(readRoom(v), 'block-1225');
});
test('outcomes are determined by persisted totals', () => {
  assert.equal(leadingRoute(0,0), 'waiting');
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
