import { ENCLAVE, ORION } from '../forms/blocks';
import type { CityData } from '../forms/city';
import type { FormName } from '../forms/index';
import { PASSAGE_LENGTH } from '../forms/passage';
import type { FormData } from '../forms/strokes';
import { ROLL_HEIGHT } from '../forms/vessel';
import type { Frame } from '../motion/score';
import type { Theme } from '../theme/store';
import { CompositePass, type QuietZone } from './composite';
import { createTarget, openContext, programsReady, type GL, type Program, type Target } from './context';
import { FluidPass, compileFluid, type Stroke } from './fluid';
import { Letters, compileCrumbs, type LettersSource } from './letters';
import { LinePass, type View } from './lines';
import { lookAt, mat4, perspective, rollX, turnY, type Mat4 } from './math';
import { PlumbPass, type PlumbPose } from './plumb';
import { SheetPass, type SheetPose } from './sheets';
import { EstatePass, WaterPass } from './solids';

/** What moves by hand or by the clock, on top of the score. */
export interface Live {
  readonly time: number;
  readonly dt: number;
  readonly grow: number;
  readonly turnOrion: number;
  readonly turnEnclave: number;
  readonly kickOrion: number;
  readonly kickEnclave: number;
  readonly heel: number;
  readonly sway: readonly [number, number];
  readonly quiet: readonly QuietZone[];
  readonly sheets: readonly SheetPose[];
  readonly mouth: readonly [number, number];
  readonly plumb: PlumbPose;
  readonly theme: Theme;
}

/** What is known about the device before it has drawn anything. */
export interface Device {
  /** Operated by finger: a phone or tablet. */
  readonly coarse: boolean;
  /** Little memory or few cores: fewer pixels from the start, and no liquid. */
  readonly modest: boolean;
  /** The visitor has asked for motion: draw however slow it is. */
  readonly patient: boolean;
}

/** Framebuffer pixels that a device of each kind is trusted with. */
const PIXEL_BUDGET = { fine: 2_500_000, coarse: 1_500_000, modest: 700_000 } as const;
/** Framebuffer pixels per CSS pixel. With fewer, a drawing loses its fine lines. */
const LEAST_PIXEL = 0.7;
/** The liquid takes a dozen small passes. Once this much sharpness is gone, it has to go too. */
const LEAST_LIQUID_QUALITY = 0.65;

export class Renderer {
  readonly gl: GL;
  readonly #fluidPrograms;
  #fluid: FluidPass | null = null;
  readonly #lines: LinePass;
  readonly #water: WaterPass;
  readonly #orion: EstatePass;
  readonly #enclave: EstatePass;
  readonly #composite: CompositePass;
  readonly #plumb: PlumbPass;
  readonly sheets: SheetPass;
  readonly #crumbs: Program;
  #letters: Letters | null = null;
  #ink: Target | null = null;
  #width = 1;
  #height = 1;
  #pixel = 1;
  #quality = 1;
  readonly #view = mat4();
  readonly #proj = mat4();
  readonly #still = mat4();
  readonly #roll = mat4();
  readonly #turnOrion = mat4();
  readonly #turnEnclave = mat4();

  /** Starts compiling at once and does not wait: see `ready`. */
  constructor(private readonly canvas: HTMLCanvasElement, stages: number, private readonly device: Device) {
    this.gl = openContext(canvas, device.patient);
    this.#composite = new CompositePass(this.gl);
    this.#lines = new LinePass(this.gl);
    this.#water = new WaterPass(this.gl);
    this.#crumbs = compileCrumbs(this.gl);
    this.#orion = new EstatePass(this.gl, ORION);
    this.#enclave = new EstatePass(this.gl, ENCLAVE);
    this.#plumb = new PlumbPass(this.gl);
    this.sheets = new SheetPass(this.gl, stages);
    this.#fluidPrograms = device.modest ? null : compileFluid(this.gl);
  }

  async ready(): Promise<void> {
    await programsReady(this.gl);
    // Not sooner: drivers say whether a target works only after all waiting shaders are compiled, and asking stops the page until then.
    this.#openLiquid();
  }

