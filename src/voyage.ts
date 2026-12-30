import type { Device } from './gl/renderer';
import type { Stage } from './motion/stage';

const root = document.documentElement;
/** Pinned scenes need some height, and more where text wraps early. public/boot.js asks the same question before first paint. */
const roomy = matchMedia('(min-height: 480px) and (min-width: 340px), (min-height: 600px)');
/** Milliseconds to wait for the drawings before settling for the still page. */
const PATIENCE = 25_000;
/** Milliseconds between leaving a form field and looking at the window's height again, so a phone's keyboard can slide away. */
const KEYBOARD_PAUSE = 500;

export const moving = (): boolean => root.dataset.motion === 'on';
/** False where a motion switch would do nothing: public/boot.js found the browser unfit, or the window is too short for pinned scenes. */
export const canMove = (): boolean => 'capable' in root.dataset && roomy.matches;

/** The part of the page that a hash names, or nothing if there is none or the address was copied badly. */
export function targetOf(hash: string): HTMLElement | null {
  try {
    const id = decodeURIComponent(hash.slice(1));
    return id ? document.getElementById(id) : null;
  } catch {
    return null;
  }
}

const sectionInView = (): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('main > section')].findLast((s) => s.getBoundingClientRect().top <= innerHeight * 0.4);

const sceneInView = (): string => sectionInView()?.dataset.scene ?? 'hero';

const isWriting = (): boolean => Boolean(document.activeElement?.closest('#brief'));

/** Browsers that keep their memory or cores to themselves count as able. */
function device(): Device {
  const { deviceMemory = 8, hardwareConcurrency = 8 } = navigator as Navigator & { readonly deviceMemory?: number };
  return { coarse: matchMedia('(pointer: coarse)').matches, modest: deviceMemory <= 2 || hardwareConcurrency <= 2, patient: 'chosen' in root.dataset };
}

/** The next page opened in this tab starts still: public/boot.js looks for this. */
function noteSlow(): void {
  try {
    sessionStorage.setItem('slow', '');
  } catch {
    // Private windows may refuse storage. The next page then finds out for itself.
  }
}

/** Turns the moving page on and off, and keeps the visitor's place while the page changes shape under them. */
export class Voyage {
  #stage: Stage | null = null;
  /** Set while a short window or a printer needs the still page and motion was on: the scene to return to. */
  #resumeAt: string | null = null;
  /** The visitor has scrolled, touched or typed: from then on the page leaves its position to them. */
  #steered = false;
  #recheck = 0;

  constructor(private readonly onChange: (failed?: boolean) => void) {
    roomy.addEventListener('change', this.#fit);
    addEventListener('focusout', () => {
      clearTimeout(this.#recheck);
      this.#recheck = window.setTimeout(this.#fit, KEYBOARD_PAUSE);
    });
    addEventListener('beforeprint', () => this.#interrupt());
    addEventListener('afterprint', this.#fit);
    addEventListener('scroll', () => {
      // Once the window has grown, the still page has already flowed anew and says nothing about the old place.
      if (this.#resumeAt !== null && !roomy.matches) this.#resumeAt = sceneInView();
    }, { passive: true });
    for (const sign of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
      addEventListener(sign, () => { this.#steered = true; }, { once: true, passive: true, capture: true });
    }
  }

  get stage(): Stage | null {
    return this.#stage;
  }

  /** Follows up on what public/boot.js decided before first paint. */
  async begin(): Promise<void> {
    if (!('wanted' in root.dataset)) return;
    // On a slow line there is time to turn the phone before this script arrives.
    if (!roomy.matches) {
      this.#resumeAt = sceneInView();
      if (moving()) this.pause();
      return;
    }
    if (!moving()) return this.play();
    await this.#launch(() => this.#arrive());
    // Browsers go to the top of the linked section once more when everything has loaded. From anywhere else, leave it be.
    const top = targetOf(location.hash)?.getBoundingClientRect().top;
    if (top !== undefined && top > -2 && top < innerHeight * 0.25) this.#arrive();
  }

  /** The page keeps its present form until the code for the other one is here. */
  play(at?: string): Promise<void> {
    let scene = at;
    return this.#launch(
      () => { if (scene) this.#stage?.rest(scene); },
      () => {
        scene ??= sceneInView();
        // The window may have become too short while the code was on its way.
        if (roomy.matches) root.dataset.motion = 'on';
        else this.#resumeAt = scene;
      },
    );
  }

  pause(): void {
    const section = sectionInView();
    this.#stage?.stop();
    this.#stage = null;
    root.dataset.motion = 'off';
    delete root.dataset.letters;
    delete root.dataset.ready;
    delete root.dataset.liquid;
    for (const element of document.querySelectorAll<HTMLElement>('main [style]')) element.removeAttribute('style');
    for (const count of document.querySelectorAll<HTMLElement>('[data-count]')) count.textContent = count.previousElementSibling?.textContent ?? '';
    // A canvas gives out one context in its life. Motion that starts again needs a new one.
    const canvas = document.querySelector('#chart');
    canvas?.replaceWith(canvas.cloneNode());
    this.#announce();
    section?.scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  async #launch(settle: () => void, prepare?: () => void): Promise<void> {
    let stage: Stage | null = null;
    const fail = (reason: unknown): void => {
      if (this.#stage !== stage) return;
      console.warn('Showing the still version of this page.', reason);
      if (moving()) this.pause();
      this.onChange(true);
    };
    const patience = setTimeout(() => fail(new Error('The drawings took too long to arrive')), PATIENCE);
    try {
      const { Stage } = await import('./motion/stage');
      prepare?.();
      const canvas = document.querySelector<HTMLCanvasElement>('#chart');
      if (!moving() || !canvas || this.#stage) return;
      stage = new Stage({ canvas, device: device(), onFail: fail, onSlow: () => { noteSlow(); this.pause(); } });
      this.#stage = stage;
      stage.begin();
      this.#announce();
      settle();
      await stage.load();
    } catch (reason) {
      fail(reason);
    } finally {
      clearTimeout(patience);
    }
  }

  /** A link such as /#work lands at the top of its section, before the text has come up. Go on to where the text rests. */
  #arrive(): void {
    const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    // After a reload or a step back the browser returns to the old place. A visitor who has begun to scroll knows better too.
    if (this.#steered || !location.hash || (visit && visit.type !== 'navigate')) return;
    const scene = targetOf(location.hash)?.dataset.scene;
    if (scene) this.#stage?.rest(scene);
  }

  #interrupt(): void {
    if (!moving()) return;
    this.#resumeAt = sceneInView();
    this.pause();
  }

  #announce(): void {
    document.dispatchEvent(new Event('motionchange'));
    this.onChange();
  }

  /** A phone on its side, or a page at 400% zoom, is too short for pinned scenes. */
  readonly #fit = (): void => {
    // Some phones shrink the window while the keyboard is up. That is no reason to change the page under someone's typing.
    if (isWriting()) return;
    if (!roomy.matches) {
      this.#interrupt();
    } else if (this.#resumeAt !== null) {
      const scene = this.#resumeAt;
      this.#resumeAt = null;
      void this.play(scene);
    }
    this.onChange();
  };
}
