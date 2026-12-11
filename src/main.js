import { createClient } from '@supabase/supabase-js';
import { ENDINGS, STAMPS, ROUND_SECONDS, readRoom, roundPhase } from './story.js';
import { mountTracker } from './trackerUI.js';
import { mountCctv } from './cctv.js';
import { mountFlyover } from './flyover.js';
import { sound } from './audio.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const room = readRoom(new URLSearchParams(location.search).get('room'));
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const buttons = [...document.querySelectorAll('[data-choice]')];
let voter, voted = null, busy = false, ready = false, refreshVersion = 0, live = false;
let round = null, revealSeen = null, db = null;
let refresh = async () => {};
$('roomName').textContent = 'ROOM: ' + room;
for (let i = 0; i < 24; i++) $('windows').append(document.createElement('span'));

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const flyover = mountFlyover({ reducedMotion, onFly: () => sound.bells() });
mountTracker({ onFlyover: () => { sound.click(); flyover.fly(); } });
mountCctv(document.getElementById('cctv'));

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
  scene3d = mountScene(stage, { reducedMotion, onLiftFloor: (f) => sound.ding(f), onEnding: showStamp });
  scene3d.setRoute(stage.dataset.route, { instant: true });
  if (STAMPS[stage.dataset.route]) showStamp(stage.dataset.route);
  toggle.hidden = false;
  let saved = null;
  try { saved = localStorage.getItem('santa-view'); } catch {}
  setView(saved === 'flat' ? 'flat' : '3d');
}).catch((error) => {
  console.warn('3D view unavailable, showing the flat illustration.', error);
});
const voteLink = () => {
  const link = new URL(location.pathname, location.origin);
  link.searchParams.set('room', room);
  return link;
};
// Projector helper: a big QR of this room's link so the audience joins in one scan.
$('showQr').addEventListener('click', async () => {
  sound.click();
  const { toCanvas } = await import('qrcode');
  const href = voteLink().href;
  await toCanvas($('qrCanvas'), href, { width: 320, margin: 1, color: { dark: '#1d2a44', light: '#ffffff' } });
  $('qrLink').textContent = href.replace(/^https?:\/\//, '');
  $('qrDialog').showModal();
});
$('qrClose').addEventListener('click', () => $('qrDialog').close());
$('share').addEventListener('click', async () => {
  const link = voteLink();
  try {
    await navigator.clipboard.writeText(link.href);
    $('share').textContent = 'Link copied!';
    setTimeout(() => $('share').textContent = 'Copy vote link', 1800);
  } catch {
    window.prompt('Copy this voting link:', link.href);
  }
});

// Badge colour follows connection health so a stale screen is obvious at a glance.
function status(text, state) {
  $('connection').textContent = text;
  $('connection').dataset.state = state;
}
// Compact big tallies (128K) so a busy room never breaks the button layout.
const fmt = (n) => n >= 10000 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : String(n);
function controls() {
  const open = roundPhase(round, Date.now()) === 'open';
  for (const b of buttons) {
    b.disabled = busy || !ready || !open || !!voted;
    b.setAttribute('aria-pressed', String(voted === b.dataset.choice));
  }
  const phase = roundPhase(round, Date.now());
  $('startRound').disabled = busy || !ready || phase === 'open' || phase === 'closing';
}

function pop(choice) {
  const b = $(choice);
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
}

// The stamp lands when the scene finishes acting out the ending (or at once without 3D).
function showStamp(route) {
  if (!STAMPS[route] || stage.dataset.route !== route) return;
  const el = $('stamp');
  el.textContent = STAMPS[route];
  el.hidden = false;
  el.classList.remove('in');
  void el.offsetWidth;
  el.classList.add('in');
  $('replay').hidden = false;
  sound.sting();
}
function hideStamp() {
  $('stamp').hidden = true;
  $('replay').hidden = true;
}
$('replay').addEventListener('click', () => {
  sound.click();
  hideStamp();
  if (scene3d && stage.dataset.view === '3d') scene3d.replay();
  else showStamp(stage.dataset.route);
});

function setRoute(route, instant) {
  if (stage.dataset.route === route) return;
  stage.dataset.route = route;
  hideStamp();
  scene3d?.setRoute(route, { instant });
  if (!scene3d || stage.dataset.view !== '3d') setTimeout(() => showStamp(route), instant ? 0 : 900);
}

function show(lift, pole, total) {
  const phase = roundPhase(round, Date.now());
  const n = round ? '#' + round.round_no + ' ' : '';
  if (phase === 'open' || phase === 'closing') {
    // Suspense: the split stays hidden until the server closes the round.
    $('liftCount').textContent = '?';
    $('poleCount').textContent = '?';
    $('turnout').textContent = `${total} ${total === 1 ? 'vote' : 'votes'} in`;
    scene3d?.setTurnout(total);
    setRoute('round', false);
    $('caseLabel').textContent = `02 / ROUND ${n}· ${total} VOTES SO FAR`;
    $('verdict').textContent = phase === 'open' ? ENDINGS.round[0] : 'Counting the votes…';
    $('punchline').textContent = ENDINGS.round[1];
    return;
  }
  $('liftCount').textContent = fmt(lift);
  $('poleCount').textContent = fmt(pole);
  $('turnout').textContent = round ? `Round ${round.round_no}: ${lift + pole} ${lift + pole === 1 ? 'vote' : 'votes'}` : '';
  scene3d?.setTurnout(-1);
  const route = round ? round.outcome : 'waiting';
  const fresh = revealSeen !== null && revealSeen !== round?.round_no;
  setRoute(route, !fresh);
  if (round) revealSeen = round.round_no;
  $('caseLabel').textContent = round ? `02 / ROUND ${n}RESULT · ${lift + pole} VOTES` : '02 / DELIVERY STATUS';
  $('verdict').textContent = ENDINGS[route][0];
  $('punchline').textContent = ENDINGS[route][1];
}

let lastTotal = 0;
function tickClock() {
  const phase = roundPhase(round, Date.now());
  const clock = $('roundClock');
  if (phase === 'open') {
    const left = Math.ceil((new Date(round.ends_at).getTime() - Date.now()) / 1000);
    clock.hidden = false;
    clock.textContent = Math.min(left, ROUND_SECONDS);
    clock.classList.toggle('hurry', left <= 3);
    $('hint').textContent = voted ? 'Vote locked. Watch the windows light up.' : 'Vote now. One vote per browser per round.';
  } else if (phase === 'closing') {
    clock.hidden = false;
    clock.textContent = '0';
    closeRound();
  } else clock.hidden = true;
  controls();
}

let closing = 0;
async function closeRound() {
  if (!db || !round || Date.now() - closing < 1000) return;
  closing = Date.now();
  const { data, error } = await db.rpc('close_round', { p_room: room, p_round: round.round_no });
  if (!error && data?.outcome) refresh();
}

function connect() {
  if (!url || !key) {
    status('SETUP NEEDED', 'down');
    $('hint').textContent = 'Set your Supabase URL and publishable key to enable voting.';
    return;
  }
  try {
    db = createClient(url, key);
    voter = localStorage.getItem('santa-voter');
    if (!voter || !/^[0-9a-f-]{36}$/.test(voter)) {
      voter = crypto.randomUUID();
      localStorage.setItem('santa-voter', voter);
    }
  } catch (error) {
    status('SETUP NEEDED', 'down');
    $('hint').textContent = 'Open on HTTPS or localhost with browser storage enabled.';
    console.error(error);
    return;
  }

  const count = (r, choice) => db.from('delivery_votes').select('choice', { count: 'exact', head: true }).eq('room', room).eq('round_no', r).eq('choice', choice);
  refresh = async function () {
    const version = ++refreshVersion;
    try {
      const latest = await db.from('delivery_rounds').select('*').eq('room', room).order('round_no', { ascending: false }).limit(1).maybeSingle();
      if (latest.error) throw latest.error;
      const r = latest.data;
      let lift = r?.lift_votes ?? 0, pole = r?.pole_votes ?? 0, mine = null;
      if (r) {
        const q = [db.from('delivery_votes').select('choice').eq('room', room).eq('round_no', r.round_no).eq('voter', voter).maybeSingle()];
        if (!r.outcome) q.push(count(r.round_no, 'lift'), count(r.round_no, 'pole'));
        const [m, l, p] = await Promise.all(q);
        for (const x of [m, l, p]) if (x?.error) throw x.error;
        mine = m.data?.choice ?? null;
        if (!r.outcome) { lift = l.count ?? 0; pole = p.count ?? 0; }
      }
      if (version !== refreshVersion) return;
      round = r;
      voted = mine;
      if (revealSeen === null) revealSeen = r?.outcome ? r.round_no : -1;
      ready = true;
      status(live ? '● LIVE' : 'SYNCING', live ? 'live' : 'sync');
      const total = lift + pole;
      if (round && !round.outcome && total > lastTotal && lastTotal >= 0) { sound.blip(); scene3d?.burst('any'); }
      lastTotal = total;
      if (roundPhase(round, Date.now()) !== 'open') $('hint').textContent = round ? 'Start the next round when the room is ready.' : 'Press start, then everyone has 12 seconds to vote.';
      show(lift, pole, total);
      tickClock();
    } catch (error) {
      if (version !== refreshVersion) return;
      status('RECONNECTING', 'down');
      $('hint').textContent = 'Could not reach the game. Run setup.sql (or migrations/002_rounds.sql) and refresh.';
      ready = false;
      controls();
      console.error(error);
    }
  }

  $('startRound').addEventListener('click', async () => {
    sound.click();
    busy = true;
    controls();
    try {
      const { error } = await db.rpc('start_round', { p_room: room });
      if (error) throw error;
      lastTotal = 0;
      await refresh();
    } catch (error) {
      $('hint').textContent = 'Couldn’t start a round. Try again.';
      console.error(error);
    } finally {
      busy = false;
      controls();
    }
  });

  for (const b of buttons) b.addEventListener('click', async () => {
    if (busy || voted || !ready || roundPhase(round, Date.now()) !== 'open') return;
    busy = true;
    pop(b.dataset.choice);
    controls();
    $('hint').textContent = 'Dispatching…';
    try {
      const { error } = await db.from('delivery_votes').insert({ room, voter, choice: b.dataset.choice, round_no: round.round_no });
      if (error && error.code !== '23505') throw error;
      await refresh();
    } catch (error) {
      $('hint').textContent = roundPhase(round, Date.now()) === 'open' ? 'Vote didn’t go through. Try again.' : 'Too late, that round just closed.';
      console.error(error);
    } finally {
      busy = false;
      controls();
    }
  });

  let pending;
  const soon = () => { clearTimeout(pending); pending = setTimeout(refresh, 100); };
  db.channel('santa:' + room)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'delivery_votes', filter: 'room=eq.' + room }, soon)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_rounds', filter: 'room=eq.' + room }, soon)
    .subscribe((channelState) => {
      live = channelState === 'SUBSCRIBED';
      if (ready) status(live ? '● LIVE' : 'SYNCING', live ? 'live' : 'sync');
      if (live) refresh();
    });
  // Polling backs up the socket; faster while a round is running so the reveal never lags.
  setInterval(() => { const ph = roundPhase(round, Date.now()); if (!live || !ready || ph === 'open' || ph === 'closing') refresh(); }, 2500);
  setInterval(tickClock, 250);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();
}
connect();
