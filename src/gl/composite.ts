import { SCREEN_VERTEX, bindTexture, compile, type GL } from './context';
import type { FluidPass } from './fluid';
import { DUSK_BAND } from '../motion/dusk';
import type { Palette } from '../theme/palette';
import { NOISE } from './glsl';
import type { Letters } from './letters';

export const MAX_QUIET = 6;

/** The colours this pass prints with, by their names in the shader. */
const INKS = [
  ['uLand', 'land'], ['uWater', 'water'], ['uWaterLight', 'waterLight'], ['uDayLine', 'dayText'], ['uDayMark', 'dayMark'],
  ['uInkGround', 'ink'], ['uInkDeep', 'inkDeep'], ['uInkSoft', 'inkSoft'], ['uNightLine', 'nightLine'], ['uNightMark', 'nightGlow'], ['uLamp', 'lamp'],
] as const satisfies readonly (readonly [string, Exclude<keyof Palette, 'dusk'>])[];

/**
 * Prints the ink layers. The drawing arrives as four coverages: ink, magenta, light, tone.
 * This pass chooses paper and inks for each pixel, so day and night can meet along any edge.
 */
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uInk, uFlow, uLetters;
uniform vec2 uSize, uFlowSize;
uniform float uPixel, uTime, uFlowOn;
uniform float uNight, uSea, uLineStrength;
uniform vec4 uGate; /* centre x, base y, half width, jamb ratio, in CSS px from the top left */
uniform vec3 uGateLook; /* night, sea, line strength */
uniform vec4 uQuiet[${MAX_QUIET}];
uniform float uQuietPower[${MAX_QUIET}];
uniform float uLettersOn, uDissolve, uHeel;
uniform vec2 uHeelAt;
uniform vec3 ${INKS.map(([name]) => name).join(', ')};
uniform float uDusk;
${NOISE}

/* Smooth upscale of the small fluid field: a cubic filter in four taps. */
vec4 flowAt(vec2 uv) {
  vec2 p = uv * uFlowSize - 0.5;
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / uFlowSize;
  vec2 h1 = (i + 1.5 + w3 / g1) / uFlowSize;
  return (texture(uFlow, h0) * g0.x + texture(uFlow, vec2(h1.x, h0.y)) * g1.x) * g0.y
       + (texture(uFlow, vec2(h0.x, h1.y)) * g0.x + texture(uFlow, h1) * g1.x) * g1.y;
}