  #openLiquid(): void {
    this.#fluid ??= this.#fluidPrograms && FluidPass.create(this.gl, this.#fluidPrograms, innerWidth / innerHeight);
  }

  /** False where the device cannot draw the liquid, or not fast enough. */
  get hasLiquid(): boolean {
    return this.#fluid !== null;
  }

  setCity(city: CityData): void {
    this.#lines.setReach(city.reach);
    this.#lines.add('city', city.form);
    this.#water.setCity(city);
  }

  addForm(name: FormName, form: FormData): void {
    this.#lines.add(name, form);
  }

  setLetters(source: LettersSource | null): void {
    this.#letters?.dispose();
    this.#letters = source ? new Letters(this.gl, this.#crumbs, source, this.#width, this.#height) : null;
  }

  resize(width: number, height: number): void {
    this.#width = width;
    this.#height = height;
    this.#fluid?.resize(width / height);
    this.#allocate();
  }

  get canLower(): boolean {
    return this.#pixel > LEAST_PIXEL;
  }

  /** Trades sharpness for speed, as far as it makes sense. */
  lowerQuality(by: number): void {
    this.#quality *= by;
    if (this.#quality < LEAST_LIQUID_QUALITY) {
      this.#fluid?.dispose();
      this.#fluid = null;
    }
    this.#allocate();
  }

  restoreQuality(): void {
    this.#quality = 1;
    this.#openLiquid();
    this.#fluid?.resize(this.#width / this.#height);
    this.#allocate();
  }

  #allocate(): void {
    const { coarse, modest } = this.device;
    const budget = PIXEL_BUDGET[modest ? 'modest' : coarse ? 'coarse' : 'fine'];
    const most = Math.sqrt(budget / (this.#width * this.#height));
    this.#pixel = Math.max(LEAST_PIXEL, Math.min(devicePixelRatio || 1, most, 2) * this.#quality);
    const [w, h] = [Math.max(1, Math.round(this.#width * this.#pixel)), Math.max(1, Math.round(this.#height * this.#pixel))];
    if (this.canvas.width === w && this.canvas.height === h && this.#ink) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.#ink?.dispose();
    const { gl } = this;
    this.#ink = createTarget(gl, w, h, { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, filter: gl.LINEAR }, true);
  }

  splash(stroke: Stroke): void {
    this.#fluid?.add(stroke);
  }

  render(frame: Frame, live: Live): void {
    const { gl } = this;
    if (!this.#ink || gl.isContextLost()) return;
    this.#fluid?.step(live.dt);
    this.#drawInk(frame, live, this.#ink);
    this.#print(frame, live, this.#ink);
  }

  #modelFor(form: FormName): Mat4 {
    return form === 'hull' ? this.#roll : form === 'orion' ? this.#turnOrion : form === 'enclave' ? this.#turnEnclave : this.#still;
  }

  #drawInk(frame: Frame, live: Live, ink: Target): void {
    const { gl } = this;
    const [ex = 0, ey = 0, ez = 0] = frame.eye;
    const eye = [ex + live.sway[0], ey + live.sway[1], ez];
    lookAt(this.#view, eye, frame.target);
    perspective(this.#proj, frame.fov, this.#width / this.#height, 0.05, 90, frame.shift[0], frame.shift[1]);
    rollX(this.#roll, frame.hullRoll, ROLL_HEIGHT);
    turnY(this.#turnOrion, live.turnOrion);
    turnY(this.#turnEnclave, live.turnEnclave);
    const camera: View = { view: this.#view, proj: this.#proj, width: ink.width, height: ink.height, pixel: this.#pixel };

    gl.bindFramebuffer(gl.FRAMEBUFFER, ink.framebuffer);
    gl.viewport(0, 0, ink.width, ink.height);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);

    // Every channel is a coverage. Screen blending lets inks overprint without ever passing full strength.
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.#water.draw(camera, frame.water * Math.min(1, live.grow * 1.6), live.time);

    const solid = frame.riseOrion > 0.002 || frame.riseEnclave > 0.002;
    if (solid) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.BLEND);
      if (frame.riseOrion > 0.002) this.#orion.drawBlocks(camera, this.#turnOrion, frame.riseOrion);
      if (frame.riseEnclave > 0.002) this.#enclave.drawBlocks(camera, this.#turnEnclave, frame.riseEnclave);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
    }
    this.#lines.draw({ ...frame, grow: live.grow, swell: 1 }, camera, this.#modelFor(frame.from), this.#modelFor(frame.to), live.time, PASSAGE_LENGTH);
    if (solid) {
      if (frame.litOrion > 0) this.#orion.drawPanes(camera, this.#turnOrion, frame.riseOrion, frame.litOrion, live.kickOrion, live.time, frame.night);
      if (frame.litEnclave > 0) this.#enclave.drawPanes(camera, this.#turnEnclave, frame.riseEnclave, frame.litEnclave, live.kickEnclave, live.time, frame.night);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(true);
    }
    if (frame.letters > 0) this.#letters?.drawCrumbs(frame.dissolve, live.time);
  }

  #print(frame: Frame, live: Live, ink: Target): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, ink.width, ink.height);
    gl.disable(gl.BLEND);
    this.#composite.draw(
      {
        night: frame.night,
        sea: frame.sea,
        lines: frame.lines,
        gate: { ...frame.gate, jamb: 0, night: 0, sea: 0, lines: 0 },
        letters: frame.letters,
        dissolve: frame.dissolve,
        heel: live.heel,
      },
      live.theme.palette,
      ink.texture,
      this.#fluid,
      this.#letters,
      live.quiet,
      this.#width,
      this.#height,
      this.#pixel,
      live.time,
    );
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (live.sheets.length) this.sheets.draw(live.sheets, this.#width, this.#height, frame.night, live.mouth, live.theme.sheets);
    this.#plumb.draw(live.plumb, this.#width, this.#height, frame.gate.half > this.#width * 0.7 ? 0 : frame.night, live.theme.palette);
    gl.disable(gl.BLEND);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
