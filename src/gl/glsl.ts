/** Shader code shared by the line passes. */

/** Widens a view-space segment into a crisp screen-space ribbon and clips it at the camera. */
export const RIBBON = `
const float NEAR = 0.06;
out float vSide;
out float vHalf;

bool clipNear(inout vec3 a, inout vec3 b) {
  if (a.z > -NEAR && b.z > -NEAR) return false;
  if (a.z > -NEAR) a = mix(a, b, (-NEAR - a.z) / (b.z - a.z));
  else if (b.z > -NEAR) b = mix(b, a, (-NEAR - b.z) / (a.z - b.z));
  return true;
}

/* corner.x picks the end, corner.y the side. halfWidth is in pixels. */
vec4 ribbon(vec3 a, vec3 b, vec2 corner, float halfWidth, vec2 viewport, mat4 proj) {
  vec4 ca = proj * vec4(a, 1.0);
  vec4 cb = proj * vec4(b, 1.0);
  vec2 sa = ca.xy / ca.w * 0.5 * viewport;
  vec2 sb = cb.xy / cb.w * 0.5 * viewport;
  vec2 along = sb - sa;
  float len = length(along);
  along = len > 1e-3 ? along / len : vec2(1.0, 0.0);
  vec4 c = corner.x < 0.5 ? ca : cb;
  vec2 s = corner.x < 0.5 ? sa : sb;
  float reach = halfWidth + 1.0;
  s += vec2(-along.y, along.x) * corner.y * reach + along * (corner.x * 2.0 - 1.0) * min(halfWidth, 0.6);
  vSide = corner.y * reach;
  vHalf = halfWidth;
  return vec4(s / (0.5 * viewport) * c.w, c.z, c.w);
}`;

export const COVERAGE = `
in float vSide;
in float vHalf;
float coverage() { return clamp(vHalf + 0.5 - abs(vSide), 0.0, 1.0); }`;

/** Value noise, cheap and stable across GPUs. */
export const NOISE = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
