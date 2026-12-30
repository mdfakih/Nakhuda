import type { Palette } from '../theme/palette';
import { bindFloats, compile, type GL } from './context';

/**
 * The plumb bob: a mason's tool for a true wall and, under another name, a sailor's lead for a true depth.
 * Turned on a lathe from the profile below: [radius, height, material]. Material 0 is enamel, 1 is steel.
 */
const PROFILE: readonly (readonly [number, number, number])[] = [
  [0, 0, 1], [0.10, 0.0, 1], [0.13, 0.02, 1], [0.13, 0.10, 1], [0.10, 0.12, 1], [0.10, 0.17, 1],
  [0.24, 0.19, 1], [0.27, 0.215, 1], [0.27, 0.26, 1], [0.24, 0.285, 1],
  [0.28, 0.295, 0], [0.37, 0.325, 0], [0.43, 0.38, 0], [0.45, 0.45, 0], [0.44, 0.52, 0], [0.405, 0.60, 0], [0.35, 0.68, 0], [0.285, 0.75, 0],
  [0.27, 0.765, 1], [0.275, 0.785, 1], [0.25, 0.80, 1], [0.17, 0.87, 1], [0.09, 0.94, 1], [0.02, 0.995, 1], [0, 1, 1],
];
const SIDES = 40;

const BOB_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPoint;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aSteel;
uniform vec2 uViewport;
uniform vec3 uHook; /* x, y, length in px */
uniform vec2 uLean; /* angle in the page, tilt towards the viewer */
uniform float uSpin;
out vec3 vNormal;
out vec3 vPoint;
flat out float vSteel;
void main() {
  float c = cos(uSpin), s = sin(uSpin);
  mat3 spin = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  float ct = cos(uLean.y), st = sin(uLean.y);
  mat3 tilt = mat3(1.0, 0.0, 0.0, 0.0, ct, st, 0.0, -st, ct);
  float ca = cos(uLean.x), sa = sin(uLean.x);
  mat3 lean = mat3(ca, sa, 0.0, -sa, ca, 0.0, 0.0, 0.0, 1.0);
  mat3 m = lean * tilt * spin;
  vec3 p = m * aPoint * uHook.z;
  vNormal = m * aNormal;
  vPoint = aPoint;
  vSteel = aSteel;
  vec2 at = (uHook.xy + p.xy) / uViewport * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
}`;
const BOB_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vPoint;
flat in float vSteel;
uniform float uNight;
uniform vec3 uEnamel;
out vec4 outColor;
/* A studio in one function: bright window upper left, dark floor, warm bounce. */
vec3 studio(vec3 r) {
  vec3 sky = mix(vec3(0.95, 0.97, 0.96), vec3(0.30, 0.47, 0.53), uNight);
  vec3 floor_ = mix(vec3(0.42, 0.36, 0.22), vec3(0.03, 0.10, 0.12), uNight);
  vec3 c = mix(sky, floor_, smoothstep(-0.25, 0.35, r.y));
  c *= 1.0 - 0.72 * smoothstep(0.16, 0.0, abs(r.y - 0.03 + 0.12 * r.x));
  float window = smoothstep(0.80, 0.93, dot(r, normalize(vec3(-0.62, -0.42, 0.66))));
  return c + window * vec3(1.35, 1.3, 1.2);
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  float facing = clamp(n.z, 0.0, 1.0);
  float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 5.0);
  float diffuse = 0.30 + 0.70 * clamp(dot(n, normalize(vec3(-0.5, -0.45, 0.74))), 0.0, 1.0);
  vec3 enamel = mix(max(uEnamel - 0.03, 0.0), min(uEnamel * 1.13, 1.0), uNight) * diffuse + studio(r) * (0.10 + fresnel * 0.55);
  vec3 steel = studio(r) * vec3(0.72, 0.76, 0.78) * (0.55 + 0.45 * diffuse);
  /* A white band with twelve ticks shows that it turns. */
  float angle = atan(vPoint.z, vPoint.x);
  float band = smoothstep(0.004, 0.0, abs(vPoint.y - 0.452) - 0.021);
  float ticks = step(0.42, abs(fract(angle * 12.0 / 6.2831853) - 0.5));
  enamel = mix(enamel, vec3(0.97) * diffuse + studio(r) * 0.08, band * (1.0 - ticks));
  outColor = vec4(mix(enamel, steel, vSteel), 1.0);
}`;

const LINE_VERTEX = `#version 300 es
layout(location = 0) in vec2 aPoint;
uniform vec2 uViewport;
void main() { vec2 at = aPoint / uViewport * 2.0 - 1.0; gl_Position = vec4(at.x, -at.y, 0.0, 1.0); }`;
const LINE_FRAGMENT = `#version 300 es
precision mediump float;
uniform vec3 uColor;
out vec4 outColor;
void main() { outColor = vec4(uColor, 1.0); }`;

