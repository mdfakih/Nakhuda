/** Column-major 4x4 matrices and small vector helpers. Functions write into `out` so frames allocate nothing. */
export type Mat4 = Float32Array;
export type Vec = readonly number[];

export const mat4 = (): Mat4 => Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** Perspective with an off-centre lens: shift moves the picture in clip units without changing the view. */
export function perspective(out: Mat4, fovDegrees: number, aspect: number, near: number, far: number, shiftX = 0, shiftY = 0): Mat4 {
  const f = 1 / Math.tan((fovDegrees * Math.PI) / 360);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[8] = -shiftX;
  out[9] = -shiftY;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function lookAt(out: Mat4, eye: Vec, target: Vec, roll = 0): Mat4 {
  let [zx, zy, zz] = [eye[0]! - target[0]!, eye[1]! - target[1]!, eye[2]! - target[2]!];
  const zl = Math.hypot(zx, zy, zz) || 1;
  [zx, zy, zz] = [zx / zl, zy / zl, zz / zl];
  // Looking straight down, world up is useless: lean on north instead.
  const steep = Math.abs(zy) > 0.999;
  const [ux, uy, uz] = steep ? [0, 0, -1] : [Math.sin(roll), Math.cos(roll), 0];
  let [xx, xy, xz] = [uy * zz - uz * zy, uz * zx - ux * zz, ux * zy - uy * zx];
  const xl = Math.hypot(xx, xy, xz) || 1;
  [xx, xy, xz] = [xx / xl, xy / xl, xz / xl];
  const [yx, yy, yz] = [zy * xz - zz * xy, zz * xx - zx * xz, zx * xy - zy * xx];
  out.set([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0]);
  out[12] = -(xx * eye[0]! + xy * eye[1]! + xz * eye[2]!);
  out[13] = -(yx * eye[0]! + yy * eye[1]! + yz * eye[2]!);
  out[14] = -(zx * eye[0]! + zy * eye[1]! + zz * eye[2]!);
  out[15] = 1;
  return out;
}

/** Turn about the vertical axis. */
export function turnY(out: Mat4, angle: number): Mat4 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  out.set([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  return out;
}

/** Roll about a horizontal axis along x at the given height: how a boat turns over. */
export function rollX(out: Mat4, angle: number, height: number): Mat4 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  out.set([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, height - c * height, -s * height, 1]);
  return out;
}

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent approach: the same curve at 60 and 120 Hz. */
export const damp = (current: number, target: number, rate: number, dt: number): number => target + (current - target) * Math.exp(-rate * dt);
