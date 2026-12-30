import { clamp } from '../gl/math';
import { Spin } from '../motion/spin';

/** The drum leans back a little, in degrees, so that the cards on its far side show above the ones in front. */
const LEAN = 4;
/** Some browsers cannot draw in depth. There the drum lies flat, and leaning moves nothing. */
const DEEP = matchMedia('(-webkit-transform-3d)').matches;

/** Eight cards on a drum. Drag or flick it, use the arrows, or let the scroll nudge it. */
export function setupRing(moving: () => boolean): void {
  const ring = document.querySelector<HTMLElement>('#ring');
  const drum = ring?.querySelector<HTMLElement>('.ring-cards');
  const controls = document.querySelector<HTMLElement>('.ring-controls');
  const status = document.querySelector<HTMLElement>('#ring-status');
  if (!ring || !drum || !controls || !status) return;
  const cards = [...drum.querySelectorAll<HTMLElement>('li')];
  const names = cards.map((card) => card.querySelector('h3')?.textContent ?? '');
  const step = 360 / cards.length;
  const spin = new Spin({ keep: 0.12, limit: 620 });
  let goal: number | null = 0;
  let request = 0;
  let last = 0;
  let front = -1;
  let visible = false;
  let radius = 0;

  const wrap = (i: number): number => ((i % cards.length) + cards.length) % cards.length;
  const measure = (): void => {
    radius = Math.round((drum.clientWidth * 1.08) / 2 / Math.tan(Math.PI / cards.length));
    cards.forEach((card, i) => { card.style.transform = moving() ? `rotateY(${i * step}deg) translateZ(${radius}px)` : ''; });
    if (!moving()) drum.style.transform = '';
  };
  const announce = (index: number, aloud: boolean): void => {
    status.setAttribute('aria-live', aloud ? 'polite' : 'off');
    status.textContent = `${names[index]}, ${index + 1} of ${cards.length}`;
  };
  const place = (): void => {
    // Leaning lowers the front card. Lifting the drum by as much keeps that card where the layout made room for it.
    const lift = DEEP ? radius * Math.sin((LEAN * Math.PI) / 180) : 0;
    drum.style.transform = `translate3d(0, ${-lift.toFixed(1)}px, ${-radius}px) rotateX(${-LEAN}deg) rotateY(${spin.angle.toFixed(3)}deg)`;
    cards.forEach((card, i) => {
      const facing = Math.cos(((i * step + spin.angle) * Math.PI) / 180);
      card.style.setProperty('--shade', clamp((1 - facing) * 0.75, 0, 0.5).toFixed(3));
    });
    const now = wrap(Math.round(-spin.angle / step));
    if (now !== front) {
      front = now;
      // Browsers that draw without depth would otherwise paint the cards in the order they are written.
      cards.forEach((card, i) => { card.style.zIndex = `${cards.length - Math.min(wrap(i - front), wrap(front - i))}`; });
      announce(front, false);
    }
  };
  const draw = (now: number): void => {
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    spin.advance(dt);
    if (goal === null && !held && Math.abs(spin.speed) < 26) goal = Math.round((spin.angle + spin.speed * 0.25) / step) * step;
    if (goal !== null) {
      // Critically damped: it arrives without swinging past.
      const pull = 7.5;
      spin.speed += ((goal - spin.angle) * pull * pull - 2 * pull * spin.speed) * dt;
      if (Math.abs(goal - spin.angle) < 0.02 && Math.abs(spin.speed) < 0.2) {
        spin.angle = goal;
        spin.speed = 0;
      }
    }
    place();
    const still = goal !== null && spin.angle === goal && spin.speed === 0;
    request = still || !visible || !moving() ? 0 : requestAnimationFrame(draw);
  };
  const wake = (): void => {
    if (request || !visible || !moving()) return;
    last = performance.now();
    request = requestAnimationFrame(draw);
  };
  const turn = (by: number): void => {
    goal = Math.round((goal ?? spin.angle) / step) * step - by * step;
    announce(wrap(Math.round(-goal / step)), true);
    wake();
  };

  let held: { readonly id: number; readonly x: number; readonly at: number } | null = null;
  ring.addEventListener('pointerdown', (event) => {
    if (!moving() || (event.target as Element).closest('a, button')) return;
    held = { id: event.pointerId, x: event.clientX, at: event.timeStamp };
    ring.setPointerCapture(event.pointerId);
    goal = null;
    spin.grab();
    wake();
  });
  ring.addEventListener('pointermove', (event) => {
    if (held?.id !== event.pointerId) return;
    spin.drag((event.clientX - held.x) * 0.24, (event.timeStamp - held.at) / 1000);
    held = { id: held.id, x: event.clientX, at: event.timeStamp };
  });
  const release = (event: PointerEvent): void => {
    if (held?.id !== event.pointerId) return;
    held = null;
    spin.release();
    wake();
  };
  ring.addEventListener('pointerup', release);
  ring.addEventListener('pointercancel', release);
  controls.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    turn(by);
  });
  document.querySelector('#ring-back')?.addEventListener('click', () => turn(-1));
  document.querySelector('#ring-next')?.addEventListener('click', () => turn(1));

  let lastScroll = scrollY;
  addEventListener('scroll', () => {
    const moved = scrollY - lastScroll;
    lastScroll = scrollY;
    if (!visible || held || !moving() || Math.abs(moved) > innerHeight) return;
    goal = null;
    spin.knock(-moved * 0.55);
    wake();
  }, { passive: true });
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    wake();
  }).observe(ring);
  const refresh = (): void => {
    controls.hidden = !moving();
    measure();
    if (moving()) place();
  };
  addEventListener('resize', refresh, { passive: true });
  document.addEventListener('motionchange', refresh);
  refresh();
}
