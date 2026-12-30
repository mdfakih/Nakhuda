import wordPath from '../data/word-path.json';
import { randomFrom } from '../forms/strokes';
import { bindFloats, compile, type GL, type Program } from './context';
import { NOISE } from './glsl';

/**
 * The wordmark as a texture: Latin in red, Urdu in green. The liquid layer swaps one for the other.
 * On scroll the letters crumble; each crumb starts where a piece of letter was.
 */
const CRUMBS = 9000;
const MAX_TEXTURE = 2048;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 aCrumb; /* x, y in CSS px, random */
uniform vec2 uSize;
uniform float uDissolve, uTime, uScale;
flat out float vInk;
out vec2 vAt;
${NOISE}
void main() {
  vec2 p = aCrumb.xy;
  float order = noise(p / 46.0) * 0.55 + noise(p / 9.0) * 0.12 + (p.x / uSize.x) * 0.33;
  float age = (uDissolve * 1.12 - order) / 0.42;
  vInk = step(0.0, age) * (1.0 - smoothstep(0.55, 1.0, age));
  float seed = aCrumb.z;
  float run = age * age * (0.6 + seed);
  vec2 swirl = vec2(sin(p.y * 0.013 + seed * 5.0 + age * 3.0), cos(p.x * 0.011 - seed * 4.0 + age * 2.6));
  p += vec2(0.34, -0.42) * uSize.y * run + swirl * uSize.y * 0.10 * age;
  float size = uScale * mix(2.6, 0.7, age) * (0.6 + seed * 0.8);
  float turn = seed * 9.0 + age * 7.0;
  vec2 corner = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * (aCorner * vec2(size * 1.9, size * 0.8));
  vAt = aCorner;
  vec2 at = (p + corner) / uSize * 2.0 - 1.0;
  gl_Position = vInk > 0.0 ? vec4(at.x, -at.y, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
flat in float vInk;
in vec2 vAt;
out vec4 outInk;
void main() { outInk = vec4(vInk, 0.0, 0.0, 0.0); }`;

/** The crumbs' program outlives any one wordmark: resizing the window makes new letters, not new shaders. */
export const compileCrumbs = (gl: GL): Program => compile(gl, VERTEX, FRAGMENT);

export interface LettersSource {
  readonly text: string;
  readonly font: string;
  readonly spacing: number;
  /** Left edge and baseline in CSS px. */
  readonly x: number;
  readonly baseline: number;
  readonly width: number;
  readonly capHeight: number;
  /** The Urdu word has to stand between these two heights, in CSS px. Below them the liquid keeps off the next line of text. */
  readonly ceiling: number;
  readonly floor: number;
}

/** Where the Urdu word goes: about the middle of the Latin one, but clear of the text above and below. */
export function urduPlace({ x, baseline, width, capHeight, ceiling, floor }: LettersSource, boxWidth: number, boxHeight: number): { readonly left: number; readonly top: number; readonly scale: number } {
  const height = Math.max(1, Math.min(capHeight * 2.5, floor - ceiling, (width * 0.94 * boxHeight) / boxWidth));
  const scale = height / boxHeight;
  const middle = baseline - capHeight / 2 - height * 0.52;
  return { left: x + width / 2 - (boxWidth * scale) / 2, top: Math.min(middle, floor - height), scale };
}

function paint(source: LettersSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1.5, MAX_TEXTURE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('2D canvas is not available');
  context.scale(scale, scale);
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'lighter';
  context.fillStyle = '#f00';
  context.font = source.font;
  let x = source.x;
  for (const letter of source.text) {
    context.fillText(letter, x, source.baseline);
    x += context.measureText(letter).width + source.spacing;
  }
  // The Urdu word is far larger than the Latin one, so a stroke anywhere on the name uncovers part of it.
  const [, , boxWidth = 1, boxHeight = 1] = wordPath.viewBox.split(' ').map(Number);
  const { left, top, scale: fit } = urduPlace(source, boxWidth, boxHeight);
  context.translate(left, top);
  context.scale(fit, fit);
  context.fillStyle = '#0f0';
  context.fill(new Path2D(wordPath.d));
  return canvas;
}

export class Letters {
  readonly texture: WebGLTexture;
  readonly baseline: readonly [number, number];
  readonly #program: Program;
  readonly #vao: WebGLVertexArrayObject;
  readonly #buffers: readonly WebGLBuffer[];
  readonly #count: number;
  readonly #crumbScale: number;

  constructor(private readonly gl: GL, program: Program, source: LettersSource, private readonly width: number, private readonly height: number) {
    this.#program = program;
    const canvas = paint(source, width, height);
    this.baseline = [source.x, source.baseline];
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const crumbs = this.#sample(canvas, source);
    this.#count = crumbs.length / 3;
    this.#crumbScale = Math.max(0.6, source.capHeight / 260);
    this.#vao = gl.createVertexArray();
    gl.bindVertexArray(this.#vao);
    this.#buffers = [bindFloats(gl, Float32Array.from([-1, -1, 1, -1, -1, 1, 1, 1]), [[0, 2, 0]]), bindFloats(gl, crumbs, [[1, 3, 1]])];
    gl.bindVertexArray(null);
  }

  #sample(canvas: HTMLCanvasElement, source: LettersSource): Float32Array {
    const scale = canvas.width / this.width;
    const left = Math.max(0, Math.floor(source.x * scale));
    const top = Math.max(0, Math.floor((source.baseline - source.capHeight * 1.2) * scale));
    const w = Math.max(1, Math.min(canvas.width - left, Math.ceil(source.width * scale)));
    const h = Math.max(1, Math.min(canvas.height - top, Math.ceil(source.capHeight * 1.45 * scale)));
    const data = canvas.getContext('2d')!.getImageData(left, top, w, h).data;
    const random = randomFrom(5);
    const found: number[] = [];
    for (let tries = 0; tries < CRUMBS * 6 && found.length < CRUMBS * 3; tries++) {
      const x = Math.floor(random() * w);
      const y = Math.floor(random() * h);
      if (data[(y * w + x) * 4]! > 128) found.push((left + x) / scale, (top + y) / scale, random());
    }
    return Float32Array.from(found);
  }

  /** Draws the crumbs into the ink layer, so they take the same inks as everything else. */
  drawCrumbs(dissolve: number, time: number): void {
    if (dissolve < 0.01 || dissolve > 1.42) return;
    const { gl } = this;
    const p = this.#program;
    p.use();
    gl.uniform2f(p.at('uSize'), this.width, this.height);
    gl.uniform1f(p.at('uDissolve'), dissolve);
    gl.uniform1f(p.at('uTime'), time);
    gl.uniform1f(p.at('uScale'), this.#crumbScale);
    gl.bindVertexArray(this.#vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.#count);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteVertexArray(this.#vao);
    for (const buffer of this.#buffers) this.gl.deleteBuffer(buffer);
  }
}
