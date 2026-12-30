/** Thin helpers over WebGL2. Anything that fails here throws, and the page falls back to its still version. */
export type GL = WebGL2RenderingContext;

export class GraphicsError extends Error {
  override readonly name = 'GraphicsError';
}

export interface Program {
  readonly use: () => void;
  readonly at: (uniform: string) => WebGLUniformLocation | null;
}

export interface Target {
  readonly framebuffer: WebGLFramebuffer;
  readonly texture: WebGLTexture;
  readonly width: number;
  readonly height: number;
  readonly dispose: () => void;
}

/** `patient`: draw even where the browser would have to draw on the processor, at a few frames a second. */
export function openContext(canvas: HTMLCanvasElement, patient: boolean): GL {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: !patient,
  });
  if (!gl) throw new GraphicsError('WebGL2 is not available');
  gl.getExtension('KHR_parallel_shader_compile');
  if (gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 4) throw new GraphicsError('Vertex textures are not available');
  return gl;
}

interface Started {
  readonly program: WebGLProgram;
  readonly shaders: readonly WebGLShader[];
}
const started = new WeakMap<GL, Started[]>();
const POLL_MS = 10;

/** Starts a program and returns at once. Await `programsReady` before drawing with it. */
export function compile(gl: GL, vertex: string, fragment: string): Program {
  const program = gl.createProgram();
  const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (!shader) throw new GraphicsError('Could not create a shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  started.set(gl, [...(started.get(gl) ?? []), { program, shaders }]);
  const locations = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => gl.useProgram(program),
    at: (name) => {
      let location = locations.get(name);
      if (location === undefined) {
        location = gl.getUniformLocation(program, name);
        locations.set(name, location);
      }
      return location;
    },
  };
}

/**
 * Waits until every program is linked. Drivers compile on their own threads, and asking for the result too
 * early would stop the page for a second or more on some laptops, so this only asks whether they are done.
 */
export async function programsReady(gl: GL): Promise<void> {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const waiting = started.get(gl) ?? [];
  started.delete(gl);
  for (const { program, shaders } of waiting) {
    while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + (gl.getProgramInfoLog(program) ?? '');
      throw new GraphicsError(`Shader program failed: ${log}`);
    }
    shaders.forEach((shader) => gl.deleteShader(shader));
  }
}

interface TextureOptions {
  readonly internal: number;
  readonly format: number;
  readonly type: number;
  readonly filter: number;
}

export function createTexture(gl: GL, width: number, height: number, o: TextureOptions, data: ArrayBufferView | null = null): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, o.internal, width, height, 0, o.format, o.type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

export function createTarget(gl: GL, width: number, height: number, o: TextureOptions, depth = false): Target {
  const texture = createTexture(gl, width, height, o);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const buffer = depth ? gl.createRenderbuffer() : null;
  if (buffer) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer);
  }
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!complete && !gl.isContextLost()) throw new GraphicsError('Render target is not supported');
  return {
    framebuffer,
    texture,
    width,
    height,
    dispose: () => {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(framebuffer);
      gl.deleteRenderbuffer(buffer);
    },
  };
}

/** Buffer bound to attribute slots. Each slot is [location, size, divisor]; data is tightly interleaved floats. */
export function bindFloats(gl: GL, data: Float32Array, slots: readonly (readonly [location: number, size: number, divisor: number])[]): WebGLBuffer {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = slots.reduce((sum, [, size]) => sum + size, 0) * 4;
  let offset = 0;
  for (const [location, size, divisor] of slots) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(location, divisor);
    offset += size * 4;
  }
  return buffer;
}

export function bindTexture(gl: GL, unit: number, texture: WebGLTexture | null, location: WebGLUniformLocation | null): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(location, unit);
}

/** One oversized triangle covers the screen; vUv runs 0 to 1. */
export const SCREEN_VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;
