import type { QuietZone } from '../gl/composite';
import { clamp, smoothstep } from '../gl/math';
import type { Anchor, SceneName } from './score';

interface Scene {
  readonly element: HTMLElement;
  readonly pinned: boolean;
  /** Day or night, as written in the page. */
  readonly tone: string;
  top: number;
  height: number;
}

interface Panel {
  readonly element: HTMLElement;
  readonly scene: Scene;
  readonly times: readonly [number, number, number, number];
  shown: number;
}

const LEAN_DEGREES = 14;
const RISE_PIXELS = 46;

/** Presence of a panel at scene progress p: rises between the first two times, leaves between the last two. */
export function presence(p: number, [in0, in1, out0, out1]: readonly [number, number, number, number]): number {
  const arrive = in1 <= in0 ? 1 : smoothstep(in0, in1, p);
  const leave = out1 <= out0 ? 0 : smoothstep(out0, out1, p);
  return arrive * (1 - leave);
}

/** Reads the page's scenes, turns scroll into scene progress, and moves the text that belongs to them. */
export class Scenes {
  readonly #scenes = new Map<SceneName, Scene>();
  readonly #panels: Panel[] = [];
  readonly #quiet: { readonly element: HTMLElement; readonly panel: Panel | null }[] = [];
  #shown: readonly { readonly element: HTMLElement; readonly panel: Panel | null }[] = [];
  #viewport = innerHeight;

  constructor(root: ParentNode) {
    for (const element of root.querySelectorAll<HTMLElement>('[data-scene]')) {
      const scene: Scene = { element, pinned: element.classList.contains('scene'), tone: element.dataset.tone ?? 'day', top: 0, height: 0 };
      this.#scenes.set(element.dataset.scene as SceneName, scene);
      for (const panel of element.querySelectorAll<HTMLElement>('[data-show]')) {
        const times = panel.dataset.show!.trim().split(/\s+/).map(Number);
        if (times.length !== 4 || times.some(Number.isNaN)) throw new Error(`data-show needs four numbers, got "${panel.dataset.show}"`);
        this.#panels.push({ element: panel, scene, times: times as [number, number, number, number], shown: -1 });
      }
    }
    for (const element of document.querySelectorAll<HTMLElement>('[data-quiet], .brand, #menu-toggle, .site-nav ul, .site-tools')) {
      this.#quiet.push({ element, panel: this.#panels.find((p) => p.element === element) ?? null });
    }
    this.measure(this.#viewport);
  }

  /** Returns true if any scene has moved or changed size since the last time. */
  measure(viewport: number): boolean {
    let changed = false;
    this.#viewport = viewport;
    const offset = scrollY;
    // A closed menu still has a box. Text inside it is not on screen and needs no quiet ground.
    this.#shown = this.#quiet.filter(({ element }) => !element.closest('.site-nav') || getComputedStyle(element).visibility !== 'hidden');
    for (const scene of this.#scenes.values()) {
      const box = scene.element.getBoundingClientRect();
      const top = box.top + offset;
      changed ||= Math.abs(top - scene.top) > 1 || Math.abs(box.height - scene.height) > 1;
      scene.top = top;
      scene.height = box.height;
    }
    return changed;
  }

  /**
   * Remembers a scroll position. The function it returns finds the same place once the page has changed shape: as far
   * through a pinned scene as before, or as many pixels into one that scrolls freely.
   */
  mark(scroll: number): () => number {
    const scenes = [...this.#scenes.values()];
    const scene = scenes.findLast((s) => s.top <= scroll + 1) ?? scenes[0]!;
    const past = scroll - scene.top;
    if (!scene.pinned) return () => scene.top + past;
    const run = (): number => Math.max(1, scene.height - this.#viewport);
    const through = past / run();
    return () => scene.top + through * run();
  }

  /** Scroll position for a scene's progress. Pinned scenes run while pinned; the others while they rise into view. */
  readonly at: Anchor = (name, p) => {
    const scene = this.#scenes.get(name);
    if (!scene) throw new Error(`No scene named ${name}`);
    return scene.pinned ? scene.top + p * Math.max(1, scene.height - this.#viewport) : scene.top - this.#viewport * (1 - p);
  };

  /** Where to scroll so that an element which has just been focused can be seen, or null if it can be seen already. */
  restFor(element: Node): number | null {
    const panel = this.#panels.find((p) => p.element.contains(element));
    if (!panel || panel.shown > 0.9) return null;
    const { scene, times } = panel;
    return scene.top + ((Math.max(0, times[1]) + times[2]) / 2) * Math.max(1, scene.height - this.#viewport);
  }

  /** Puts back the tones written in the page. */
  restoreTones(): void {
    for (const { element, tone } of this.#scenes.values()) element.dataset.tone = tone;
  }

  setTone(name: SceneName, night: boolean): void {
    const element = this.#scenes.get(name)?.element;
    const tone = night ? 'night' : 'day';
    if (element && element.dataset.tone !== tone) element.dataset.tone = tone;
  }

  /**
   * Afloat is sloped, fixed is upright: charts letter water in italics and land in roman.
   * Text leans while it is on its way and stands straight once it has arrived.
   */
  update(scroll: number): void {
    for (const panel of this.#panels) {
      const { scene } = panel;
      const p = (scroll - scene.top) / Math.max(1, scene.height - this.#viewport);
      const near = p > -1.2 && p < 2.2;
      const shown = near ? presence(p, panel.times) : 0;
      if (shown === panel.shown) continue;
      panel.shown = shown;
      const leaving = p > (panel.times[1] + panel.times[2]) / 2;
      const away = 1 - shown;
      const { style } = panel.element;
      style.opacity = shown.toFixed(3);
      // Out of sight, but still in the reading order for screen readers and the Tab key.
      style.pointerEvents = shown < 0.5 ? 'none' : '';
      style.transform = away < 0.001 ? 'none' : `translate3d(0, ${((leaving ? -1 : 1) * away * RISE_PIXELS).toFixed(1)}px, 0) skewX(${((leaving ? 1 : -1) * away * LEAN_DEGREES).toFixed(2)}deg)`;
    }
  }

  /** Text boxes on screen now, so the chart can keep its lines out from under them. */
  quietZones(limit: number): QuietZone[] {
    const zones: QuietZone[] = [];
    for (const { element, panel } of this.#shown) {
      if (zones.length === limit) break;
      if (panel && panel.shown < 0.02) continue;
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.bottom < 0 || box.top > this.#viewport) continue;
      zones.push({ x: box.left + box.width / 2, y: box.top + box.height / 2, halfWidth: box.width / 2, halfHeight: box.height / 2, power: clamp(panel ? panel.shown : 1) });
    }
    return zones;
  }
}