float roundedBox(vec2 p, vec4 box) {
  vec2 q = abs(p - box.xy) - box.zw;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

/* Distance inside the practice's arch, in CSS px. Positive is inside. */
float archDistance(vec2 p) {
  float w = uGate.z;
  float x = abs(p.x - uGate.x);
  float up = uGate.y - p.y - uGate.w * w;
  float sides = up < 0.0 ? w - x : 1.6 * w - length(vec2(x + 0.6 * w, up));
  return min(sides, uGate.y - p.y);
}

float contour(float value, float level, float slope) {
  return 1.0 - smoothstep(0.55, 1.5, abs(value - level) / max(slope, 1e-5));
}

void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uSize;

  float quiet = 0.0; /* drawn lines keep well clear of text */
  float dry = 0.0; /* the liquid stops close to it */
  for (int i = 0; i < ${MAX_QUIET}; i++) {
    if (uQuietPower[i] < 0.01) continue;
    float gap = roundedBox(px, uQuiet[i]);
    quiet = max(quiet, uQuietPower[i] * (1.0 - smoothstep(0.0, 56.0, gap)));
    dry = max(dry, uQuietPower[i] * (1.0 - smoothstep(2.0, 20.0, gap)));
  }

  /* Liquid: how far the surface is parted here, its slope, and engraved rings along the edge. */
  float parted = 0.0;
  float rings = 0.0;
  vec2 bend = vec2(0.0);
  if (uFlowOn > 0.5) {
    float dye = flowAt(vUv).z * (1.0 - dry);
    float slope = fwidth(dye);
    parted = smoothstep(0.20 - slope, 0.20 + slope, dye);
    float near = smoothstep(0.06, 0.2, dye) * (1.0 - smoothstep(0.2, 0.62, dye));
    vec2 step_ = 2.0 / uFlowSize;
    bend = vec2(flowAt(vUv + vec2(step_.x, 0.0)).z - flowAt(vUv - vec2(step_.x, 0.0)).z,
                flowAt(vUv + vec2(0.0, step_.y)).z - flowAt(vUv - vec2(0.0, step_.y)).z) * near * 0.03;
    rings = max(contour(dye, 0.20, slope), max(contour(dye, 0.27, slope) * 0.6, contour(dye, 0.37, slope) * 0.35)) * step(slope, 0.2) * smoothstep(0.0012, 0.005, slope);
  }

  vec4 ink = texture(uInk, vUv - bend);
  float gate = uGate.z > 0.5 ? clamp(archDistance(px) + 0.5, 0.0, 1.0) : 0.0;
  float jambs = uGate.z > 0.5 ? (1.0 - smoothstep(0.8, 2.0, abs(archDistance(px)))) : 0.0;

  float lines = mix(uLineStrength, uGateLook.z, gate) * (1.0 - 0.94 * quiet);
  ink.rgb *= lines;
  ink.a *= mix(1.0, uGateLook.z, gate);

  float letters = 0.0;
  if (uLettersOn > 0.001) {
    vec2 at = px;
    at.x += (px.y - uHeelAt.y) * uHeel;
    vec2 luv = vec2(at.x / uSize.x, 1.0 - at.y / uSize.y) - bend * 1.4;
    vec2 word = texture(uLetters, luv).rg;
    vec2 halo = textureLod(uLetters, luv, 4.6).rg;
    float order = noise(px / 46.0) * 0.55 + noise(px / 9.0) * 0.12 + (px.x / uSize.x) * 0.33;
    float gone = smoothstep(order - 0.015, order + 0.015, uDissolve * 1.12);
    letters = mix(word.r, word.g, parted) * (1.0 - gone) * uLettersOn;
    float clear = smoothstep(0.03, 0.4, mix(halo.r, halo.g, parted)) * (1.0 - smoothstep(0.0, 0.6, uDissolve)) * uLettersOn;
    ink.rgb *= 1.0 - 0.9 * clear;
    ink.a *= 1.0 - 0.75 * clear * (1.0 - parted);
  }

  const float BAND = ${DUSK_BAND.toFixed(3)};
  float fallen = smoothstep(vUv.y - BAND, vUv.y + BAND, uNight * (1.0 + 2.0 * BAND) - BAND);
  float night = mix(fallen, uGateLook.x, gate);
  float sea = mix(uSea, uGateLook.y, gate);
  night = mix(night, 1.0 - night, parted);

  float fromCentre = length((vUv - vec2(0.5, 0.45)) * vec2(1.0, 0.8));
  vec3 paperDay = mix(uLand, uWater, sea);
  vec3 paperNight = mix(uInkGround, uInkDeep, smoothstep(0.15, 0.8, fromCentre) * 0.9);
  /* Dusk goes through the chart's own accent. In magenta that is coral over land, violet over water. */
  vec3 paper = mix(mix(paperDay, mix(paperDay, uDayMark, uDusk), smoothstep(0.0, 0.52, night)), paperNight, smoothstep(0.3, 1.0, night));
  float inked = smoothstep(0.4, 0.62, night);
  vec3 tone = mix(mix(uWater, uWaterLight, sea), uInkSoft, night);
  vec3 line = mix(uDayLine, uNightLine, inked);
  vec3 mark = mix(uDayMark, uNightMark, inked);

  vec3 color = mix(paper, tone, ink.a);
  color = mix(color, line, ink.r * mix(1.0, 0.86, night));
  color = mix(color, mark, ink.g);
  color = mix(color, mix(vec3(1.0), uLamp, night), clamp(ink.b, 0.0, 1.0));
  color = mix(color, line, letters);
  color = mix(color, line, max(rings * 0.8, jambs * 0.9));

  /* Paper tooth. It also hides banding in the dark ground. */
  float grain = hash(px) - 0.5;
  color += grain * mix(0.016, 0.011, night);
  outColor = vec4(color, 1.0);
}`;

export interface CompositeFrame {
  readonly night: number;
  readonly sea: number;
  readonly lines: number;
  readonly gate: { readonly x: number; readonly base: number; readonly half: number; readonly jamb: number; readonly night: number; readonly sea: number; readonly lines: number };
  readonly letters: number;
  readonly dissolve: number;
  readonly heel: number;
}

export interface QuietZone {
  readonly x: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly power: number;
}

export class CompositePass {
  readonly #program;
  readonly #vao: WebGLVertexArrayObject;
  readonly #boxes = new Float32Array(MAX_QUIET * 4);
  readonly #powers = new Float32Array(MAX_QUIET);

  constructor(private readonly gl: GL) {
    this.#program = compile(gl, SCREEN_VERTEX, FRAGMENT);
    this.#vao = gl.createVertexArray();
  }

  draw(frame: CompositeFrame, palette: Palette, ink: WebGLTexture, fluid: FluidPass | null, letters: Letters | null, quiet: readonly QuietZone[], cssWidth: number, cssHeight: number, pixel: number, time: number): void {
    const { gl } = this;
    const p = this.#program;
    p.use();
    bindTexture(gl, 0, ink, p.at('uInk'));
    const flowing = fluid?.active ?? false;
    bindTexture(gl, 1, flowing && fluid ? fluid.texture : ink, p.at('uFlow'));
    bindTexture(gl, 2, letters?.texture ?? ink, p.at('uLetters'));
    gl.uniform2f(p.at('uSize'), cssWidth, cssHeight);
    gl.uniform2f(p.at('uFlowSize'), fluid?.size[0] ?? 1, fluid?.size[1] ?? 1);
    gl.uniform1f(p.at('uFlowOn'), flowing ? 1 : 0);
    gl.uniform1f(p.at('uPixel'), pixel);
    gl.uniform1f(p.at('uTime'), time);
    for (const [name, key] of INKS) {
      const [r, g, b] = palette[key];
      gl.uniform3f(p.at(name), r / 255, g / 255, b / 255);
    }
    gl.uniform1f(p.at('uDusk'), palette.dusk);
    gl.uniform1f(p.at('uNight'), frame.night);
    gl.uniform1f(p.at('uSea'), frame.sea);
    gl.uniform1f(p.at('uLineStrength'), frame.lines);
    gl.uniform4f(p.at('uGate'), frame.gate.x, frame.gate.base, frame.gate.half, frame.gate.jamb);
    gl.uniform3f(p.at('uGateLook'), frame.gate.night, frame.gate.sea, frame.gate.lines);
    this.#powers.fill(0);
    quiet.slice(0, MAX_QUIET).forEach((zone, i) => {
      this.#boxes.set([zone.x, zone.y, zone.halfWidth, zone.halfHeight], i * 4);
      this.#powers[i] = zone.power;
    });
    gl.uniform4fv(p.at('uQuiet'), this.#boxes);
    gl.uniform1fv(p.at('uQuietPower'), this.#powers);
    gl.uniform1f(p.at('uLettersOn'), letters ? frame.letters : 0);
    gl.uniform1f(p.at('uDissolve'), frame.dissolve);
    gl.uniform1f(p.at('uHeel'), frame.heel);
    gl.uniform2f(p.at('uHeelAt'), letters?.baseline[0] ?? 0, letters?.baseline[1] ?? 0);
    gl.bindVertexArray(this.#vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
