import { SCREEN_VERTEX, bindTexture, compile, createTarget, type GL, type Program, type Target } from './context';

/**
 * A small fluid: velocity in xy, dye in z. The dye marks where the pointer has parted the surface,
 * and the composite pass shows the other palette there. It runs only while something is moving.
 */
const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outValue;
uniform sampler2D uField, uPressure;
uniform vec2 uTexel;
uniform float uStep;`;

const SPLAT = `${HEAD}
uniform vec4 uStroke; /* from xy, to xy, in uv */
uniform vec2 uForce;
uniform float uAspect, uRadius, uDye;
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 a = vec2(uStroke.x * uAspect, uStroke.y);
  vec2 b = vec2(uStroke.z * uAspect, uStroke.w);
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  float d = length(p - a - ab * t) / uRadius;
  float g = exp(-d * d);
  vec4 field = texture(uField, vUv);
  field.xy += uForce * g;
  field.z = min(1.0, field.z + uDye * g);
  outValue = field;
}`;
const ADVECT = `${HEAD}
uniform float uFade, uDrag;
void main() {
  vec2 from = vUv - texture(uField, vUv).xy * uStep * uTexel;
  vec4 field = texture(uField, from);
  outValue = vec4(field.xy * uDrag, max(0.0, field.z * uFade - 0.0009), 0.0);
}`;
const DIVERGENCE = `${HEAD}
void main() {
  float l = texture(uField, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uField, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uField, vUv - vec2(0.0, uTexel.y)).y;
  float t = texture(uField, vUv + vec2(0.0, uTexel.y)).y;
  outValue = vec4(0.0, 0.5 * (r - l + t - b), 0.0, 0.0);
}`;
const PRESSURE = `${HEAD}
void main() {
  float l = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
  float t = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  float divergence = texture(uPressure, vUv).y;
  outValue = vec4((l + r + b + t - divergence) * 0.25, divergence, 0.0, 0.0);
}`;
const PROJECT = `${HEAD}
void main() {
  float l = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
  float t = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  vec4 field = texture(uField, vUv);
  outValue = vec4(field.xy - 0.5 * vec2(r - l, t - b), field.z, 0.0);
}`;

const ROWS = 132;
const PRESSURE_ROUNDS = 7;
const SETTLE_SECONDS = 5;
/** Share of the opening that is still there a sixtieth of a second later. It closes in about a second and a half. */
const OPEN_KEPT = 0.985;

export interface Stroke {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  readonly force: readonly [number, number];
  readonly dye: number;
  readonly radius: number;
}

interface FluidPrograms {
  readonly splat: Program;
  readonly advect: Program;
  readonly divergence: Program;
  readonly pressure: Program;
  readonly project: Program;
}

/** Starts the compilers, and returns null where the GPU cannot render to half floats: the page then simply has no liquid layer. */
export function compileFluid(gl: GL): FluidPrograms | null {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const program = (fragment: string): Program => compile(gl, SCREEN_VERTEX, fragment);
  return { splat: program(SPLAT), advect: program(ADVECT), divergence: program(DIVERGENCE), pressure: program(PRESSURE), project: program(PROJECT) };
}

export class FluidPass {
  readonly #vao: WebGLVertexArrayObject;
  #field: [Target, Target];
  #pressure: [Target, Target];
  #aspect: number;
  #strokes: Stroke[] = [];
  #quiet = Infinity;

  /** Call once the programs are ready. Returns null if the GPU promised half floats and cannot render to them after all. */
  static create(gl: GL, programs: FluidPrograms, aspect: number): FluidPass | null {
    try {
      return new FluidPass(gl, programs, aspect);
    } catch {
      return null;
    }
  }

  private constructor(private readonly gl: GL, private readonly programs: FluidPrograms, aspect: number) {
    this.#vao = gl.createVertexArray();
    this.#aspect = aspect;
    [this.#field, this.#pressure] = this.#allocate();
  }

  #allocate(): [[Target, Target], [Target, Target]] {
    const { gl } = this;
    const width = Math.round(ROWS * Math.min(2.4, Math.max(0.45, this.#aspect)));
    const make = (): Target => createTarget(gl, width, ROWS, { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, filter: gl.LINEAR });
    return [[make(), make()], [make(), make()]];
  }

  resize(aspect: number): void {
    if (Math.abs(aspect - this.#aspect) < 0.05) return;
    this.#release();
    this.#aspect = aspect;
    [this.#field, this.#pressure] = this.#allocate();
    this.#quiet = Infinity;
  }

  #release(): void {
    [...this.#field, ...this.#pressure].forEach((t) => t.dispose());
  }

  dispose(): void {
    this.#release();
    this.gl.deleteVertexArray(this.#vao);
  }

  add(stroke: Stroke): void {
    if (this.#strokes.length < 12) this.#strokes.push(stroke);
  }

  get active(): boolean {
    return this.#strokes.length > 0 || this.#quiet < SETTLE_SECONDS;
  }

  get texture(): WebGLTexture {
    return this.#field[0].texture;
  }

  get size(): readonly [number, number] {
    return [this.#field[0].width, this.#field[0].height];
  }

  step(dt: number): void {
    if (!this.active) return;
    const { gl, programs } = this;
    this.#quiet = this.#strokes.length ? 0 : this.#quiet + dt;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.#vao);
    const [width, height] = this.size;
    gl.viewport(0, 0, width, height);

    for (const s of this.#strokes) {
      const p = programs.splat;
      this.#run(p, this.#field, () => {
        gl.uniform4f(p.at('uStroke'), s.from[0], s.from[1], s.to[0], s.to[1]);
        gl.uniform2f(p.at('uForce'), s.force[0], s.force[1]);
        gl.uniform1f(p.at('uAspect'), width / height);
        gl.uniform1f(p.at('uRadius'), s.radius);
        gl.uniform1f(p.at('uDye'), s.dye);
      });
    }
    this.#strokes = [];
    this.#run(programs.divergence, this.#pressure);
    for (let i = 0; i < PRESSURE_ROUNDS; i++) this.#run(programs.pressure, this.#pressure);
    this.#run(programs.project, this.#field);
    const frames = dt * 60;
    this.#run(programs.advect, this.#field, () => {
      gl.uniform1f(programs.advect.at('uStep'), dt);
      gl.uniform1f(programs.advect.at('uFade'), OPEN_KEPT ** frames);
      gl.uniform1f(programs.advect.at('uDrag'), 0.975 ** frames);
    });
    if (this.#quiet >= SETTLE_SECONDS) {
      for (const target of [...this.#field, ...this.#pressure]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    }
    gl.bindVertexArray(null);
  }

  #run(program: Program, pair: [Target, Target], set?: () => void): void {
    const { gl } = this;
    program.use();
    bindTexture(gl, 0, this.#field[0].texture, program.at('uField'));
    bindTexture(gl, 1, this.#pressure[0].texture, program.at('uPressure'));
    gl.uniform2f(program.at('uTexel'), 1 / pair[0].width, 1 / pair[0].height);
    set?.();
    gl.bindFramebuffer(gl.FRAMEBUFFER, pair[1].framebuffer);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    pair.reverse();
  }
}
