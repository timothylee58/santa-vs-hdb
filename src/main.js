import { createClient } from '@supabase/supabase-js';
import { ENDINGS, readRoom, leadingRoute } from './story.js';
import { mountTracker } from './trackerUI.js';
import { mountFlyover } from './flyover.js';
import { sound } from './audio.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const room = readRoom(new URLSearchParams(location.search).get('room'));
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const buttons = [...document.querySelectorAll('[data-choice]')];
let voter, voted = null, busy = false, ready = false, refreshVersion = 0, live = false;
$('roomName').textContent = 'ROOM: ' + room;
for (let i = 0; i < 24; i++) $('windows').append(document.createElement('span'));

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const flyover = mountFlyover({ reducedMotion, onFly: () => sound.bells() });
mountTracker({ onFlyover: () => { sound.click(); flyover.fly(); } });

// Sound stays off until asked for. A saved "on" waits for the first tap, since browsers block audio before a gesture.
const soundBtn = $('soundToggle');
function showSound(on) {
  soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.innerHTML = `<span aria-hidden="true">${on ? '🔔' : '🔇'}</span> Sound ${on ? 'on' : 'off'}`;
}
soundBtn.addEventListener('click', () => {
  const on = sound.setEnabled(!sound.enabled);
  showSound(on);
  sound.click();
  try { localStorage.setItem('santa-sound', on ? 'on' : 'off'); } catch {}
});
try {
  if (localStorage.getItem('santa-sound') === 'on') {
    showSound(true);
    addEventListener('pointerdown', (e) => { if (e.target.closest('#soundToggle')) return; showSound(sound.setEnabled(true)); }, { once: true });
  }
} catch {}

// 3D is the default view; the flat illustration holds the layout while Three.js loads and stays as the fallback.
let scene3d = null;
const stage = $('stage');
const toggle = stage.querySelector('.viewToggle');
function setView(view) {
  stage.dataset.view = view;
  for (const b of toggle.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  scene3d?.setPaused(view !== '3d');
  try { localStorage.setItem('santa-view', view); } catch {}
}
toggle.addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.view; if (v) { sound.click(); setView(v); } });
import('./scene3d.js').then(({ mountScene }) => {
  scene3d = mountScene(stage, { reducedMotion, onLiftFloor: (f) => sound.ding(f) });
  scene3d.setRoute(stage.dataset.route);
  toggle.hidden = false;
  let saved = null;
  try { saved = localStorage.getItem('santa-view'); } catch {}
  setView(saved === 'flat' ? 'flat' : '3d');
}).catch((error) => {
  console.warn('3D view unavailable, showing the flat illustration.', error);
});
$('share').addEventListener('click', async () => {
  const link = new URL(location.pathname, location.origin);
  link.searchParams.set('room', room);
  try {
    await navigator.clipboard.writeText(link.href);
    $('share').textContent = 'Link copied!';
    setTimeout(() => $('share').textContent = 'Copy vote link', 1800);
  } catch {
    window.prompt('Copy this voting link:', link.href);
  }
});

