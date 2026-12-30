import cityMeta from '../data/city-meta.json';
import cityUrl from '../data/city.bin?url';
import wordUrl from '../data/word.bin?url';
import { doorwayPath } from '../forms/arch';
import { ENCLAVE, ORION } from '../forms/blocks';
import type { WorkerReply, WorkerRequest } from '../forms/worker';
import workerUrl from '../forms/worker?worker&url';
import { MAX_QUIET, type QuietZone } from '../gl/composite';
import { clamp, damp, mix, smoothstep } from '../gl/math';
import { Renderer, type Device } from '../gl/renderer';
import type { SheetPose } from '../gl/sheets';
import { download } from '../lib/download';
import { trustedWorkerUrl } from '../lib/trusted';
import { currentTheme } from '../theme/store';
import { loadDrawings } from './drawings';
import { Greeting, fingerShows } from './greeting';
import { HeaderInk, isDark, setPageNight } from './header';
import { PlumbLine, hangingPlace, type Surroundings } from './line';
import { FrameWatch } from './pace';
import { introductionGone, poseSheets } from './pages';
import { measureScreen, plainScreen, type Screen } from './room';
import { Scenes } from './scenes';
import { STAGE_COUNT, createScore, type Frame, type SceneName } from './score';
import { swipeStroke } from './swipe';
import { Turntable } from './turntable';
import { acrossName, greetingStroke, readWordmark } from './wordmark';

const GROW_SECONDS = 3.4;
const IDLE_SECONDS = 7;
/** Milliseconds without a further resize before the canvas is laid out again. */
const RESIZE_PAUSE = 140;
/** Progress of the first scene at which too little is left of the name to uncover it in Urdu. */
const NAME_GONE = 0.3;
/** CSS px that a finger moves sideways over the name before it counts as having tried. A scroll hardly does. */
const TRIED = 60;
/** Outlives a stage: motion that is paused and played again starts a new one. */
let hasTried = false;
/** Page scale from which a visitor counts as having zoomed in with two fingers. */
const ZOOMED = 1.05;
const LAST_FORM = 'sea';

/** Lets the browser paint, and answer the visitor, between two pieces of work. */
const breathe = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve); });

/** Progress at which each scene can be read. */
const RESTS: Readonly<Record<SceneName, number>> = {
  hero: 0, name: 0.55, hull: 0.3, passage: 0.998, orion: 0.7, enclave: 0.7, stages: 0.075, conditions: 0.3, practice: 1, contact: 1,
};

export interface StageOptions {
  readonly canvas: HTMLCanvasElement;
  readonly device: Device;
  /** Called when drawing is impossible: the page returns to its still version. */
  readonly onFail: (reason: unknown) => void;
  /** Called when the device cannot keep up, unless the visitor has asked for motion. */
  readonly onSlow: () => void;
}

const query = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
};

