export const DEFAULT_ROOM = 'block-1225';
export const ROUND_SECONDS = 12;
export const ENDINGS = {
  waiting: ['Santa is parked at the void deck', 'Start a 12-second round. Everyone votes, then everyone sees the same disaster.'],
  round: ['Santa is waiting for orders', 'Votes are hidden until the round closes. Choose badly.'],
  empty: ['Nobody voted', 'Santa left the parcel at the void deck. It is now community property.'],
  tie: ['Santa takes the stairs', 'Lift upgrading in progress. Eight floors, one parcel, zero chimneys.'],
  lift: ['Wrong floor, Santa.', 'The lift stopped at every floor. An auntie on the 8th took the parcel before Santa got out.'],
  pole: ['Delivered to the laundry.', 'The parcel landed in someone’s shorts. The shorts did not hold.']
};
export const STAMPS = {
  lift: 'DELIVERED TO: AUNTIE, #08-1225',
  pole: 'DELIVERED TO: ONE PAIR OF SHORTS',
  tie: 'LIFT UPGRADING IN PROGRESS',
  empty: 'LEFT AT VOID DECK'
};
export function readRoom(value) {
  return typeof value === 'string' && /^[a-z0-9-]{1,32}$/.test(value) ? value : DEFAULT_ROOM;
}
export function leadingRoute(lift, pole) {
  if (lift === 0 && pole === 0) return 'empty';
  if (lift === pole) return 'tie';
  return lift > pole ? 'lift' : 'pole';
}
// Where a round stands from this screen's point of view. 'closing' = deadline passed, server hasn't written the outcome yet.
export function roundPhase(round, now) {
  if (!round) return 'none';
  if (round.outcome) return 'closed';
  return new Date(round.ends_at).getTime() > now ? 'open' : 'closing';
}
