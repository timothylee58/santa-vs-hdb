// Santa visits each stop at local midnight on 25 Dec, so arrival in UTC = 25 Dec 00:00 minus the stop's UTC offset.
// The third value nudges stops that share a time zone a few minutes apart so the sleigh still moves between them.
export const HOME_STOP = 'Block 1225';
export const STOPS = [
  ['North Pole', 14, -60],
  ['Kiritimati', 14],
  ['Auckland', 13],
  ['Sydney', 11],
  ['Tokyo', 9],
  ['Manila', 8, -12],
  [HOME_STOP, 8],
  ['Kuala Lumpur', 8, 9],
  ['Bangkok', 7],
  ['Mumbai', 5.5],
  ['Dubai', 4],
  ['Nairobi', 3],
  ['Paris', 1],
  ['London', 0],
  ['Rio de Janeiro', -3],
  ['New York', -5],
  ['Los Angeles', -8],
  ['Honolulu', -10],
  ['North Pole', -11]
];

export function schedule(year) {
  const midnight = Date.UTC(year, 11, 25);
  return STOPS.map(([name, offset, nudge = 0]) => ({ name, at: midnight - offset * 3600e3 + nudge * 60e3 }));
}

export function trackSanta(now) {
  const year = new Date(now).getUTCFullYear();
  let stops = schedule(year);
  if (now > stops.at(-1).at + 6 * 3600e3) stops = schedule(year + 1);
  const first = stops[0].at;
  const last = stops.at(-1).at;
  const home = stops.find((s) => s.name === HOME_STOP);
  if (now < first) return { phase: 'before', stops, next: stops[0], msToNext: first - now, home, msToHome: home.at - now, progress: 0, index: -1 };
  if (now >= last) return { phase: 'done', stops, next: null, msToNext: 0, home, msToHome: 0, progress: 1, index: stops.length - 1 };
  let index = 0;
  while (stops[index + 1].at <= now) index++;
  const a = stops[index];
  const b = stops[index + 1];
  const leg = b.at - a.at;
  const k = leg > 0 ? (now - a.at) / leg : 1;
  return {
    phase: 'flying', stops, index, next: b, msToNext: b.at - now, home, msToHome: Math.max(0, home.at - now),
    progress: (index + k) / (stops.length - 1)
  };
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return d ? `${d}d ${pad(h)}h ${pad(m)}m` : h ? `${h}h ${pad(m)}m ${pad(sec)}s` : `${m}m ${pad(sec)}s`;
}