/** Runs the voyage: reads the scroll, asks the score what to show, moves the page's text and draws the canvas. */
export class Stage {
  readonly #abort = new AbortController();
  readonly #scenes = new Scenes(query('main'));
  readonly #header = new HeaderInk(query('.site-header'));
  readonly #line = new PlumbLine(query('#plumb-hit'), query('#plumb-depth'), this.#abort.signal);
  readonly #orion = new Turntable(query('[data-spin="orion"]'), this.#abort.signal);
  readonly #enclave = new Turntable(query('[data-spin="enclave"]'), this.#abort.signal);
  readonly #counts = [
    { element: query('[data-count="orion"]'), units: ORION.units, lit: (frame: Frame) => frame.litOrion },
    { element: query('[data-count="enclave"]'), units: ENCLAVE.units, lit: (frame: Frame) => frame.litEnclave },
  ];
  readonly #plumbHit = query('#plumb-hit');
  readonly #wordmark = query('#wordmark');
  readonly #gateView = query('#gate-view');
  readonly #gateText = query('.gate-text');
  readonly #stageIntro = query('.stages-head p');
  readonly #stageItems = [...document.querySelectorAll<HTMLElement>('.stage-list li')];
  readonly #contact = query('.contact-inner');
  readonly #contactTitle = query('#contact-title');
  readonly #watch = new FrameWatch();
  #score!: (scroll: number) => Frame;
  #renderer: Renderer | null = null;
  #worker: Worker | null = null;
  #screen: Screen = plainScreen(0, 0);
  /** Where the text and drawings are. They follow the page's own scroll position, the goal, a little behind it. */
  #scroll = scrollY;
  #goal = scrollY;
  #form: Surroundings['form'] = { top: Infinity, right: 0 };
  #pace = 0;
  #heel = 0;
  #heelSpeed = 0;
  #sway: readonly [number, number] = [0, 0];
  #swayAim: readonly [number, number] = [0, 0];
  #pointer: { readonly x: number; readonly y: number; readonly at: number } | null = null;
  #zones: readonly QuietZone[] = [];
  #request = 0;
  /** When the latest frame was drawn, and when the browser last asked for one. An idle page leaves out half of them. */
  #last = 0;
  #beat = 0;
  #born = 0;
  #touched = 0;
  #settling = 0;
  #focused: EventTarget | null = null;
  #skip = false;
  readonly #greeting: Greeting;
  readonly #finger = query('.finger');
  #sideways = 0;
  #nameHeight = 0;
  #drawingsAsked = false;

  constructor(private readonly options: StageOptions) {
    this.#greeting = new Greeting(options.device.coarse, hasTried);
  }

  /** Lays out the page and starts moving its text. The drawings join in later, so nobody waits for them to read. */
  begin(): void {
    this.#listen(this.#abort.signal);
    this.#layout();
    this.#last = this.#beat = performance.now();
    this.#advance(0.016, this.#last);
    this.#request = requestAnimationFrame(this.#tick);
  }

  async load(): Promise<void> {
    const { signal } = this.#abort;
    await breathe();
    if (signal.aborted) return;
    // Shaders take longest, so they start compiling before anything is downloaded.
    const renderer = new Renderer(this.options.canvas, STAGE_COUNT, this.options.device);
    this.#renderer = renderer;
    const worker = new Worker(trustedWorkerUrl(workerUrl), { type: 'module' });
    this.#worker = worker;
    // The canvas copies the name from the page, so its typeface has to be there. If it is lost, both use the next one in the list.
    const typeface = document.fonts.load('700 100px "Commissioner Flare"').catch(() => []);
    const [city, word] = await Promise.all([download(cityUrl), download(wordUrl), typeface]);
    if (signal.aborted) return;
    await Promise.all([this.#drawForms(worker, { city, word, unitsPerMetre: cityMeta.unitsPerMetre }), renderer.ready()]);
    if (signal.aborted) return;
    await this.#setOff(signal);
  }

  stop(): void {
    this.#abort.abort();
    cancelAnimationFrame(this.#request);
    clearTimeout(this.#settling);
    this.#worker?.terminate();
    this.#renderer?.dispose();
    this.#renderer = null;
    this.#plumbHit.removeAttribute('style');
    this.#header.clear();
    this.#scenes.restoreTones();
    setPageNight(false);
  }

  /** Goes at once to the point where a scene's text stands still, without playing everything in between. */
  rest(scene: string): void {
    if (Object.hasOwn(RESTS, scene)) this.#jump(this.#scenes.at(scene as SceneName, RESTS[scene as SceneName]));
  }

  #jump(scroll: number): void {
    scrollTo({ top: scroll, behavior: 'instant' });
    this.#scroll = scrollY;
    this.#goal = scrollY;
    this.#touched = performance.now();
  }

  /** Resolves once the map is there. The other drawings follow in the order they are needed. */
  #drawForms(worker: Worker, request: WorkerRequest): Promise<void> {
    return new Promise((resolve, reject) => {
      const fail = (reason: unknown): void => {
        reject(reason);
        this.options.onFail(reason);
      };
      worker.addEventListener('error', (event) => fail(new Error(event.message || 'The drawing worker failed')));
      worker.addEventListener('message', ({ data }: MessageEvent<WorkerReply>) => {
        if (data.kind === 'error') {
          fail(new Error(data.message));
        } else if (data.kind === 'city') {
          this.#renderer?.setCity(data.city);
          resolve();
        } else {
          this.#renderer?.addForm(data.name, data.form);
          if (data.name === LAST_FORM) worker.terminate();
        }
      });
      worker.postMessage(request);
    });
  }

  async #setOff(signal: AbortSignal): Promise<void> {
    this.#layoutCanvas();
    const laidOutFor = this.#screen;
    await breathe();
    if (signal.aborted) return;
    this.#warmUp(performance.now());
    await breathe();
    if (signal.aborted) return;
    // Until now a change of the window has not reached the canvas.
    if (this.#screen !== laidOutFor) this.#layoutCanvas();
    const now = performance.now();
    this.#born = now;
    this.#touched = now;
    this.#draw(this.#score(this.#scroll), 0.016, now, []);
    Object.assign(document.documentElement.dataset, { ready: '', letters: '' });
  }

  /** Draws one hidden frame with every pass in it. Graphics drivers finish their work on first use, and that should not happen mid-scroll. */
  #warmUp(now: number): void {
    const everything: Frame = { ...this.#score(this.#scenes.at('orion', 0.7)), riseEnclave: 0.5, litEnclave: 40, water: 1, letters: 1, dissolve: 0.4 };
    this.#draw(everything, 0.016, now, [{ index: 0, x: 0, y: 0, z: 0, width: 200, turn: [0, 0, 0], curl: 0.1, alpha: 1, pour: 0.1 }]);
  }

  #layout(force = false): void {
    const width = document.documentElement.clientWidth;
    const height = this.options.canvas.clientHeight || innerHeight;
    // Phones resize the window when the address bar slides away. The canvas is as tall as the largest viewport, so ignore that.
    const same = width === this.#screen.width && Math.abs(height - this.#screen.height) < 2;
    const findAgain = this.#screen.width ? this.#scenes.mark(this.#goal) : null;
    this.#screen = measureScreen(document, width, height);
    const changed = this.#scenes.measure(innerHeight);
    if (findAgain && changed) this.#jump(findAgain());
    this.#header.measure();
    this.#nameHeight = this.#wordmark.offsetHeight;
    this.#form = { top: this.#contactTitle.getBoundingClientRect().top + scrollY, right: this.#contact.getBoundingClientRect().right };
    this.#score = createScore(this.#scenes.at, this.#screen);
    if (this.#born === 0 || (same && !force)) return;
    clearTimeout(this.#settling);
    this.#settling = window.setTimeout(() => {
      this.#layoutCanvas();
      // The next frame must not be one of those that an idle page leaves out: the canvas is empty now.
      this.#touched = performance.now();
    }, RESIZE_PAUSE);
  }

  #layoutCanvas(): void {
    this.#renderer?.resize(this.#screen.width, this.#screen.height);
    this.#renderer?.setLetters(readWordmark(this.#wordmark));
    this.#tellLiquid();
    this.#line.settle(hangingPlace(this.#surroundings, this.#score(this.#scroll).landfall));
  }

  get #surroundings(): Surroundings {
    const { width, wide, unit } = this.#screen;
    return { width, wide, unit, height: innerHeight, scroll: this.#scroll, landing: this.#scenes.at('contact', 1), form: this.#form };
  }

  readonly #tick = (now: number): void => {
    this.#request = requestAnimationFrame(this.#tick);
    const beat = (now - this.#beat) / 1000;
    this.#beat = now;
    if (this.#born > 0 && this.#watch.isHopeless(beat) && !this.options.device.patient) return this.options.onSlow();
    const idle = this.#born > 0 && now - this.#touched > IDLE_SECONDS * 1000 && now - this.#born > IDLE_SECONDS * 1000;
    // Nothing touched for a while: half the frames are plenty for drifting water.
    this.#skip = idle && !this.#skip;
    if (this.#skip) return;
    const seconds = (now - this.#last) / 1000;
    this.#last = now;
    try {
      // Before the drawing, not after it: a canvas that changes its size is empty until it is drawn on again.
      if (this.#born > 0 && !idle) this.#adaptPixels(seconds);
      this.#advance(clamp(seconds, 0.001, 0.05), now);
    } catch (error) {
      cancelAnimationFrame(this.#request);
      this.options.onFail(error);
    }
  };

  #adaptPixels(seconds: number): void {
    const renderer = this.#renderer;
    const advice = renderer && this.#watch.next(seconds, renderer.canLower);
    if (!advice) return;
    if (advice.kind === 'lower') renderer.lowerQuality(advice.by);
    else renderer.restoreQuality();
    this.#tellLiquid();
  }

  /** The page only invites visitors to part the surface where there is one. */
  #tellLiquid(): void {
    document.documentElement.dataset.liquid = this.#renderer?.hasLiquid ? 'on' : 'off';
  }

  #advance(dt: number, now: number): void {
    this.#followScroll(dt);
    const frame = this.#score(this.#scroll);
    this.#zones = this.#scenes.quietZones(MAX_QUIET);
    this.#scenes.update(this.#scroll);
    this.#updateGate(frame);
    this.#updateTones(frame);
    this.#updateCounts(frame);
    this.#updateStages(frame);
    if (this.#born === 0) return;
    this.#greet(frame, now);
    this.#orion.advance(dt);
    this.#enclave.advance(dt);
    this.#draw(frame, dt, now, poseSheets(frame, this.#screen));
  }

  #followScroll(dt: number): void {
    const [before, goal] = [this.#scroll, scrollY];
    this.#goal = goal;
    const far = Math.abs(goal - before);
    this.#scroll = far > innerHeight * 2.5 || far < 0.05 ? goal : damp(before, goal, 11, dt);
    this.#pace = damp(this.#pace, far > innerHeight * 2.5 ? 0 : (this.#scroll - before) / dt, 9, dt);
    // The wordmark heels with the scroll like a hull, and rights itself.
    this.#heelSpeed += (clamp(this.#pace / 9000, -0.2, 0.2) - this.#heel) * 120 * dt - this.#heelSpeed * 7 * dt;
    this.#heel += this.#heelSpeed * dt;
    this.#sway = [damp(this.#sway[0], this.#swayAim[0], 2.5, dt), damp(this.#sway[1], this.#swayAim[1], 2.5, dt)];
  }

  #draw(frame: Frame, dt: number, now: number, sheets: readonly SheetPose[]): void {
    const age = clamp((now - this.#born) / 1000 / GROW_SECONDS);
    const sway = frame.from === 'passage' ? 0.05 : 0.45;
    const plumb = this.#line.advance(this.#surroundings, frame, this.#pace, dt);
    this.#renderer?.render(frame, {
      time: now / 1000,
      dt,
      grow: this.#scroll > innerHeight * 2 ? 1.1 : mix(0.02, 1.1, 1 - (1 - age) ** 2),
      turnOrion: this.#orion.angle,
      turnEnclave: this.#enclave.angle,
      kickOrion: this.#orion.kick,
      kickEnclave: this.#enclave.kick,
      heel: this.#heel,
      sway: [this.#sway[0] * sway, this.#sway[1] * sway],
      quiet: this.#zones,
      sheets,
      mouth: [this.#line.weight[0], this.#line.weight[1] + 14],
      plumb,
      theme: currentTheme(),
    });
  }

  #updateGate({ gate }: Frame): void {
    const passed = this.#scroll >= this.#scenes.at('passage', 0.985);
    const open = passed || gate.half > 1;
    const { style } = this.#gateView;
    // Clipped away, the text is still there for screen readers.
    style.clipPath = passed ? 'none' : open ? `path('${doorwayPath(gate.x, gate.base, gate.half, 0)}')` : 'inset(50%)';
    if (!open) return;
    const reach = passed ? 1 : clamp(gate.half / (this.#screen.width * 0.62));
    this.#gateText.style.transform = `scale(${mix(0.2, 1, smoothstep(0, 1, reach)).toFixed(4)})`;
  }

  #updateTones(frame: Frame): void {
    const tone = this.#header.update(frame, this.#scroll - this.#scenes.at('practice', 0), innerHeight);
    if (this.#plumbHit.dataset.tone !== tone) this.#plumbHit.dataset.tone = tone;
    setPageNight(isDark(frame.night, 0.5));
    // In these two scenes only the captions stand on open ground: low on a wide screen, under the header on a narrow one.
    const dark = isDark(frame.night, this.#screen.wide ? 0.1 : 0.85);
    this.#scenes.setTone('orion', dark);
    this.#scenes.setTone('enclave', dark);
    // The contact text comes up from below, where night falls first.
    this.#scenes.setTone('contact', isDark(frame.night, 0.15));
  }

  #updateCounts(frame: Frame): void {
    for (const { element, units, lit } of this.#counts) {
      const text = String(clamp(Math.floor(lit(frame)), 0, units));
      if (element.textContent !== text) element.textContent = text;
    }
  }

  #updateStages(frame: Frame): void {
    if (this.#scroll > this.#scenes.at('orion', 0.1)) this.#loadDrawings();
    this.#stageIntro.style.opacity = this.#screen.wide ? '' : (1 - introductionGone(frame.page)).toFixed(3);
    this.#stageItems.forEach((item, i) => {
      const side = i - frame.page;
      const shown = frame.pages * (1 - smoothstep(0.16, 0.44, Math.abs(side)));
      item.style.opacity = shown.toFixed(3);
      item.style.transform = shown > 0.999 ? 'none' : `translate3d(0, ${(side * 70).toFixed(1)}px, 0) skewX(${(-side * 16).toFixed(2)}deg)`;
    });
  }

  #loadDrawings(): void {
    // The canvas has to be there to take them.
    if (this.#drawingsAsked || this.#born === 0) return;
    this.#drawingsAsked = true;
    const { modest, coarse } = this.options.device;
    void loadDrawings(STAGE_COUNT, modest ? 720 : coarse ? 1024 : 1448, this.#abort.signal, (i, picture) => this.#renderer?.sheets.setDrawing(i, picture));
  }

  /** While the visitor does nothing, a stroke across the name shows it in Urdu. On a touch screen a ring goes with it, as a finger would. */
  #greet(frame: Frame, now: number): void {
    const { width, height } = this.#screen;
    const step = this.#renderer?.hasLiquid ? this.#greeting.next((now - this.#born) / 1000, !this.#pointer && frame.dissolve <= 0.02) : null;
    const { style } = this.#finger;
    if (!step) {
      if (style.opacity !== '') style.opacity = '';
      return;
    }
    const box = this.#wordmark.getBoundingClientRect();
    if (!this.options.device.coarse) {
      this.#renderer?.splash(greetingStroke(box, width, height, step[1]));
      return;
    }
    const [last, place] = [acrossName(box, step[0]), acrossName(box, step[1])];
    this.#renderer?.splash(swipeStroke(last, place, this.#screen, this.#nameHeight));
    // An idle page draws every other frame. Not now.
    this.#touched = now;
    style.opacity = fingerShows(step[1]).toFixed(3);
    style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px)`;
  }

  /** The browser scrolls a focused element to the start of its scene, before it has arrived. Go on to where it rests. */
  #followFocus(target: EventTarget | null): void {
    // Coming back to the tab focuses the same element again. That is no wish to go there.
    const again = target === this.#focused;
    this.#focused = target;
    if (again || !(target instanceof Element) || !target.matches(':focus-visible')) return;
    requestAnimationFrame(() => {
      const rest = this.#scenes.restFor(target);
      if (rest !== null) this.#jump(rest);
    });
  }

  #listen(signal: AbortSignal): void {
    const wake = (): void => { this.#touched = performance.now(); };
    addEventListener('scroll', wake, { passive: true, signal });
    addEventListener('keydown', wake, { passive: true, signal });
    document.addEventListener('focusin', ({ target }) => this.#followFocus(target), { signal });
    addEventListener('resize', () => this.#layout(), { passive: true, signal });
    addEventListener('load', () => this.#layout(), { signal });
    document.fonts.addEventListener('loadingdone', () => this.#layout(true), { signal });
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(this.#request);
      if (document.hidden) return;
      this.#last = this.#beat = performance.now();
      this.#request = requestAnimationFrame(this.#tick);
    }, { signal });
    addEventListener('pointermove', (event) => this.#stir(event.clientX, event.clientY, event.pointerType === 'mouse'), { passive: true, signal });
    addEventListener('touchmove', (event) => {
      const touch = event.touches[0];
      if (touch) this.#stir(touch.clientX, touch.clientY, false);
    }, { passive: true, signal });
    addEventListener('touchstart', ({ touches: [touch] }) => {
      this.#sideways = 0;
      if (touch) this.#pointer = { x: touch.clientX, y: touch.clientY, at: performance.now() };
    }, { passive: true, signal });
    for (const end of ['touchend', 'touchcancel']) addEventListener(end, () => { this.#pointer = null; }, { passive: true, signal });
    const noteZoom = (): void => { document.documentElement.toggleAttribute('data-zoomed', (visualViewport?.scale ?? 1) > ZOOMED); };
    visualViewport?.addEventListener('resize', noteZoom, { signal });
    noteZoom();
    this.options.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.options.onFail(new Error('The graphics context was lost'));
    }, { signal });
  }

  /** The pointer parts the surface like a hand in water. Reading scenes stay calm. */
  #stir(x: number, y: number, mouse: boolean): void {
    const now = performance.now();
    const { width, height } = this.#screen;
    this.#touched = now;
    const last = this.#pointer;
    this.#pointer = { x, y, at: now };
    if (this.#born === 0) return;
    if (mouse) this.#swayAim = [(x / width - 0.5) * 1.6, -(y / height - 0.5) * 0.9];
    const { at } = this.#scenes;
    const calm = this.#scroll > at('stages', 0) - innerHeight * 0.5 && this.#scroll < at('contact', 0.2);
    if (!last || now - last.at > 140 || calm) return;
    if (Math.hypot(x - last.x, y - last.y) < 1) return;
    const name = this.#scroll < at('hero', NAME_GONE) ? this.#nameHeight : null;
    this.#renderer?.splash(swipeStroke(last, { x, y }, this.#screen, name));
    if (mouse || name === null || Math.abs(x - last.x) < Math.abs(y - last.y)) return;
    this.#sideways += Math.abs(x - last.x);
    if (hasTried || this.#sideways < TRIED) return;
    const box = this.#wordmark.getBoundingClientRect();
    if (y < box.top - box.height || y > box.bottom + box.height) return;
    hasTried = true;
    this.#greeting.stop();
  }
}
