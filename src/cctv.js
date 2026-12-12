import { trackSanta, HOME_STOP } from './tracker.js';

// Four fake North Pole CCTV feeds. Scenes are inline SVG animated by CSS; this module only swaps captions per tracker phase.
const SLEIGH = '<g class="cSleigh"><rect x="0" y="8" width="34" height="11" rx="5" fill="#d63a31"/><circle cx="24" cy="4" r="4" fill="#ffd7b5"/><path d="M19 2 L30 0 L22 -7Z" fill="#d63a31"/><path d="M-2 22 H34 Q40 22 41 17" stroke="#ffc83d" stroke-width="2.5" fill="none"/><ellipse cx="54" cy="12" rx="9" ry="4" fill="#8a5a3c"/><circle cx="63" cy="7" r="3" fill="#8a5a3c"/><circle cx="66" cy="7" r="1.6" fill="#ff2b2b"/></g>';
const BOX = (x, y, c) => `<g transform="translate(${x} ${y})"><g class="cBox"><rect width="14" height="12" rx="2" fill="${c}"/><path d="M7 0v12M0 6h14" stroke="#fff" stroke-width="2"/></g></g>`;

const FEEDS = [
  { id: 'workshop', cam: 'CAM 01 · WORKSHOP', svg: `<rect width="160" height="90" fill="#2a1f3d"/><rect y="62" width="160" height="6" fill="#59496e"/><g class="cBelt">${[0, 40, 80, 120, 160].map((x, i) => BOX(x, 50, ['#d63a31', '#1f8a4c', '#ffc83d', '#3fa9f5', '#d63a31'][i])).join('')}</g><g class="cElf"><circle cx="30" cy="36" r="6" fill="#ffd7b5"/><path d="M24 33 L36 33 L31 20Z" fill="#1f8a4c"/><rect x="24" y="42" width="12" height="14" rx="4" fill="#1f8a4c"/></g>` },
  { id: 'dock', cam: 'CAM 02 · SLEIGH DOCK', svg: `<rect width="160" height="90" fill="#1d2a44"/><rect y="70" width="160" height="20" fill="#e8f1ff"/><g class="cDockSleigh" transform="translate(50 46)">${SLEIGH}</g><g class="cLoad">${BOX(20, 58, '#ffc83d')}${BOX(118, 58, '#d63a31')}</g>` },
  { id: 'sky', cam: 'CAM 03 · SKY', svg: `<rect width="160" height="90" fill="#121c44"/><g fill="#fff" opacity=".7"><circle cx="20" cy="14" r="1"/><circle cx="70" cy="8" r="1.2"/><circle cx="130" cy="18" r="1"/><circle cx="100" cy="30" r=".8"/></g><path d="M0 90 V70 h20 v-12 h14 v12 h18 v-20 h16 v20 h22 v-8 h18 v8 h20 v-16 h14 v16 h18 V90Z" fill="#23357a"/><g class="cFly" transform="translate(0 20)">${SLEIGH}</g><g class="cDrop">${BOX(76, 30, '#ffc83d')}</g>` },
  { id: 'home', cam: `CAM 04 · ${HOME_STOP.toUpperCase()} ROOF`, svg: `<rect width="160" height="90" fill="#1a2550"/><rect x="40" y="40" width="80" height="50" fill="#f2c6a0"/><rect x="36" y="36" width="88" height="6" fill="#c0392b"/><g fill="#ffe9a8">${[48, 64, 80, 96, 112].flatMap((x) => [50, 64, 78].map((y) => `<rect x="${x - 4}" y="${y}" width="6" height="6"/>`)).join('')}</g><text x="80" y="31" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">1225</text><g class="cHomeBox">${BOX(73, 22, '#d63a31')}</g>` }
];

export function mountCctv(root, { now = () => Date.now() } = {}) {
  root.innerHTML = FEEDS.map((f) => `<button type="button" class="cam" data-feed="${f.id}" aria-pressed="false"><svg viewBox="0 0 160 90" aria-hidden="true">${f.svg}</svg><span class="camTag">${f.cam}</span><span class="camRec">● REC</span><span class="camTime"></span><span class="camCap"></span></button>`).join('');
  const cams = [...root.querySelectorAll('.cam')];
  const by = Object.fromEntries(cams.map((c) => [c.dataset.feed, c]));
  cams.forEach((c) => c.addEventListener('click', () => {
    const on = c.getAttribute('aria-pressed') !== 'true';
    cams.forEach((o) => o.setAttribute('aria-pressed', 'false'));
    c.setAttribute('aria-pressed', String(on));
    root.classList.toggle('zoomed', on);
  }));

  function tick() {
    const s = trackSanta(now());
    const t = new Date(now()).toISOString().slice(11, 19) + 'Z';
    const sent = Math.max(0, s.index);
    const here = s.index >= 0 ? s.stops[s.index].name : 'North Pole';
    const cap = {
      workshop: s.phase === 'done' ? 'Elves asleep. Belt off.' : `Wrapping. ${sent} of ${s.stops.length - 2} cities sent`,
      dock: s.phase === 'before' ? 'Loading the sleigh' : s.phase === 'flying' ? 'Bay empty: sleigh is out' : 'Sleigh parked. Reindeer napping',
      sky: s.phase === 'flying' ? (s.index <= 0 ? 'Sleigh leaving the North Pole' : `Parcel dropped: ${here}`) : s.phase === 'before' ? 'No sleigh on radar yet' : 'Sky clear',
      home: s.msToHome > 0 ? 'Waiting for the parcel…' : 'Parcel delivered. Check the shorts.'
    };
    for (const id in cap) by[id].querySelector('.camCap').textContent = cap[id];
    cams.forEach((c) => (c.querySelector('.camTime').textContent = t));
    root.dataset.phase = s.phase;
    root.dataset.home = s.msToHome > 0 ? 'waiting' : 'done';
  }
  tick();
  setInterval(tick, 1000);
}
