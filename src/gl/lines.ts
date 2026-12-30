import type { CityData } from '../forms/city';
import type { FormName } from '../forms/index';
import { SEGMENTS, TEXTURE_HEIGHT, TEXTURE_WIDTH, randomFrom, type FormData } from '../forms/strokes';
import { bindFloats, bindTexture, compile, createTexture, type GL } from './context';
import { COVERAGE, RIBBON } from './glsl';
import type { Mat4 } from './math';

const VERTEX = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec2 aSeed; /* random, reach along the streets */
uniform sampler2D uFromA, uFromB, uToA, uToB;
uniform mat4 uFromModel, uToModel, uView, uProj;
uniform vec2 uViewport;
uniform float uPixel, uWidth, uFocus;
uniform float uMorph, uScatter, uTime, uGrow, uPulse;
uniform vec2 uIsCity, uSwell, uTravel, uLoop;
uniform float uStretch;
uniform vec2 uFog;
flat out vec4 vInk;
${RIBBON}

/* Divergence-free drift, so scattered lines swirl and never bunch up. */
vec3 drift(vec3 p) {
  return vec3(
    sin(p.y * 1.7 + uTime * 0.35) + cos(p.z * 1.9 + p.y * 0.4),
    sin(p.z * 1.4 + uTime * 0.28) + cos(p.x * 1.6),
    sin(p.x * 1.3 + uTime * 0.31) + cos(p.y * 2.1));
}

float swell(vec3 p) {
  return sin(p.x * 0.55 + uTime * 0.7 + p.z * 0.45) * 0.10
       + sin(p.x * 1.35 - uTime * 0.9 + p.z * 0.9) * 0.045
       + sin(p.z * 1.8 + uTime * 1.1) * 0.03;
}

void place(inout vec3 a, inout vec3 b, mat4 model, float waves, float travel, float loop, float seed) {
  if (loop > 0.0) {
    float mid = (a.x + b.x) * 0.5;
    float shift = mod(mid - travel, loop) - mid - 2.0;
    a.x += shift;
    b.x += shift + uStretch * (0.35 + seed);
  }
  if (waves > 0.0) {
    a.y += swell(a) * waves;
    b.y += swell(b) * waves;
  }
  a = (model * vec4(a, 1.0)).xyz;
  b = (model * vec4(b, 1.0)).xyz;
}

