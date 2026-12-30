import { samePicks, type Change, type Picks } from '../theme/palette';
import { PRESETS } from '../theme/presets';
import { currentTheme, followOtherPages, wear } from '../theme/store';

const INKS: readonly { readonly key: keyof Picks; readonly name: string }[] = [
  { key: 'land', name: 'Background' },
  { key: 'water', name: 'Water' },
  { key: 'ink', name: 'Text and night' },
  { key: 'mark', name: 'Accent' },
];
const HINT = 'Only this browser shows and remembers your colours.';
const CHANGED: Readonly<Record<Change, string>> = { water: 'water', ink: 'text and night', text: 'text on the background', mark: 'accent' };

type Attributes = Readonly<Record<string, string>>;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Attributes = {}, ...children: readonly (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

/** The policy refuses style attributes in markup. Set from a script, the property is allowed. */
function chip(colour: string): HTMLElement {
  const element = make('i');
  element.style.backgroundColor = colour;
  return element;
}

interface Panel {
  readonly element: HTMLElement;
  /** Shows the theme that the site is wearing. */
  readonly refresh: () => void;
  readonly focus: () => void;
}

function buildPanel(): Panel {
  const presets = PRESETS.map(({ name, picks }) => {
    const input = make('input', { type: 'radio', name: 'colours', value: name });
    input.addEventListener('change', () => show(picks));
    const chips = make('span', { class: 'chips', 'aria-hidden': 'true' }, ...INKS.map(({ key }) => chip(picks[key])));
    return { input, picks, label: make('label', { class: 'preset' }, input, chips, make('span', {}, name)) };
  });
  const inks = INKS.map(({ key, name }) => {
    const input = make('input', { type: 'color' });
    const code = make('code', { 'aria-hidden': 'true' });
    input.addEventListener('input', () => show({ ...currentTheme().picks, [key]: input.value }));
    return { key, input, code, label: make('label', { class: 'own-ink' }, input, make('span', {}, name), code) };
  });
  const note = make('p', { class: 'colours-note', role: 'status' }, HINT);

  const refresh = (): void => {
    const { picks, changed } = currentTheme();
    for (const preset of presets) preset.input.checked = samePicks(preset.picks, picks);
    for (const { key, input, code } of inks) {
      // Writing to the picker that is open would move it under the visitor's hand.
      if (input.value !== picks[key]) input.value = picks[key];
      code.textContent = picks[key];
    }
    // The ready-made themes were made this way. Only someone who mixes their own needs to know why a colour looks different.
    const own = !presets.some(({ input }) => input.checked);
    const text = own && changed.length ? `Made lighter or darker so that you can read it: ${changed.map((what) => CHANGED[what]).join(', ')}.` : HINT;
    if (note.textContent !== text) note.textContent = text;
  };

  const show = (picks: Picks): void => {
    wear(picks);
    refresh();
  };

  const element = make(
    'div',
    { id: 'colours', class: 'colours', role: 'dialog', 'aria-label': 'Colours of this site', tabindex: '-1' },
    make('fieldset', { class: 'presets' }, make('legend', {}, 'Choose a theme'), ...presets.map(({ label }) => label)),
    make('fieldset', { class: 'own' }, make('legend', {}, 'Or pick each colour'), ...inks.map(({ label }) => label)),
    note,
  );
  return { element, refresh, focus: () => (presets.find(({ input }) => input.checked)?.input ?? inks[0]!.input).focus() };
}

/** The "Colours" button in the header, and the panel that it opens: ready-made themes, and a picker for each of the four colours. */
export function setupColours(): void {
  const tools = document.querySelector<HTMLElement>('.site-tools');
  const button = tools?.querySelector<HTMLButtonElement>('#colours-toggle');
  if (!tools || !button) return;
  let panel: Panel | null = null;
  const isOpen = (): boolean => button.getAttribute('aria-expanded') === 'true';
  const close = (): void => {
    if (panel) panel.element.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  };
  const open = (): void => {
    if (!panel) {
      panel = buildPanel();
      button.after(panel.element);
      button.setAttribute('aria-controls', panel.element.id);
    }
    panel.refresh();
    panel.element.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    panel.focus();
  };
  button.addEventListener('click', () => (isOpen() ? close() : open()));
  tools.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return;
    close();
    button.focus();
  });
  tools.addEventListener('focusout', ({ relatedTarget }) => {
    if (relatedTarget instanceof Node && !panel?.element.contains(relatedTarget) && relatedTarget !== button) close();
  });
  document.addEventListener('pointerdown', ({ target }) => {
    if (isOpen() && target instanceof Node && !panel?.element.contains(target) && !button.contains(target)) close();
  });
  followOtherPages(() => panel?.refresh());
  button.hidden = false;
}
