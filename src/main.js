import { createClient } from '@supabase/supabase-js';
import { ENDINGS, readRoom, leadingRoute } from './story.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const room = readRoom(new URLSearchParams(location.search).get('room'));
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const buttons = [...document.querySelectorAll('[data-choice]')];
let voter, voted = null, busy = false, ready = false, refreshVersion = 0, live = false;
$('roomName').textContent = 'ROOM: ' + room;
for (let i = 0; i < 24; i++) $('windows').append(document.createElement('span'));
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

// Badge colour follows connection health so a stale screen is obvious at a glance.
function status(text, state) {
  $('connection').textContent = text;
  $('connection').dataset.state = state;
}
function controls() {
  for (const b of buttons) {
    b.disabled = busy || !ready || !!voted;
    b.setAttribute('aria-pressed', String(voted === b.dataset.choice));
  }
}
// Compact big tallies (128K) so a busy room never breaks the button layout.
const fmt = (n) => n >= 10000 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : String(n);
function render(lift, pole) {
  $('liftCount').textContent = fmt(lift);
  $('poleCount').textContent = fmt(pole);
  const route = leadingRoute(lift, pole);
  if ($('stage').dataset.route !== route) $('stage').dataset.route = route;
  $('caseLabel').textContent = '02 / DELIVERY STATUS · ' + (lift + pole).toLocaleString('en') + ' VOTES';
  $('verdict').textContent = ENDINGS[route][0];
  $('punchline').textContent = ENDINGS[route][1];
}
function connect() {
  if (!url || !key) {
    status('SETUP NEEDED', 'down');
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
    status('SETUP NEEDED', 'down');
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
      status(live ? '● LIVE' : 'SYNCING', live ? 'live' : 'sync');
      $('hint').textContent = voted ? 'Vote locked. Share the link to bring in backup.' : 'One vote per browser. Watch the leading route change live.';
      render(lift.count ?? 0, pole.count ?? 0);
      controls();
    } catch (error) {
      if (version !== refreshVersion) return;
      status('RECONNECTING', 'down');
      $('hint').textContent = 'Can’t reach the vote box. Retrying every few seconds…';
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
  }).subscribe((channelState) => {
    live = channelState === 'SUBSCRIBED';
    if (ready) status(live ? '● LIVE' : 'SYNCING', live ? 'live' : 'sync');
    if (live) refresh();
  });
  // Recover missed events on reconnection; keep polling only if the socket is unavailable.
  setInterval(() => { if (!live || !ready) refresh(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();
}
connect();
