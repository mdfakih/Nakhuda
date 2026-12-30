import type { Affine } from '../theme/recolour';
import { bindFloats, bindTexture, compile, type GL } from './context';

/**
 * Drawing sheets that behave like paper: they curl as they pass, and the last one is drawn
 * into the plumb line the way a window pours into a dock.
 * Space is CSS pixels, with a viewer P pixels in front of the page, as in CSS perspective.
 */
const COLUMNS = 44;
const ROWS = 30;
export const SHEET_RATIO = 1448 / 1024;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt; /* 0..1, y down */
uniform vec2 uViewport, uSheet;
uniform float uDistance;
uniform vec3 uCentre, uTurn;
uniform float uCurl, uPour;
uniform vec3 uMouth; /* x, y, half height */
out vec2 vAt;
out vec3 vNormal;
out float vFlow;

mat3 turn(vec3 r) {
  vec3 c = cos(r);
  vec3 s = sin(r);
  return mat3(c.y * c.z, c.y * s.z, -s.y,
              s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y,
              c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
}

/* Paper rolled about its short axis: arc length is kept, so nothing stretches. */
vec3 bend(vec2 at, out vec3 n) {
  float x = (at.x - 0.5) * uSheet.x;
  float y = (at.y - 0.5) * uSheet.y;
  float k = uCurl * 2.4 / uSheet.x;
  if (abs(k) < 1e-6) { n = vec3(0.0, 0.0, 1.0); return vec3(x, y, 0.0); }
  float a = x * k;
  n = vec3(-sin(a), 0.0, cos(a));
  return vec3(sin(a) / k, y, (cos(a) - 1.0) / k);
}

void main() {
  vec3 n;
  vec3 p = bend(aAt, n);
  mat3 r = turn(uTurn);
  p = r * p + uCentre;
  n = r * n;
  vFlow = 0.0;
  if (uPour > 0.0) {
    float form = smoothstep(0.0, 0.45, uPour);
    float slide = smoothstep(0.22, 1.0, uPour);
    slide *= slide;
    float left = uCentre.x - uSheet.x * 0.5;
    float reach = uMouth.x - left;
    float x = min(p.x + slide * reach, uMouth.x);
    float along = clamp((x - left) / reach, 0.0, 1.0);
    float neck = along * along * (3.0 - 2.0 * along);
    float half_ = mix(uSheet.y * 0.5, uMouth.z, neck * form);
    float middle = mix(uCentre.y, uMouth.y, neck * form);
    p = vec3(x, middle + (aAt.y - 0.5) * 2.0 * half_, p.z * (1.0 - form) + sin(along * 9.0 - uPour * 7.0) * 14.0 * form * (1.0 - along));
    n = normalize(vec3(-cos(along * 9.0 - uPour * 7.0) * 0.32 * form * (1.0 - along), 0.0, 1.0));
    vFlow = smoothstep(0.985, 1.0, along) * step(0.4, uPour);
  }
  vAt = aAt;
  vNormal = n;
  float w = 1.0 - p.z / uDistance;
  gl_Position = vec4(2.0 * (p.x - uViewport.x * 0.5) / uViewport.x, -2.0 * (p.y - uViewport.y * 0.5) / uViewport.y, 0.0, w);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
in vec3 vNormal;
in float vFlow;
uniform sampler2D uDrawing;
uniform float uAlpha, uNight, uReady;
uniform vec4 uRecolour[3]; /* one row for each channel: see src/theme/recolour.ts */
out vec4 outColor;
void main() {
  vec2 edge = min(vAt, 1.0 - vAt) / max(fwidth(vAt), vec2(1e-6));
  float inside = clamp(min(edge.x, edge.y) + 0.5, 0.0, 1.0);
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  float light = 0.80 + 0.24 * clamp(dot(n, normalize(vec3(-0.45, -0.5, 0.75))), 0.0, 1.0) + 0.06 * n.z;
  vec4 drawn = vec4(texture(uDrawing, vAt, -0.6).rgb, 1.0);
  drawn.rgb = clamp(vec3(dot(uRecolour[0], drawn), dot(uRecolour[1], drawn), dot(uRecolour[2], drawn)), 0.0, 1.0);
  vec3 paper = gl_FrontFacing ? mix(vec3(1.0), drawn.rgb, uReady) : vec3(0.93, 0.95, 0.95);
  vec3 color = paper * min(light, 1.0) * mix(1.0, 0.86, uNight);
  float a = inside * uAlpha * (1.0 - vFlow);
  outColor = vec4(color * a, a);
}`;

const SHADOW = `#version 300 es
precision highp float;
in vec2 vAt;
in vec3 vNormal;
in float vFlow;
uniform float uAlpha;
out vec4 outColor;
void main() {
  vec2 q = abs(vAt - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.86, 1.0, q.x)) * (1.0 - smoothstep(0.82, 1.0, q.y)) * uAlpha * 0.2 * (1.0 - vFlow);
  outColor = vec4(vec3(0.02, 0.10, 0.12) * a, a);
}`;

export interface SheetPose {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly turn: readonly [number, number, number];
  readonly curl: number;
  readonly alpha: number;
  readonly pour: number;
}

export class SheetPass {
  readonly #paper;
  readonly #shadow;
  readonly #vao: WebGLVertexArrayObject;
  readonly #textures: (WebGLTexture | null)[];
  readonly #blank: WebGLTexture;
  readonly #count = COLUMNS * ROWS * 6;

  constructor(private readonly gl: GL, sheets: number) {
    this.#paper = compile(gl, VERTEX, FRAGMENT);
    this.#shadow = compile(gl, VERTEX, SHADOW);
    this.#textures = Array.from({ length: sheets }, () => null);
    this.#blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.#blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, Uint8Array.from([255, 255, 255, 255]));
    this.#vao = gl.createVertexArray();
    gl.bindVertexArray(this.#vao);
    const points: number[] = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLUMNS; x++) {
        const [l, r, t, b] = [x / COLUMNS, (x + 1) / COLUMNS, y / ROWS, (y + 1) / ROWS];
        points.push(l, t, l, b, r, b, l, t, r, b, r, t);
      }
    }
    bindFloats(gl, Float32Array.from(points), [[0, 2, 0]]);
    gl.bindVertexArray(null);
  }

  setDrawing(index: number, source: ImageBitmap): void {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    this.#textures[index] = texture;
  }

  /** Poses must come far to near. Expects premultiplied blending. */
  draw(poses: readonly SheetPose[], width: number, height: number, night: number, mouth: readonly [number, number], recolour: Affine): void {
    const { gl } = this;
    gl.bindVertexArray(this.#vao);
    for (const pose of poses) {
      if (pose.alpha < 0.01 || pose.pour >= 1) continue;
      for (const program of [this.#shadow, this.#paper]) {
        const lift = program === this.#shadow ? 1 : 0;
        program.use();
        gl.uniform2f(program.at('uViewport'), width, height);
        gl.uniform1f(program.at('uDistance'), height * 1.25);
        const grown = 1 + lift * 0.09;
        gl.uniform2f(program.at('uSheet'), pose.width * grown, (pose.width / SHEET_RATIO) * grown);
        gl.uniform3f(program.at('uCentre'), pose.x + lift * 6, pose.y + lift * 26, pose.z - lift * 24);
        gl.uniform3f(program.at('uTurn'), pose.turn[0], pose.turn[1], pose.turn[2]);
        gl.uniform1f(program.at('uCurl'), pose.curl);
        gl.uniform1f(program.at('uPour'), pose.pour);
        gl.uniform3f(program.at('uMouth'), mouth[0], mouth[1], 2.5);
        gl.uniform1f(program.at('uAlpha'), pose.alpha);
        if (!lift) {
          gl.uniform1f(program.at('uNight'), night);
          gl.uniform1f(program.at('uReady'), 1);
          gl.uniform4fv(program.at('uRecolour'), recolour.flat());
          bindTexture(gl, 0, this.#textures[pose.index] ?? this.#blank, program.at('uDrawing'));
        }
        gl.drawArrays(gl.TRIANGLES, 0, this.#count);
      }
    }
    gl.bindVertexArray(null);
  }
}
