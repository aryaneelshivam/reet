import { useFrame } from '@react-three/fiber';
import { createContext, useContext, useMemo, useRef, type MutableRefObject } from 'react';
import { AdditiveBlending, DataTexture, RGBAFormat, SpriteMaterial } from 'three';

/**
 * Soft light halos. Built from a small generated texture (no canvas or image files), so the
 * same glow works on web and in expo-gl on phones, where there's no bloom post-processing.
 */
let texture: DataTexture | null = null;
export function glowTexture() {
  if (texture) return texture;
  const s = 64;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (x + 0.5) / s - 0.5, dy = (y + 0.5) / s - 0.5;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      const a = Math.pow(1 - d, 2.4);
      const i = (y * s + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  texture = new DataTexture(data, s, s, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

/** How bright the world's bioluminescence is right now (eases with the time of day). */
export const GlowLevel = createContext<MutableRefObject<number>>({ current: 1 });
export const useGlowLevel = () => useContext(GlowLevel);

const noRaycast = () => null;

/**
 * A camera-facing halo. `strength` scales with the world's glow level, so lights look gentle by
 * day and bloom at night. `pulse` adds a slow breathing flicker.
 */
export function Glow({ color, size = 0.5, strength = 1, pulse = 0, position = [0, 0, 0], always = false, boost }: { color: string; size?: number; strength?: number; pulse?: number; position?: [number, number, number]; always?: boolean; boost?: MutableRefObject<number> }) {
  const mat = useRef<SpriteMaterial>(null);
  const level = useGlowLevel();
  const phase = useMemo(() => Math.random() * 10, []);
  useFrame((s) => {
    if (!mat.current) return;
    const base = always ? 0.6 + level.current * 0.4 : 0.25 + level.current * 0.75;
    const p = 1 + Math.sin(s.clock.elapsedTime * 2.1 + phase) * pulse;
    mat.current.opacity = Math.min(1.4, base * strength * p * (1 + (boost?.current ?? 0)));
  });
  return (
    <sprite position={position} scale={[size, size, size]} raycast={noRaycast}>
      <spriteMaterial ref={mat} map={glowTexture()} color={color} transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
    </sprite>
  );
}
