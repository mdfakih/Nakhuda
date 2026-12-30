import { describe, expect, it } from 'vitest';
import { composeBrief, emptyBrief, LIMITS, mailLink, validateBrief, whatsAppLink } from '../../src/lib/brief.ts';

const brief = { ...emptyBrief, building: 'home', place: 'Kariwali, Bhiwandi', area: '250', unit: 'sqm', stage: 'land', notes: 'Two floors.', name: 'Asma' };
const textOf = (link: string, key: string) => new URL(link).searchParams.get(key) ?? '';

describe('validateBrief', () => {
  it('accepts a complete brief, and one with only the two required answers', () => {
    expect(validateBrief(brief)).toEqual({});
    expect(validateBrief({ ...emptyBrief, building: 'mill', place: 'Anjur' })).toEqual({});
  });

  it('says what is missing in plain words', () => {
    const problems = validateBrief(emptyBrief);
    expect(Object.keys(problems).sort()).toEqual(['building', 'place']);
    expect(problems.place).toMatch(/where the plot is/i);
  });

  it('treats blanks and control characters as empty', () => {
    expect(validateBrief({ ...brief, place: ' \u0000\t ' })).toHaveProperty('place');
  });

  it.each(['abc', '-4', '0', '1e5', '12.3.4', 'Infinity', '99999999999'])('refuses %s as an area', (area) => {
    expect(validateBrief({ ...brief, area }).area).toMatch(/number/i);
  });

  it.each(['250', '1,200', '12.5', ' 90 '])('accepts %s as an area', (area) => {
    expect(validateBrief({ ...brief, area })).toEqual({});
  });

  it('refuses choices that are not on the list', () => {
    const problems = validateBrief({ ...brief, building: 'castle', unit: 'acre', stage: 'toString' });
    expect(Object.keys(problems).sort()).toEqual(['building', 'stage', 'unit']);
  });

  it('ignores the unit when no area is given', () => {
    expect(validateBrief({ ...brief, area: '', unit: '' })).toEqual({});
  });

  it('limits length and tells the visitor both numbers', () => {
    const problems = validateBrief({ ...brief, notes: 'x'.repeat(LIMITS.notes + 24), name: 'n'.repeat(LIMITS.name + 1) });
    expect(problems.notes).toContain(String(LIMITS.notes));
    expect(problems.notes).toContain(String(LIMITS.notes + 24));
    expect(problems).toHaveProperty('name');
  });
});

describe('composeBrief', () => {
  it('writes a readable message', () => {
    expect(composeBrief(brief)).toBe(
      ['Hello, I would like to talk about a building.', '', 'Building: A home', 'Place: Kariwali, Bhiwandi', 'Plot area: 250 sq m', 'Stage: I have the plot, nothing is drawn yet', '', 'Two floors.', '', 'Asma'].join('\n'),
    );
  });

  it('leaves out what was not answered', () => {
    const text = composeBrief({ ...emptyBrief, building: 'renovation', place: 'Nizampur' });
    expect(text).not.toMatch(/area|stage|undefined|null/i);
    expect(text.endsWith('Place: Nizampur')).toBe(true);
  });

  it('strips control and direction-override characters but keeps line breaks in notes', () => {
    const text = composeBrief({ ...brief, place: 'Bhiwandi\r\nBcc: x\u202E', notes: 'one\r\ntwo\u0007\n\n\n\nthree' });
    expect(text).toContain('Place: Bhiwandi Bcc: x\n');
    expect(text).toContain('one\ntwo\n\nthree');
  });

  it('keeps Urdu and Marathi intact, joiners included', () => {
    const place = 'بھیونڈی भिवंडी क्\u200dष';
    expect(composeBrief({ ...brief, place })).toContain(`Place: ${place}`);
  });
});

describe('links', () => {
  it('builds a WhatsApp link from a number in any common form', () => {
    const link = whatsAppLink('+91 98765-43210', 'Hello & welcome\nline two');
    expect(link.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(textOf(link, 'text')).toBe('Hello & welcome\nline two');
  });

  it('refuses a number that cannot be an international one', () => {
    expect(() => whatsAppLink('12345', 'x')).toThrow(/number/i);
  });

  it('builds a mail link with encoded line breaks and no room for extra headers', () => {
    const link = mailLink('hello@example.in', 'Building\r\nBcc: other@example.in', 'a\nb');
    expect(link).toBe('mailto:hello@example.in?subject=Building%20Bcc%3A%20other%40example.in&body=a%0D%0Ab');
  });

  it('refuses an address that is not one', () => {
    expect(() => mailLink('hello@example.in?bcc=x@y.z', 's', 'b')).toThrow(/address/i);
  });

  it('shortens a long mail body so the link still opens on Windows, and says so', () => {
    const link = mailLink('hello@example.in', 'Building', 'भिवंडी '.repeat(200));
    expect(link.length).toBeLessThanOrEqual(2000);
    expect(decodeURIComponent(link)).toMatch(/cut short/i);
  });

  it('never cuts a character in half', () => {
    const link = mailLink('hello@example.in', 'B', '\u{1F3E0}'.repeat(400));
    expect(() => decodeURIComponent(link)).not.toThrow();
  });
});
