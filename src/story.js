export const DEFAULT_ROOM = 'block-1225';
export const ENDINGS = {
  waiting: ["Waiting for dispatch", "Vote to see how the delivery goes wrong."],
  tie: ["Santa is stuck between floors", "It’s a tie. The next vote decides which bad idea wins."],
  lift: ["Wrong floor, Santa.", "The lift stopped at every floor. An auntie took the parcel upstairs and told Santa to use the stairs next time."],
  pole: ["Delivered to the laundry.", "The parcel is on the right floor, in the wrong pair of shorts. Santa is filing a claim."]
};
export function readRoom(value) {
  return typeof value === 'string' && /^[a-z0-9-]{1,32}$/.test(value) ? value : DEFAULT_ROOM;
}
export function leadingRoute(lift, pole) {
  if (lift === 0 && pole === 0) return 'waiting';
  if (lift === pole) return 'tie';
  return lift > pole ? 'lift' : 'pole';
}
