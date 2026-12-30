import { describe, expect, it } from 'vitest';
import { FADE, Greeting, fingerShows } from '../../src/motion/greeting';

/** Runs a greeting at 20 frames a second. Returns the times, in seconds, at which each showing began. */
function showings(greeting: Greeting, seconds: number, free: (age: number) => boolean = () => true): number[] {
  const starts: number[] = [];
  let playing = false;
  for (let i = 0; i <= seconds * 20; i++) {
    const step = greeting.next(i / 20, free(i / 20));
    if (step && !playing) starts.push(i / 20);
    playing = step !== null && step[1] < 1;
  }
  return starts;
}

describe('Greeting with a finger', () => {
  it('starts early, comes back a few times, and then leaves the visitor in peace', () => {
    const starts = showings(new Greeting(true), 120);
    expect(starts).toHaveLength(3);
    expect(starts[0]).toBeLessThan(1.5);
    expect(starts[1]! - starts[0]!).toBeGreaterThan(6);
  });

  it('never comes back once the visitor has swiped', () => {
    const greeting = new Greeting(true);
    expect(showings(greeting, 3)).toHaveLength(1);
    greeting.stop();
    expect(showings(greeting, 60)).toEqual([]);
  });

  it('stays away from someone who swiped before motion was paused and played again', () => {
    expect(showings(new Greeting(true, true), 60)).toEqual([]);
  });

  it('waits for a visitor who scrolls straight away, and shows when they are back at the name', () => {
    const starts = showings(new Greeting(true), 40, (age) => age < 0.5 || age > 20);
    expect(starts[0]).toBeGreaterThan(20.5);
    expect(starts[0]).toBeLessThan(22);
  });

  it('gives way at once to a finger or a scroll', () => {
    const greeting = new Greeting(true);
    for (let age = 0; age < 2; age += 0.05) greeting.next(age, true);
    expect(greeting.next(2, false)).toBeNull();
    expect(greeting.next(2.05, true)).toBeNull();
  });

  it('runs without gaps from one end of the name to the other', () => {
    const greeting = new Greeting(true);
    const steps = Array.from({ length: 80 }, (_, i) => greeting.next(i / 20, true)).filter((step) => step !== null);
    expect(steps[0]![0]).toBe(0);
    expect(steps.at(-1)![1]).toBe(1);
    steps.slice(1).forEach((step, i) => expect(step[0]).toBe(steps[i]![1]));
  });
});

describe('Greeting with a mouse', () => {
  it('shows once, after the map has grown', () => {
    const starts = showings(new Greeting(false), 60);
    expect(starts).toHaveLength(1);
    expect(starts[0]).toBeGreaterThan(3.4);
  });

  it('does not turn up late, after the page was in the background', () => {
    const greeting = new Greeting(false);
    expect(greeting.next(1, true)).toBeNull();
    expect(greeting.next(30, true)).toBeNull();
    expect(showings(greeting, 60)).toEqual([]);
  });

  it('is not needed by someone who is moving already', () => {
    expect(showings(new Greeting(false), 60, (age) => age < 2 || age > 10)).toEqual([]);
  });
});

describe('fingerShows', () => {
  it('fades in and out, and is never solid', () => {
    expect(fingerShows(0)).toBe(0);
    expect(fingerShows(1)).toBe(0);
    expect(fingerShows(0.5)).toBe(FADE);
    expect(FADE).toBeLessThan(1);
  });
});
