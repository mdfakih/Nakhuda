import { blockHeight, panesOf, type Estate } from '../forms/blocks';
import type { CityData } from '../forms/city';
import { bindFloats, compile, type GL } from './context';
import { COVERAGE, RIBBON } from './glsl';
import type { View } from './lines';
import type { Mat4 } from './math';

/** River and lakes: a flat tone, with shore-parallel lines the way engravers drew water. */
const WATER_VERTEX = `#version 300 es
layout(location = 0) in vec2 aPoint;
uniform mat4 uView, uProj;
uniform float uSink;
void main() { gl_Position = uProj * uView * vec4(aPoint.x, uSink, aPoint.y, 1.0); }`;
const WATER_FRAGMENT = `#version 300 es
precision mediump float;
uniform float uTone;
out vec4 outInk;
void main() { outInk = vec4(0.0, 0.0, 0.0, uTone); }`;

const SHORE_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aLine;
layout(location = 2) in float aDepth;
uniform mat4 uView, uProj;
uniform vec2 uViewport;
uniform float uPixel, uTone, uSink, uTime;
flat out float vInk;
${RIBBON}
void main() {
  vec3 a = (uView * vec4(aLine.x, uSink, aLine.y, 1.0)).xyz;
  vec3 b = (uView * vec4(aLine.z, uSink, aLine.w, 1.0)).xyz;
  if (!clipNear(a, b)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vSide = 0.0; vHalf = 0.0; vInk = 0.0; return; }
  float ripple = 0.75 + 0.25 * sin(aDepth * 1.7 - uTime * 0.9);
  vInk = uTone * (aDepth < 0.5 ? 0.95 : (0.62 - aDepth * 0.1) * ripple);
  gl_Position = ribbon(a, b, aCorner, 0.5 * uPixel * (aDepth < 0.5 ? 1.5 : 0.9), uViewport, uProj);
}`;
const SHORE_FRAGMENT = `#version 300 es
precision highp float;
flat in float vInk;
out vec4 outInk;
${COVERAGE}
void main() { outInk = vec4(vInk * coverage(), 0.0, 0.0, 0.0); }`;

export class WaterPass {
  readonly #fill;
  readonly #lines;
  readonly #fillVao: WebGLVertexArrayObject;
  readonly #lineVao: WebGLVertexArrayObject;
  #indices = 0;
  #strokes = 0;

  constructor(private readonly gl: GL) {
    this.#fill = compile(gl, WATER_VERTEX, WATER_FRAGMENT);
    this.#lines = compile(gl, SHORE_VERTEX, SHORE_FRAGMENT);
    this.#fillVao = gl.createVertexArray();
    this.#lineVao = gl.createVertexArray();
  }

  setCity(city: CityData): void {
    const { gl } = this;
    gl.bindVertexArray(this.#fillVao);
    bindFloats(gl, city.water, [[0, 2, 0]]);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, city.waterIndex, gl.STATIC_DRAW);
    gl.bindVertexArray(this.#lineVao);
    bindFloats(gl, Float32Array.from([0, -1, 1, -1, 0, 1, 1, 1]), [[0, 2, 0]]);
    bindFloats(gl, city.shore, [[1, 4, 1]]);
    bindFloats(gl, city.shoreDepth, [[2, 1, 1]]);
    gl.bindVertexArray(null);
    this.#indices = city.waterIndex.length;
    this.#strokes = city.shoreDepth.length;
  }

  draw(camera: View, tone: number, time: number): void {
    if (tone < 0.01 || this.#indices === 0) return;
    const { gl } = this;
    const sink = (tone - 1) * 0.6;
    this.#fill.use();
    gl.uniformMatrix4fv(this.#fill.at('uView'), false, camera.view);
    gl.uniformMatrix4fv(this.#fill.at('uProj'), false, camera.proj);
    gl.uniform1f(this.#fill.at('uTone'), tone);
    gl.uniform1f(this.#fill.at('uSink'), sink);
    gl.bindVertexArray(this.#fillVao);
    gl.drawElements(gl.TRIANGLES, this.#indices, gl.UNSIGNED_SHORT, 0);
    const p = this.#lines;
    p.use();
    gl.uniformMatrix4fv(p.at('uView'), false, camera.view);
    gl.uniformMatrix4fv(p.at('uProj'), false, camera.proj);
    gl.uniform2f(p.at('uViewport'), camera.width, camera.height);
    gl.uniform1f(p.at('uPixel'), camera.pixel);
    gl.uniform1f(p.at('uTone'), tone);
    gl.uniform1f(p.at('uSink'), sink);
    gl.uniform1f(p.at('uTime'), time);
    gl.bindVertexArray(this.#lineVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.#strokes);
    gl.bindVertexArray(null);
  }
}

/** Solid masses that hide the lines behind them and carry three flat tones, one per direction. */
const BLOCK_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPoint;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aMin;
layout(location = 3) in vec3 aMax;
uniform mat4 uModel, uView, uProj;
uniform float uRise;
flat out float vTone;
void main() {
  vec3 p = mix(aMin, aMax, aPoint);
  p.y *= uRise;
  vec3 n = (uModel * vec4(aNormal, 0.0)).xyz;
  /* Light from the upper left, in front. */
  float lit = dot(n, normalize(vec3(-0.55, 0.62, 0.56)));
  vTone = 0.02 + 0.5 * (1.0 - smoothstep(-0.45, 0.62, lit));
  gl_Position = uProj * uView * uModel * vec4(p, 1.0);
}`;
const BLOCK_FRAGMENT = `#version 300 es
precision mediump float;
flat in float vTone;
out vec4 outInk;
void main() { outInk = vec4(0.0, 0.0, 0.0, vTone); }`;

