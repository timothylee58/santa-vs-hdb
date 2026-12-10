// Pure timing helpers for the 3D delivery animations, kept free of Three.js so they can be unit tested.
export const VOID_DECK = 1.4;
export const FLOOR_H = 1;
export const FLOORS = 10;
export const LIFT_TARGET = 8;
export const POLE_FLOOR = 7;
const TRAVEL = 0.35;
const PAUSE = 0.25;

export const ease = (x) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};

export function floorY(f) {
  if (f <= 0) return 0;
  return f < 1 ? f * VOID_DECK : VOID_DECK + (f - 1) * FLOOR_H;
}

// The lift "stops at every floor": travel one storey, pause, repeat until the target.
export function liftFloorAt(t, target = LIFT_TARGET) {
  if (t <= 0) return 0;
  const per = TRAVEL + PAUSE;
  const k = Math.floor(t / per);
  if (k >= target) return target;
  const within = t - k * per;
  return within < TRAVEL ? k + ease(within / TRAVEL) : k + 1;
}

export const liftClimbDuration = (target = LIFT_TARGET) => target * (TRAVEL + PAUSE);