function controls() {
  for (const b of buttons) {
    b.disabled = busy || !ready || !!voted;
    b.setAttribute('aria-pressed', String(voted === b.dataset.choice));
  }
}
// Numbers count up rather than snap, and each new vote pops its button and bursts at the parcel.
const shown = { lift: 0, pole: 0 };
let last = null;
function countTo(choice, target) {
  const el = $(choice + 'Count');
  const start = shown[choice];
  shown[choice] = target;
  if (reducedMotion || start === target || last === null) { el.textContent = target; return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min((t - t0) / 400, 1);
    el.textContent = Math.round(start + (target - start) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function pop(choice) {
  const b = $(choice);
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
  sound.blip();
  scene3d?.burst(choice);
}
const LEAD_TEXT = { lift: 'The lift takes the lead!', pole: 'The laundry pole takes the lead!', tie: 'It’s a tie!' };
function leadMoment(route) {
  const banner = $('leadBanner');
  banner.textContent = LEAD_TEXT[route];
  stage.classList.remove('lead');
  void stage.offsetWidth;
  stage.classList.add('lead');
  scene3d?.celebrate();
  sound.sting();
}
function render(lift, pole) {
  if (last) {
    if (lift > last.lift) pop('lift');
    if (pole > last.pole) pop('pole');
  }
  countTo('lift', lift);
  countTo('pole', pole);
  const route = leadingRoute(lift, pole);
  if (stage.dataset.route !== route) {
    if (last && route !== 'waiting') leadMoment(route);
    stage.dataset.route = route;
    scene3d?.setRoute(route);
  }
  last = { lift, pole };
  $('caseLabel').textContent = '02 / DELIVERY STATUS · ' + (lift + pole) + ' VOTES';
  $('verdict').textContent = ENDINGS[route][0];
  $('punchline').textContent = ENDINGS[route][1];
}
function connect() {
  if (!url || !key) {
    $('connection').textContent = 'SETUP NEEDED';
    $('hint').textContent = 'Set your Supabase URL and publishable key to enable voting.';
    return;
  }
  let db;
  try {
    db = createClient(url, key);
    voter = localStorage.getItem('santa-voter');
    if (!voter || !/^[0-9a-f-]{36}$/.test(voter)) {
      voter = crypto.randomUUID();
      localStorage.setItem('santa-voter', voter);
    }
  } catch (error) {
    $('connection').textContent = 'SETUP NEEDED';
    $('hint').textContent = 'Open on HTTPS or localhost with browser storage enabled.';
    console.error(error);
    return;
  }

  const query = () => db.from('delivery_votes').select('choice', { count: 'exact', head: true }).eq('room', room);
  async function refresh() {
    const version = ++refreshVersion;
    try {
      const [lift, pole, mine] = await Promise.all([
        query().eq('choice', 'lift'), query().eq('choice', 'pole'),
        db.from('delivery_votes').select('choice').eq('room', room).eq('voter', voter).maybeSingle()
      ]);
      if (version !== refreshVersion) return;
      if (lift.error || pole.error || mine.error) throw lift.error || pole.error || mine.error;
      voted = mine.data?.choice ?? null;
      ready = true;
      $('connection').textContent = live ? '● LIVE' : 'SYNCING';
      $('hint').textContent = voted ? 'Vote locked. Share the link to bring in backup.' : 'One vote per browser. Watch the leading route change live.';
      render(lift.count ?? 0, pole.count ?? 0);
      controls();
    } catch (error) {
      if (version !== refreshVersion) return;
      $('connection').textContent = 'RECONNECTING';
      $('hint').textContent = 'Could not fetch votes. Check your project setup and refresh.';
      ready = false;
      controls();
      console.error(error);
    }
  }

  for (const b of buttons) b.addEventListener('click', async () => {
    if (busy || voted || !ready) return;
    busy = true;
    controls();
    $('hint').textContent = 'Dispatching…';
    try {
      const { error } = await db.from('delivery_votes').insert({ room, voter, choice: b.dataset.choice });
      if (error && error.code !== '23505') throw error;
      await refresh();
    } catch (error) {
      $('hint').textContent = 'Vote didn’t go through. Try again.';
      console.error(error);
    } finally {
      busy = false;
      controls();
    }
  });

  let pending;
  db.channel('santa:' + room).on('postgres_changes', {
    event: 'INSERT', schema: 'public', table: 'delivery_votes', filter: 'room=eq.' + room
  }, () => {
    clearTimeout(pending);
    pending = setTimeout(refresh, 100);
  }).subscribe((status) => {
    live = status === 'SUBSCRIBED';
    if (ready) $('connection').textContent = live ? '● LIVE' : 'SYNCING';
    if (live) refresh();
  });
  // Recover missed events on reconnection; keep polling only if the socket is unavailable.
  setInterval(() => { if (!live || !ready) refresh(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();
}
connect();
