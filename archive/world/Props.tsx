import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import { CatmullRomCurve3, Group, LatheGeometry, MeshStandardMaterial, TubeGeometry, Vector2, Vector3 } from 'three';
import { useBurst, type BurstKind } from './Fx';
import { useGlowLevel } from './Glow';
import { placeOnPlanet, shared, useSpring } from './util';

export type PropKind = 'saucer' | 'tree' | 'shroom' | 'flowers' | 'pebbles' | 'sprig';

type Common = { lat: number; lon: number; scale?: number; yaw?: number; onTap: (kind: PropKind) => void };

/** Matte, chalky clay. */
const CLAY = { roughness: 1, metalness: 0 } as const;

/**
 * Stands its children upright on the planet. A tap gives a soft squish and a few pastel flecks;
 * otherwise things only breathe very slightly.
 */
function Placed({ lat, lon, scale = 1, yaw = 0, kind, burst, height = 0.5, squash = 1, onTap, children }: Common & { kind: PropKind; burst: BurstKind; height?: number; squash?: number; children: ReactNode }) {
  const { pos, quat } = useMemo(() => placeOnPlanet(lat, lon), [lat, lon]);
  const inner = useRef<Group>(null);
  const spring = useSpring(120, 9);
  const emit = useBurst();
  const phase = useMemo(() => Math.random() * 10, []);

  useFrame((s) => {
    const g = inner.current;
    if (!g) return;
    const x = spring.current.x;
    const breathe = Math.sin(s.clock.elapsedTime * 0.8 + phase) * 0.008;
    g.rotation.z = x * 0.12;
    g.scale.set(1 + x * 0.12 * squash - breathe, 1 - x * 0.18 * squash + breathe, 1 + x * 0.12 * squash - breathe);
  });

  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return; // a drag to spin the planet
    e.stopPropagation();
    spring.current.v += 5;
    const top = new Vector3(0, height, 0);
    inner.current?.localToWorld(top);
    emit(burst, top);
    onTap(kind);
  };

  return (
    <group position={pos} quaternion={quat} scale={scale}>
      <group rotation={[0, yaw, 0]}>
        <group ref={inner} onClick={tap}>
          {children}
        </group>
      </group>
    </group>
  );
}

/** The little alien's home: a round pastel saucer resting on stubby legs, with softly lit portholes. */
export function Saucer(p: Common) {
  const body = useMemo(
    () =>
      shared('clay-saucer', () =>
        new LatheGeometry(
          [
            [0.001, 0],
            [0.3, 0.02],
            [0.5, 0.08],
            [0.55, 0.13],
            [0.5, 0.18],
            [0.32, 0.22],
            [0.001, 0.23],
          ].map(([x, y]) => new Vector2(x, y)),
          48,
        ),
      ),
    [],
  );
  const lights = useRef<MeshStandardMaterial[]>([]);
  const level = useGlowLevel();
  useFrame(() => {
    lights.current.forEach((m) => (m.emissiveIntensity = 0.15 + level.current * 0.9));
  });
  return (
    <Placed {...p} kind="saucer" burst="puff" height={0.7} squash={0.5}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        return (
          <mesh key={i} castShadow position={[Math.cos(a) * 0.3, 0.09, Math.sin(a) * 0.3]}>
            <capsuleGeometry args={[0.035, 0.12, 6, 12]} />
            <meshStandardMaterial color="#e8dccb" {...CLAY} />
          </mesh>
        );
      })}
      <mesh geometry={body} castShadow receiveShadow position={[0, 0.17, 0]}>
        <meshStandardMaterial color="#bfe0d6" {...CLAY} />
      </mesh>
      <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.53, 0.035, 16, 48]} />
        <meshStandardMaterial color="#f6d7c6" {...CLAY} />
      </mesh>
      <mesh castShadow position={[0, 0.39, 0]}>
        <sphereGeometry args={[0.22, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#e9e3f6" roughness={0.6} transparent opacity={0.9} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.5, 0.315, Math.sin(a) * 0.5]}>
            <sphereGeometry args={[0.03, 14, 10]} />
            <meshStandardMaterial
              ref={(m) => {
                if (m && !lights.current.includes(m)) lights.current.push(m);
              }}
              color="#fff3c9"
              emissive="#ffd98a"
              emissiveIntensity={0.3}
              {...CLAY}
            />
          </mesh>
        );
      })}
      <mesh position={[0, 0.66, 0]}>
        <capsuleGeometry args={[0.01, 0.1, 4, 8]} />
        <meshStandardMaterial color="#e8dccb" {...CLAY} />
      </mesh>
      <mesh position={[0, 0.74, 0]}>
        <sphereGeometry args={[0.035, 16, 12]} />
        <meshStandardMaterial color="#f7b9c7" {...CLAY} />
      </mesh>
    </Placed>
  );
}

/** A puffy clay tree: a soft trunk and two or three round clouds of foliage. */
export function PuffTree(p: Common & { colors?: [string, string] }) {
  const [a, b] = p.colors ?? ['#a9d1a8', '#bfdcb3'];
  return (
    <Placed {...p} kind="tree" burst="flecks" height={0.95} squash={0.8}>
      <mesh castShadow position={[0, 0.25, 0]}>
        <capsuleGeometry args={[0.05, 0.4, 6, 12]} />
        <meshStandardMaterial color="#d9b99b" {...CLAY} />
      </mesh>
      <mesh castShadow position={[0, 0.66, 0]}>
        <sphereGeometry args={[0.28, 32, 24]} />
        <meshStandardMaterial color={a} {...CLAY} />
      </mesh>
      <mesh castShadow position={[0.16, 0.56, 0.06]}>
        <sphereGeometry args={[0.17, 28, 20]} />
        <meshStandardMaterial color={b} {...CLAY} />
      </mesh>
      <mesh castShadow position={[-0.14, 0.8, -0.02]}>
        <sphereGeometry args={[0.15, 28, 20]} />
        <meshStandardMaterial color={b} {...CLAY} />
      </mesh>
    </Placed>
  );
}

