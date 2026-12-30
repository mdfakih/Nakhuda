import { composeBrief, emptyBrief, mailLink, validateBrief, whatsAppLink, type Brief } from '../lib/brief';

const FIELDS = Object.keys(emptyBrief) as (keyof Brief)[];

/** The contact form. It writes a message and hands it to the visitor's own app or clipboard; nothing is sent from here. */
export function setupBrief(): void {
  const form = document.querySelector<HTMLFormElement>('#brief');
  const status = document.querySelector<HTMLElement>('#brief-status');
  if (!form || !status) return;
  form.hidden = false;
  const control = (name: string): HTMLInputElement | null => form.elements.namedItem(name) as HTMLInputElement | null;
  const read = (): Brief => Object.fromEntries(FIELDS.map((name) => [name, control(name)?.value ?? ''])) as unknown as Brief;

  const showProblems = (brief: Brief): boolean => {
    const problems = validateBrief(brief);
    for (const name of FIELDS) {
      const field = control(name);
      const note = document.querySelector(`#brief-${name}-problem`);
      const problem = problems[name] ?? '';
      if (note) note.textContent = problem;
      if (problem) field?.setAttribute('aria-invalid', 'true');
      else field?.removeAttribute('aria-invalid');
    }
    const first = FIELDS.find((name) => problems[name]);
    if (first) control(first)?.focus();
    return !first;
  };

  const send = async (way: string, text: string): Promise<string> => {
    if (way === 'whatsapp' && form.dataset.whatsapp) {
      open(whatsAppLink(form.dataset.whatsapp, text), '_blank', 'noopener,noreferrer');
      return 'WhatsApp should open with your message. Press send there.';
    }
    if (way === 'email' && form.dataset.email) {
      location.href = mailLink(form.dataset.email, 'A building in Bhiwandi', text);
      return 'Your email app should open with your message. Press send there.';
    }
    await navigator.clipboard.writeText(text);
    return 'Message copied. Paste it wherever you want to send it.';
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const brief = read();
    if (!showProblems(brief)) {
      status.textContent = '';
      return;
    }
    const way = event.submitter instanceof HTMLButtonElement ? event.submitter.value : 'copy';
    send(way, composeBrief(brief)).then(
      (message) => { status.textContent = message; },
      () => { status.textContent = 'Your browser did not allow that. Try another button, or write to the practice directly.'; },
    );
  });
  form.addEventListener('input', (event) => {
    const field = event.target as HTMLElement;
    if (field.hasAttribute('aria-invalid')) showFixed(field as HTMLInputElement);
  });
  const showFixed = (field: HTMLInputElement): void => {
    const problem = validateBrief(read())[field.name as keyof Brief];
    const note = document.querySelector(`#brief-${field.name}-problem`);
    if (note) note.textContent = problem ?? '';
    if (!problem) field.removeAttribute('aria-invalid');
  };
}
