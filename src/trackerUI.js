import { trackSanta, formatCountdown, HOME_STOP } from './tracker.js';

const $ = (id) => document.getElementById(id);
const time = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

export function mountTracker({ now = () => Date.now(), onFlyover }) {
  const route = $('route');
  let built = false;

  function build(state) {
    const n = state.stops.length - 1;
    state.stops.forEach((s, i) => {
      const dot = document.createElement('span');
      dot.className = 'routeDot' + (s.name === HOME_STOP ? ' home' : '');
      dot.style.left = (i / n) * 100 + '%';
      route.append(dot);
    });
    const homeIndex = state.stops.indexOf(state.home);
    $('routeHome').style.left = (homeIndex / n) * 100 + '%';
    built = true;
  }

  function tick() {
    const s = trackSanta(now());
    if (!built) build(s);
    const dots = route.querySelectorAll('.routeDot');
    dots.forEach((d, i) => d.classList.toggle('passed', i <= s.index));
    $('routeFill').style.width = s.progress * 100 + '%';
    $('routeSleigh').style.left = s.progress * 100 + '%';
    $('routeHome').textContent = `${HOME_STOP} · ${time.format(s.home.at)}`;

    let title, label, count, next;
    if (s.phase === 'before') {
      title = 'Santa is still packing at the North Pole';
      label = 'Takes off in';
      count = formatCountdown(s.msToNext);
      next = `First stop: ${s.stops[1].name}. Block 1225 gets its parcel at Singapore midnight.`;
    } else if (s.phase === 'flying') {
      const here = s.stops[s.index].name;
      const overHome = here === HOME_STOP;
      title = overHome ? 'Santa is over Block 1225 right now!' : s.msToHome > 0 ? `Santa just left ${here}` : `Santa is past Block 1225, leaving ${here}`;
      label = s.msToHome > 0 ? 'Block 1225 in' : `${s.next.name} in`;
      count = formatCountdown(s.msToHome > 0 ? s.msToHome : s.msToNext);
      next = `Next stop: ${s.next.name} at ${time.format(s.next.at)}`;
    } else {
      title = 'Santa is home. Ho ho ho.';
      label = 'Route complete';
      count = 'All stops done';
      next = 'Every stop on the route has had its delivery.';
    }
    $('trackerTitle').textContent = title;
    $('trackerLabel').textContent = label;
    $('trackerCount').textContent = count;
    $('trackerNext').textContent = next;
    route.dataset.phase = s.phase;
  }

  let waveTimer;
  $('wave').addEventListener('click', () => {
    onFlyover?.();
    const s = trackSanta(now());
    $('waveBack').textContent = s.phase === 'flying' ? 'Santa waved back from the sleigh!' : 'Santa saw that. He’s waving from the workshop.';
    clearTimeout(waveTimer);
    waveTimer = setTimeout(() => ($('waveBack').textContent = ''), 3000);
  });

  tick();
  setInterval(tick, 1000);
}