/** A round little clay mushroom with soft dots. */
export function Shroom(p: Common & { cap?: string }) {
  const cap = p.cap ?? '#f0a9a0';
  return (
    <Placed {...p} kind="shroom" burst="flecks" height={0.3} squash={1.4}>
      <mesh castShadow position={[0, 0.09, 0]}>
        <capsuleGeometry args={[0.045, 0.1, 6, 12]} />
        <meshStandardMaterial color="#f6ede0" {...CLAY} />
      </mesh>
      <mesh castShadow position={[0, 0.19, 0]} scale={[1, 0.62, 1]}>
        <sphereGeometry args={[0.14, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={cap} {...CLAY} />
      </mesh>
      {[
        [0.06, 0.255, 0.06],
        [-0.07, 0.24, 0.04],
        [0.01, 0.275, -0.05],
      ].map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} scale={[1, 0.5, 1]}>
          <sphereGeometry args={[0.022, 12, 8]} />
          <meshStandardMaterial color="#fff8ee" {...CLAY} />
        </mesh>
      ))}
    </Placed>
  );
}

/** Three tiny clay flowers. */
export function Flowers(p: Common & { colors?: string[] }) {
  const colors = p.colors ?? ['#f7c6d0', '#fde3b0', '#d9cdf2'];
  return (
    <Placed {...p} kind="flowers" burst="petals" height={0.22} squash={1}>
      {[
        [0, 0, 0.2],
        [0.08, 0.05, 0.15],
        [-0.07, -0.03, 0.17],
      ].map(([x, z, h], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]}>
            <capsuleGeometry args={[0.008, h, 4, 6]} />
            <meshStandardMaterial color="#9cc38f" {...CLAY} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => {
            const a = (k / 5) * Math.PI * 2;
            return (
              <mesh key={k} position={[Math.cos(a) * 0.026, h, Math.sin(a) * 0.026]} scale={[1, 0.6, 1]}>
                <sphereGeometry args={[0.022, 12, 8]} />
                <meshStandardMaterial color={colors[i % colors.length]} {...CLAY} />
              </mesh>
            );
          })}
          <mesh position={[0, h + 0.005, 0]}>
            <sphereGeometry args={[0.016, 12, 8]} />
            <meshStandardMaterial color="#f9e6a6" {...CLAY} />
          </mesh>
        </group>
      ))}
    </Placed>
  );
}

/** A few smooth river pebbles. */
export function Pebbles(p: Common) {
  return (
    <Placed {...p} kind="pebbles" burst="puff" height={0.12} squash={0.5}>
      {[
        [0, 0.035, 0, 0.08, '#d8d2e6'],
        [0.1, 0.025, 0.04, 0.055, '#e6ddd0'],
        [-0.08, 0.022, 0.05, 0.045, '#cfd9d3'],
      ].map(([x, y, z, r, c], i) => (
        <mesh key={i} castShadow position={[x as number, y as number, z as number]} scale={[1.25, 0.6, 1]}>
          <sphereGeometry args={[r as number, 24, 16]} />
          <meshStandardMaterial color={c as string} {...CLAY} />
        </mesh>
      ))}
    </Placed>
  );
}

/** A whimsical curly sprig with a soft round bud: the one strange plant on the little world. */
export function Sprig(p: Common & { color?: string; bud?: string }) {
  const color = p.color ?? '#a9cba0';
  const bud = p.bud ?? '#f6c3d1';
  const stem = useMemo(
    () =>
      shared('clay-sprig', () => {
        const pts: Vector3[] = [];
        for (let k = 0; k <= 14; k++) {
          const t = k / 14;
          const curl = Math.max(0, t - 0.55) / 0.45;
          const a = curl * Math.PI * 1.6;
          pts.push(new Vector3(Math.sin(a) * 0.08 * curl, t * 0.42 + Math.cos(a) * 0.02 * curl, 0));
        }
        return new TubeGeometry(new CatmullRomCurve3(pts), 48, 0.016, 10, false);
      }),
    [],
  );
  const budRef = useRef<Group>(null);
  useFrame((s) => {
    if (budRef.current) budRef.current.rotation.z = Math.sin(s.clock.elapsedTime * 0.9) * 0.05;
  });
  return (
    <Placed {...p} kind="sprig" burst="petals" height={0.45} squash={0.9}>
      <group ref={budRef}>
        <mesh castShadow geometry={stem}>
          <meshStandardMaterial color={color} {...CLAY} />
        </mesh>
        <mesh castShadow position={[0.075, 0.45, 0]}>
          <sphereGeometry args={[0.045, 24, 16]} />
          <meshStandardMaterial color={bud} {...CLAY} />
        </mesh>
        <mesh position={[-0.03, 0.18, 0]} rotation={[0, 0, 0.9]} scale={[1, 0.4, 0.6]}>
          <sphereGeometry args={[0.05, 20, 12]} />
          <meshStandardMaterial color={color} {...CLAY} />
        </mesh>
      </group>
    </Placed>
  );
}
