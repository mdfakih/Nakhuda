/** The list of stages on the home page: pointing at one, or reaching it with the keyboard, puts its drawing beside the list. */
const WIDTHS = [720, 1024, 1448] as const;

export const sheetSources = (stage: string): string => WIDTHS.map((width) => `/drawings/stage-${stage}-${width}.avif ${width}w`).join(', ');

export function setupStageList(view: HTMLElement | null): void {
  const source = view?.querySelector('source');
  const picture = view?.querySelector('img');
  if (!view || !source || !picture) return;
  const links = [...view.querySelectorAll<HTMLAnchorElement>('a[data-stage]')];

  const show = (link: HTMLAnchorElement): void => {
    const stage = link.dataset.stage;
    if (!stage || link.hasAttribute('data-shown')) return;
    links.forEach((other) => other.toggleAttribute('data-shown', other === link));
    source.srcset = sheetSources(stage);
    picture.src = `/drawings/stage-${stage}.png`;
    picture.alt = `Drawing for the stage: ${link.textContent ?? ''}`;
  };
  const showFrom = ({ target }: Event): void => {
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[data-stage]') : null;
    if (link) show(link);
  };
  // A finger has no way to point without choosing, so there the first drawing stays.
  view.addEventListener('pointerover', (event) => { if (event.pointerType !== 'touch') showFrom(event); });
  view.addEventListener('focusin', showFrom);
  links[0]?.toggleAttribute('data-shown', true);
}
