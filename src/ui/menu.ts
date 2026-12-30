/** Small-screen menu: a disclosure that closes on Escape, on choosing a link and on focus leaving. */
export function setupMenu(): void {
  const header = document.querySelector<HTMLElement>('.site-header');
  const button = document.querySelector<HTMLButtonElement>('#menu-toggle');
  const menu = document.querySelector<HTMLElement>('#menu');
  if (!header || !button || !menu) return;
  button.hidden = false;
  const set = (open: boolean): void => {
    header.toggleAttribute('data-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Close' : 'Menu';
  };
  button.addEventListener('click', () => set(!header.hasAttribute('data-open')));
  menu.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) set(false);
  });
  // Both open below the header, so one makes way for the other.
  document.querySelector('#colours-toggle')?.addEventListener('click', () => set(false));
  header.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !header.hasAttribute('data-open')) return;
    set(false);
    button.focus();
  });
  header.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !header.contains(next)) set(false);
  });
}
