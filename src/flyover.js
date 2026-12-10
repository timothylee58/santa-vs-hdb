// Santa's sleigh crosses the whole page now and then; the Wave button calls it on demand.
export function mountFlyover({ reducedMotion, onFly }) {
  const el = document.getElementById('flyover');
  let flying = false;
  function fly() {
    if (flying || reducedMotion) return;
    flying = true;
    el.style.setProperty('--y0', 18 + Math.random() * 30 + 'vh');
    el.style.setProperty('--y1', 4 + Math.random() * 14 + 'vh');
    el.classList.add('go');
    onFly?.();
  }
  el.addEventListener('animationend', (e) => {
    if (e.target !== el) return;
    el.classList.remove('go');
    flying = false;
  });
  if (!reducedMotion) {
    setTimeout(fly, 3500);
    setInterval(() => { if (!document.hidden) fly(); }, 32000);
  }
  return { fly };
}