/** One pane per unit, lit in order; the wider quad carries a soft halo. */
const PANE_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 aCentre;
layout(location = 2) in vec2 aSize;
uniform mat4 uModel, uView, uProj;
uniform float uRise, uLit, uTime, uKick, uHalo;
out vec2 vAt;
flat out vec2 vHalfSize;
flat out float vLight;
void main() {
  float order = float(gl_InstanceID);
  float on = smoothstep(order, order + 1.0, uLit);
  float wave = smoothstep(0.0, 0.25, uKick) * (0.5 + 0.5 * sin(aCentre.y * 3.0 + aCentre.x * 2.0 - uTime * 9.0));
  float flicker = 0.94 + 0.06 * sin(uTime * (1.0 + fract(order * 0.37)) + order * 2.4);
  vLight = on * flicker * (1.0 - 0.75 * wave);
  vHalfSize = aSize * 0.5;
  vec2 reach = aSize * 0.5 + uHalo;
  vAt = aCorner * reach;
  vec3 p = aCentre + vec3(vAt, uHalo > 0.0 ? 0.03 : 0.006);
  p.y *= uRise;
  gl_Position = uProj * uView * uModel * vec4(p, 1.0);
}`;
const PANE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec2 vHalfSize;
flat in float vLight;
uniform float uHalo;
out vec4 outInk;
void main() {
  if (uHalo > 0.0) {
    float d = length(max(abs(vAt) - vHalfSize, 0.0)) / uHalo;
    float g = clamp(1.0 - d, 0.0, 1.0);
    outInk = vec4(0.0, 0.0, vLight * g * g * 0.34, 0.0);
  } else {
    outInk = vec4(0.0, 0.0, vLight, 0.0);
  }
}`;

function cube(): Float32Array {
  const data: number[] = [];
  for (const axis of [0, 1, 2]) {
    for (const side of [0, 1]) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const normal = [0, 0, 0];
      normal[axis] = side * 2 - 1;
      for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
        const point = [0, 0, 0];
        point[axis] = side;
        point[u] = s;
        point[v] = t;
        data.push(...point, ...normal);
      }
    }
  }
  return Float32Array.from(data);
}

export class EstatePass {
  readonly #blocks;
  readonly #panes;
  readonly #blockVao: WebGLVertexArrayObject;
  readonly #paneVao: WebGLVertexArrayObject;
  readonly #count: number;
  readonly units: number;

  constructor(private readonly gl: GL, estate: Estate) {
    this.#blocks = compile(gl, BLOCK_VERTEX, BLOCK_FRAGMENT);
    this.#panes = compile(gl, PANE_VERTEX, PANE_FRAGMENT);
    this.#blockVao = gl.createVertexArray();
    gl.bindVertexArray(this.#blockVao);
    bindFloats(gl, cube(), [[0, 3, 0], [1, 3, 0]]);
    const boxes = estate.blocks.flatMap((b) => {
      const [hw, hd, h] = [b.width / 2, b.depth / 2, blockHeight(b)];
      const roof = h + 0.2;
      const box = (cx: number, cz: number, sx: number, sz: number, y0: number, y1: number): number[] => [b.x + cx - sx, y0, b.z + cz - sz, b.x + cx + sx, y1, b.z + cz + sz];
      return [...box(0, 0, hw, hd, 0, roof - 0.02), ...box(-0.35, -0.15, 0.26, 0.26, roof - 0.02, roof + 0.42), ...box(0.42, 0.1, 0.16, 0.16, roof - 0.02, roof + 0.3)];
    });
    bindFloats(gl, Float32Array.from(boxes), [[2, 3, 1], [3, 3, 1]]);
    this.#count = boxes.length / 6;
    this.#paneVao = gl.createVertexArray();
    gl.bindVertexArray(this.#paneVao);
    bindFloats(gl, Float32Array.from([-1, -1, 1, -1, -1, 1, 1, 1]), [[0, 2, 0]]);
    bindFloats(gl, Float32Array.from(panesOf(estate).flatMap((p) => [...p.centre, p.width, p.height])), [[1, 3, 1], [2, 2, 1]]);
    gl.bindVertexArray(null);
    this.units = estate.units;
  }

  #camera(p: ReturnType<typeof compile>, camera: View, model: Mat4, rise: number): void {
    p.use();
    this.gl.uniformMatrix4fv(p.at('uModel'), false, model);
    this.gl.uniformMatrix4fv(p.at('uView'), false, camera.view);
    this.gl.uniformMatrix4fv(p.at('uProj'), false, camera.proj);
    this.gl.uniform1f(p.at('uRise'), rise);
  }

  /** Expects depth testing on and blending off. */
  drawBlocks(camera: View, model: Mat4, rise: number): void {
    const { gl } = this;
    this.#camera(this.#blocks, camera, model, rise);
    gl.bindVertexArray(this.#blockVao);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.2, 2);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.#count);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindVertexArray(null);
  }

  /** Expects depth testing on and screen blending. */
  drawPanes(camera: View, model: Mat4, rise: number, lit: number, kick: number, time: number, halo: number): void {
    const { gl } = this;
    const p = this.#panes;
    this.#camera(p, camera, model, rise);
    gl.uniform1f(p.at('uLit'), lit);
    gl.uniform1f(p.at('uKick'), kick);
    gl.uniform1f(p.at('uTime'), time);
    gl.bindVertexArray(this.#paneVao);
    for (const reach of halo > 0.01 ? [halo * 0.24, 0] : [0]) {
      gl.uniform1f(p.at('uHalo'), reach);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.units);
    }
    gl.bindVertexArray(null);
  }
}
