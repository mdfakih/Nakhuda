/**
 * The contact form writes a message in the visitor's browser. These functions check the answers,
 * compose the text and build links to the visitor's own apps. Nothing here sends or stores anything.
 */
export const BUILDINGS = {
  home: 'A home',
  housing: 'A housing project',
  commercial: 'A shop or office',
  mill: 'A mill or godown',
  renovation: 'Work on an existing building',
  other: 'Something else',
} as const;

export const UNITS = { sqm: 'sq m', sqft: 'sq ft', guntha: 'guntha' } as const;

export const STAGES = {
  idea: 'It is an idea, I have no plot yet',
  land: 'I have the plot, nothing is drawn yet',
  drawings: 'Drawings exist',
  site: 'Building work has started',
} as const;

export const LIMITS = { place: 120, notes: 900, name: 80 } as const;

export interface Brief {
  readonly building: string;
  readonly place: string;
  readonly area: string;
  readonly unit: string;
  readonly stage: string;
  readonly notes: string;
  readonly name: string;
}
export type BriefProblems = Partial<Record<keyof Brief, string>>;

export const emptyBrief: Brief = { building: '', place: '', area: '', unit: 'sqm', stage: '', notes: '', name: '' };

const LARGEST_AREA = 10_000_000;
/** Windows refuses to open mail links longer than about 2,080 characters. */
const LONGEST_MAIL_LINK = 2000;
const LONGEST_CHAT_LINK = 7000;
const CUT_NOTE = '\n\n[Cut short to fit. Copy the full message from the page.]';

const CONTROL = /\p{Cc}/gu;
/** Direction overrides can disguise text. Joiners stay: Urdu and Marathi spelling needs them. */
const UNSAFE = /[\u202A-\u202E\u2066-\u2069]|\p{Cs}/gu;

const cleanLine = (value: string): string =>
  value.normalize('NFC').replace(UNSAFE, '').replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();

const cleanText = (value: string): string =>
  value
    .normalize('NFC')
    .replace(UNSAFE, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\t/g, ' ').replace(CONTROL, '').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const labelFor = (choices: Readonly<Record<string, string>>, key: string): string | undefined =>
  Object.hasOwn(choices, key) ? choices[key] : undefined;

function areaProblem(area: string): string | undefined {
  const plain = area.replaceAll(',', '');
  const value = Number(plain);
  const valid = /^\d{1,8}(?:\.\d{1,2})?$/.test(plain) && value > 0 && value <= LARGEST_AREA;
  return valid ? undefined : 'Write the plot area as a number, for example 250.';
}

const tooLong = (what: string, length: number, limit: number): string | undefined =>
  length > limit ? `Keep ${what} to ${limit} characters or fewer. You have ${length}.` : undefined;

export function validateBrief(brief: Brief): BriefProblems {
  const place = cleanLine(brief.place);
  const area = cleanLine(brief.area);
  const checks: [keyof Brief, string | undefined][] = [
    ['building', labelFor(BUILDINGS, brief.building) ? undefined : 'Choose what you want to build.'],
    ['place', place ? tooLong('the place', place.length, LIMITS.place) : 'Say where the plot is. An area, a road or a survey number is enough.'],
    ['area', area ? areaProblem(area) : undefined],
    ['unit', area && !labelFor(UNITS, brief.unit) ? 'Choose a unit for the area.' : undefined],
    ['stage', brief.stage && !labelFor(STAGES, brief.stage) ? 'Choose a stage from the list, or leave it open.' : undefined],
    ['notes', tooLong('the notes', cleanText(brief.notes).length, LIMITS.notes)],
    ['name', tooLong('your name', cleanLine(brief.name).length, LIMITS.name)],
  ];
  return Object.fromEntries(checks.filter(([, problem]) => problem)) as BriefProblems;
}

export function composeBrief(brief: Brief): string {
  const building = labelFor(BUILDINGS, brief.building);
  const unit = labelFor(UNITS, brief.unit);
  const stage = labelFor(STAGES, brief.stage);
  const place = cleanLine(brief.place);
  const area = cleanLine(brief.area);
  const facts = [
    building && `Building: ${building}`,
    place && `Place: ${place}`,
    area && unit && `Plot area: ${area} ${unit}`,
    stage && `Stage: ${stage}`,
  ].filter(Boolean);
  return ['Hello, I would like to talk about a building.', facts.join('\n'), cleanText(brief.notes), cleanLine(brief.name)]
    .filter(Boolean)
    .join('\n\n');
}

const encode = (text: string): string => encodeURIComponent(text.replace(UNSAFE, ''));

/** Appends as much of the text as the limit allows, cutting between characters and saying so. */
function linkWithin(limit: number, base: string, text: string, encodeText: (text: string) => string): string {
  const whole = base + encodeText(text);
  if (whole.length <= limit) return whole;
  const characters = Array.from(text);
  const shortened = (count: number) => base + encodeText(characters.slice(0, count).join('').trimEnd() + CUT_NOTE);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (shortened(middle).length <= limit) low = middle;
    else high = middle - 1;
  }
  return shortened(low);
}

export function whatsAppLink(number: string, text: string): string {
  const digits = number.replace(/\D/g, '');
  if (!/^[1-9]\d{10,14}$/.test(digits)) throw new RangeError('The WhatsApp number needs its country code, for example +91 and ten digits.');
  return linkWithin(LONGEST_CHAT_LINK, `https://wa.me/${digits}?text=`, text, encode);
}

export function mailLink(address: string, subject: string, text: string): string {
  if (!/^[^\s@?&,;:%<>"]+@[^\s@?&,;:%<>"]+\.[^\s@?&,;:%<>"]+$/.test(address)) throw new RangeError(`Not an email address: ${address}`);
  const base = `mailto:${address}?subject=${encode(cleanLine(subject))}&body=`;
  return linkWithin(LONGEST_MAIL_LINK, base, text, (body) => encode(body.replace(/\r?\n/g, '\r\n')));
}