void main() {
  ivec2 cell = ivec2(gl_InstanceID % ${TEXTURE_WIDTH}, gl_InstanceID / ${TEXTURE_WIDTH});
  vec4 fa = texelFetch(uFromA, cell, 0);
  vec4 fb = texelFetch(uFromB, cell, 0);
  vec4 ta = texelFetch(uToA, cell, 0);
  vec4 tb = texelFetch(uToB, cell, 0);
  float seed = aSeed.x;
  place(fa.xyz, fb.xyz, uFromModel, uSwell.x, uTravel.x, uLoop.x, seed);
  place(ta.xyz, tb.xyz, uToModel, uSwell.y, uTravel.y, uLoop.y, seed);

  /* Lines leave from left to right, each with its own hesitation. */
  float order = float(gl_InstanceID) / float(${SEGMENTS});
  float delay = seed * 0.45 + order * 0.55;
  float t = clamp(uMorph * 1.9 - delay * 0.9, 0.0, 1.0);
  float e = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float burst = sin(3.14159265 * t);
  burst *= burst;

  vec3 a = mix(fa.xyz, ta.xyz, e);
  vec3 b = mix(fb.xyz, tb.xyz, e);
  if (burst > 0.0) {
    vec3 middle = (a + b) * 0.5;
    vec3 away = drift(middle * 0.8 + seed * 2.0) * uScatter * burst * (0.35 + seed);
    vec3 half_ = (b - a) * 0.5;
    vec3 axis = normalize(vec3(sin(seed * 91.0), cos(seed * 57.0), sin(seed * 33.0 + 1.0)) + 1e-4);
    half_ = mix(half_, cross(axis, half_) + axis * dot(axis, half_), burst * 0.85) * (1.0 - 0.45 * burst);
    a = middle + away - half_;
    b = middle + away + half_;
  }

  float fromAccent = step(1.5, fb.w);
  float toAccent = step(1.5, tb.w);
  float shade = mix(fb.w - 2.0 * fromAccent, tb.w - 2.0 * toAccent, e);
  float accent = mix(fromAccent, toAccent, e);
  float weight = mix(fa.w, ta.w, e);

  /* The town grows outward along its own streets. */
  float city = mix(uIsCity.x, uIsCity.y, e);
  float born = 1.0 - smoothstep(uGrow - 0.035, uGrow, aSeed.y);
  shade *= mix(1.0, born, city);
  float front = city * born * smoothstep(0.075, 0.0, uGrow - aSeed.y) * step(uGrow, 1.02);
  weight += front * 1.1;
  accent = max(accent, front * step(seed, 0.35));

  /* Lights moving out along the main roads. */
  float phase = fract(aSeed.y * 7.0 - uTime * 0.09 + floor(seed * 3.0) * 0.333);
  float light = city * uPulse * step(1.0, weight) * smoothstep(0.045, 0.0, phase);

  vec3 va = (uView * vec4(a, 1.0)).xyz;
  vec3 vb = (uView * vec4(b, 1.0)).xyz;
  if (shade < 0.004 || !clipNear(va, vb)) {
    vSide = 0.0; vHalf = 0.0; vInk = vec4(0.0);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float depth = -0.5 * (va.z + vb.z);
  float haze = 1.0 - smoothstep(uFog.x, uFog.y, depth);
  float width = weight * uWidth * uPixel * clamp(uFocus / depth, 0.45, 2.6) * (1.0 + light * 0.9);
  float thin = min(1.0, width / (0.85 * uPixel));
  float halfWidth = 0.5 * max(width, 0.85 * uPixel);
  float strength = shade * thin * haze;
  vInk = vec4(strength * (1.0 - accent), strength * accent, light * haze, 0.0);
  gl_Position = ribbon(va, vb, aCorner, halfWidth, uViewport, uProj);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
flat in vec4 vInk;
out vec4 outInk;
${COVERAGE}
void main() { outInk = vInk * coverage(); }`;

export interface LineFrame {
  readonly from: FormName;
  readonly to: FormName;
  readonly morph: number;
  readonly scatter: number;
  readonly width: number;
  readonly focus: number;
  readonly grow: number;
  readonly pulse: number;
  readonly swell: number;
  readonly travel: number;
  readonly stretch: number;
  readonly fog: readonly [number, number];
}

export interface View {
  readonly view: Mat4;
  readonly proj: Mat4;
  readonly width: number;
  readonly height: number;
  /** Framebuffer pixels per CSS pixel. */
  readonly pixel: number;
}

export class LinePass {
  readonly #program;
  readonly #vao: WebGLVertexArrayObject;
  readonly #forms = new Map<FormName, readonly [WebGLTexture, WebGLTexture]>();

  constructor(private readonly gl: GL) {
    this.#program = compile(gl, VERTEX, FRAGMENT);
    this.#vao = gl.createVertexArray();
  }

  setReach(reach: CityData['reach']): void {
    const { gl } = this;
    gl.bindVertexArray(this.#vao);
    bindFloats(gl, Float32Array.from([0, -1, 1, -1, 0, 1, 1, 1]), [[0, 2, 0]]);
    const random = randomFrom(7);
    bindFloats(gl, Float32Array.from({ length: SEGMENTS * 2 }, (_, i) => (i % 2 ? reach[i >> 1]! : random())), [[1, 2, 1]]);
    gl.bindVertexArray(null);
  }

  add(name: FormName, form: FormData): void {
    const { gl } = this;
    const options = { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, filter: gl.NEAREST };
    this.#forms.set(name, [createTexture(gl, TEXTURE_WIDTH, TEXTURE_HEIGHT, options, form.a), createTexture(gl, TEXTURE_WIDTH, TEXTURE_HEIGHT, options, form.b)]);
  }

  draw(frame: LineFrame, camera: View, fromModel: Mat4, toModel: Mat4, time: number, passageLength: number): void {
    const from = this.#forms.get(frame.from) ?? this.#forms.get('city');
    const to = this.#forms.get(frame.to) ?? from;
    if (!from || !to) return;
    const { gl } = this;
    const p = this.#program;
    p.use();
    bindTexture(gl, 0, from[0], p.at('uFromA'));
    bindTexture(gl, 1, from[1], p.at('uFromB'));
    bindTexture(gl, 2, to[0], p.at('uToA'));
    bindTexture(gl, 3, to[1], p.at('uToB'));
    gl.uniformMatrix4fv(p.at('uFromModel'), false, fromModel);
    gl.uniformMatrix4fv(p.at('uToModel'), false, toModel);
    gl.uniformMatrix4fv(p.at('uView'), false, camera.view);
    gl.uniformMatrix4fv(p.at('uProj'), false, camera.proj);
    gl.uniform2f(p.at('uViewport'), camera.width, camera.height);
    gl.uniform1f(p.at('uPixel'), camera.pixel);
    gl.uniform1f(p.at('uWidth'), frame.width);
    gl.uniform1f(p.at('uFocus'), frame.focus);
    gl.uniform1f(p.at('uMorph'), frame.morph);
    gl.uniform1f(p.at('uScatter'), frame.scatter);
    gl.uniform1f(p.at('uTime'), time);
    gl.uniform1f(p.at('uGrow'), frame.grow);
    gl.uniform1f(p.at('uPulse'), frame.pulse);
    gl.uniform1f(p.at('uStretch'), frame.stretch);
    const pair = (name: string, form: FormName, value: number): void => gl.uniform2f(p.at(name), frame.from === form ? value : 0, frame.to === form ? value : 0);
    pair('uIsCity', 'city', 1);
    pair('uSwell', 'sea', frame.swell);
    pair('uTravel', 'passage', frame.travel);
    pair('uLoop', 'passage', passageLength);
    gl.uniform2f(p.at('uFog'), frame.fog[0], frame.fog[1]);
    gl.bindVertexArray(this.#vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, SEGMENTS);
    gl.bindVertexArray(null);
  }
}
