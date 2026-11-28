import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Quaternion, Vector3 } from 'three';

/* ---------- deterministic randomness and noise ---------- */

export function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hash(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
const smooth = (t: number) => t * t * (3 - 2 * t);

/** 3D value noise in [0, 1]. */
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  );
}

export function fbm(x: number, y: number, z: number) {
  return noise3(x, y, z) * 0.6 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.1;
}

/* ---------- the planet ---------- */

export const PLANET_R = 3;

/** Unit direction for a spot on the planet: lat is degrees from the top (where the character stands), lon degrees round from the camera side. */
export function dirFor(lat: number, lon: number) {
  const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180;
  return new Vector3(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b));
}

/** Craters on the alien surface: [lat, lon, radius (radians), depth]. */
export const CRATERS: [number, number, number, number][] = [];
const craterDirs = CRATERS.map(([lat, lon, r, depth]) => ({ d: dirFor(lat, lon), r, depth }));

/** Gentle rolling hills and bowl-shaped craters with raised rims; flat on the landing pad at the top. */
export function terrainHeight(d: Vector3) {
  let h = (fbm(d.x * 1.8 + 5, d.y * 1.8, d.z * 1.8) - 0.5) * 0.16; // soft, rolling clay hills
  for (const c of craterDirs) {
    const t = d.angleTo(c.d) / c.r;
    if (t < 1.6) h += t < 1 ? -c.depth * (1 - t * t) : c.depth * 0.45 * Math.sin(((t - 1) / 0.6) * Math.PI);
  }
  const flat = Math.min(1, Math.max(0, (0.982 - d.y) / 0.05)); // 0 on the pad, 1 away from it
  return h * flat;
}

/** In a crater bowl? (for colouring) */
export function inCrater(d: Vector3) {
  return craterDirs.some((c) => d.angleTo(c.d) < c.r * 0.95);
}

/** Build a geometry once and share it between every copy of a prop (cheap on phones). */
const cache = new Map<string, unknown>();
export function shared<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

/** Position and rotation that stand an object upright on the planet surface (planet-local space). */
export function placeOnPlanet(lat: number, lon: number, sink = 0.02) {
  const d = dirFor(lat, lon);
  const pos = d.clone().multiplyScalar(PLANET_R + terrainHeight(d) - sink);
  const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d);
  return { pos, quat, dir: d };
}

/* ---------- a squashy spring for tap reactions ---------- */

export type Spring = { x: number; v: number };

/** A damped spring (x rests at 0). Kick it with `spring.current.v += n` and read `x` in your own useFrame. */
export function useSpring(stiffness = 170, damping = 8) {
  const s = useRef<Spring>({ x: 0, v: 0 });
  useFrame((_, dt) => {
    const step = Math.min(dt, 1 / 30);
    const a = -stiffness * s.current.x - damping * s.current.v;
    s.current.v += a * step;
    s.current.x += s.current.v * step;
  });
  return s;
}