function lathe(): Float32Array {
  const data: number[] = [];
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, y0, m0] = PROFILE[i - 1]!;
    const [r1, y1, m1] = PROFILE[i]!;
    const slope = Math.hypot(r1 - r0, y1 - y0) || 1;
    const [nr, ny] = [(y1 - y0) / slope, -(r1 - r0) / slope];
    const steel = m0 && m1 ? 1 : 0;
    // Soften normals inside one material so the enamel reads as a curve.
    const normalAt = (at: number): readonly [number, number] => {
      const [pr, py, pm] = PROFILE[Math.max(0, at - 1)]!;
      const [qr, qy, qm] = PROFILE[Math.min(PROFILE.length - 1, at + 1)]!;
      if (pm !== qm || pm === 1) return [nr, ny];
      const l = Math.hypot(qr - pr, qy - py) || 1;
      return [(qy - py) / l, -(qr - pr) / l];
    };
    const [n0, n1] = [normalAt(i - 1), normalAt(i)];
    for (let k = 0; k < SIDES; k++) {
      const [a, b] = [(k / SIDES) * Math.PI * 2, ((k + 1) / SIDES) * Math.PI * 2];
      const corner = (r: number, y: number, n: readonly [number, number], angle: number): void => {
        data.push(r * Math.cos(angle), y, r * Math.sin(angle), n[0] * Math.cos(angle), n[1], n[0] * Math.sin(angle), steel);
      };
      corner(r0, y0, n0, a); corner(r1, y1, n1, a); corner(r1, y1, n1, b);
      corner(r0, y0, n0, a); corner(r1, y1, n1, b); corner(r0, y0, n0, b);
    }
  }
  return Float32Array.from(data);
}

export interface PlumbPose {
  /** Line from the top of the page to the hook, in CSS px: x, y, x, y ... */
  readonly line: Float32Array;
  readonly length: number;
  readonly lean: number;
  readonly tilt: number;
  readonly spin: number;
}

export class PlumbPass {
  readonly #bob;
  readonly #line;
  readonly #bobVao: WebGLVertexArrayObject;
  readonly #lineVao: WebGLVertexArrayObject;
  readonly #lineBuffer: WebGLBuffer;
  readonly #count: number;
  #strip = new Float32Array(0);

  constructor(private readonly gl: GL) {
    this.#bob = compile(gl, BOB_VERTEX, BOB_FRAGMENT);
    this.#line = compile(gl, LINE_VERTEX, LINE_FRAGMENT);
    const mesh = lathe();
    this.#count = mesh.length / 7;
    this.#bobVao = gl.createVertexArray();
    gl.bindVertexArray(this.#bobVao);
    bindFloats(gl, mesh, [[0, 3, 0], [1, 3, 0], [2, 1, 0]]);
    this.#lineVao = gl.createVertexArray();
    gl.bindVertexArray(this.#lineVao);
    this.#lineBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#lineBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  draw(pose: PlumbPose, width: number, height: number, night: number, palette: Palette): void {
    const { gl } = this;
    const nodes = pose.line.length / 2;
    if (this.#strip.length !== nodes * 4) this.#strip = new Float32Array(nodes * 4);
    const half = Math.max(0.7, Math.min(1.5, pose.length / 90));
    for (let i = 0; i < nodes; i++) {
      const at = (k: number, axis: number): number => pose.line[Math.min(nodes - 1, Math.max(0, k)) * 2 + axis]!;
      const [dx, dy] = [at(i + 1, 0) - at(i - 1, 0), at(i + 1, 1) - at(i - 1, 1)];
      const l = Math.hypot(dx, dy) || 1;
      this.#strip.set([at(i, 0) - (dy / l) * half, at(i, 1) + (dx / l) * half, at(i, 0) + (dy / l) * half, at(i, 1) - (dx / l) * half], i * 4);
    }
    const line = this.#line;
    line.use();
    gl.uniform2f(line.at('uViewport'), width, height);
    const [r, g, b] = night > 0.5 ? palette.nightGlow : palette.dayMark;
    gl.uniform3f(line.at('uColor'), r / 255, g / 255, b / 255);
    gl.bindVertexArray(this.#lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.#strip, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, nodes * 2);

    const p = this.#bob;
    p.use();
    gl.uniform2f(p.at('uViewport'), width, height);
    gl.uniform3f(p.at('uHook'), pose.line[nodes * 2 - 2]!, pose.line[nodes * 2 - 1]!, pose.length);
    gl.uniform2f(p.at('uLean'), pose.lean, pose.tilt);
    gl.uniform1f(p.at('uSpin'), pose.spin);
    gl.uniform1f(p.at('uNight'), night);
    gl.uniform3f(p.at('uEnamel'), palette.dayMark[0] / 255, palette.dayMark[1] / 255, palette.dayMark[2] / 255);
    gl.bindVertexArray(this.#bobVao);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.drawArrays(gl.TRIANGLES, 0, this.#count);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(null);
  }
}
