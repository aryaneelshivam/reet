import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, Color, Float32BufferAttribute, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, SphereGeometry, Vector3 } from 'three';
import { useBurst } from './Fx';
import { PALETTE, type TimeOfDay } from './palette';
import { dirFor, fbm, PLANET_R, placeOnPlanet, rng, terrainHeight } from './util';

const POND = { lat: 50, lon: 8, r: 0.3 };
const pondDir = dirFor(POND.lat, POND.lon);

/** Base clay greens, with soft watercolour washes of peach and lavender bleeding into them. */
const SAGE = [new Color('#b4cf9f'), new Color('#a5c595'), new Color('#bfd8a8')];
const PEACH = new Color('#f2d5c0');
const LILAC = new Color('#d7cdea');
const SHORE = new Color('#efe3cf');
const PAD = new Color('#f7efe3');

/**
 * The planet: a smooth clay ball with gentle hills. Colour is painted per vertex and blended,
 * so neighbouring colours bleed into each other like a watercolour wash instead of facets.
 */
export function Planet({ onTap }: { tod: TimeOfDay; onTap: (kind: 'pond' | 'ground', at: Vector3) => void }) {
  const burst = useBurst();

  const geometry = useMemo(() => {
    const g = new SphereGeometry(PLANET_R, 128, 96); // indexed: smooth normals, soft clay shading
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const v = new Vector3();
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const pondT = (v.angleTo(pondDir) * PLANET_R) / POND.r;
      const dip = pondT < 1 ? 0.07 * (1 - pondT * pondT) : 0;
      const d = v.clone();
      v.multiplyScalar(PLANET_R + terrainHeight(d) - dip);
      pos.setXYZ(i, v.x, v.y, v.z);

      // watercolour: blend a base sage with slow, soft washes
      const n1 = fbm(d.x * 2.2 + 1, d.y * 2.2, d.z * 2.2);
      const n2 = fbm(d.x * 2.6 + 9, d.y * 2.6, d.z * 2.6);
      const n3 = fbm(d.x * 6, d.y * 6, d.z * 6);
      const k = n3 * SAGE.length;
      c.copy(SAGE[Math.floor(k) % SAGE.length]).lerp(SAGE[(Math.floor(k) + 1) % SAGE.length], k % 1);
      c.lerp(PEACH, Math.max(0, Math.min(1, (n1 - 0.55) * 3.2)) * 0.75);
      c.lerp(LILAC, Math.max(0, Math.min(1, (n2 - 0.58) * 3.2)) * 0.7);
      if (pondT < 1.5) c.lerp(SHORE, Math.max(0, 1 - Math.abs(pondT - 1.15) * 2.5));
      if (d.y > 0.97) c.lerp(PAD, Math.min(1, (d.y - 0.97) * 60));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);

  const tapGround = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return;
    e.stopPropagation();
    burst('flecks', e.point.clone().add(new Vector3(0, 0.04, 0)));
    onTap('ground', e.point);
  };

  return (
    <group>
      <mesh geometry={geometry} receiveShadow onClick={tapGround}>
        <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
      </mesh>
      <Pad />
      <Pond
        onTap={(at) => {
          burst('drops', at);
          onTap('pond', at);
        }}
      />
      <GrassTufts />
    </group>
  );
}

/** A soft cream cushion where the character stands. */
function Pad() {
  return (
    <mesh position={[0, PLANET_R - 0.015, 0]} scale={[1, 0.12, 1]} receiveShadow>
      <sphereGeometry args={[0.6, 48, 24]} />
      <meshStandardMaterial color="#f8efe2" roughness={1} />
    </mesh>
  );
}

/** A small pond with a soft sheen and one lily pad. */
function Pond({ onTap }: { onTap: (at: Vector3) => void }) {
  const { pos, quat } = useMemo(() => placeOnPlanet(POND.lat, POND.lon, 0.04), []);
  const water = useRef<Mesh>(null);
  useFrame((s) => {
    if (water.current) water.current.position.y = 0.012 + Math.sin(s.clock.elapsedTime * 1.2) * 0.002;
  });
  return (
    <group position={pos} quaternion={quat}>
      <mesh
        ref={water}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.012, 0]}
        onClick={(e) => {
          if (e.delta > 8) return;
          e.stopPropagation();
          onTap(e.point.clone());
        }}
      >
        <circleGeometry args={[POND.r, 40]} />
        <meshStandardMaterial color="#a9d3e6" roughness={0.25} metalness={0} transparent opacity={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0.6]} position={[0.08, 0.02, 0.04]} scale={[1, 1, 0.3]}>
        <circleGeometry args={[0.07, 24, 0.3, Math.PI * 1.8]} />
        <meshStandardMaterial color="#9cc38f" roughness={1} />
      </mesh>
      <mesh position={[0.1, 0.035, 0.03]}>
        <sphereGeometry args={[0.018, 12, 8]} />
        <meshStandardMaterial color="#f7c6d0" roughness={1} />
      </mesh>
    </group>
  );
}

/** A few soft clay grass clumps: three rounded blades each, scattered sparingly. */
function GrassTufts() {
  const mesh = useRef<InstancedMesh>(null);
  const blades = useMemo(() => {
    const r = rng(8);
    const out: { pos: Vector3; dir: Vector3; tilt: number; spin: number; s: number }[] = [];
    let tries = 0;
    while (out.length < 36 * 3 && tries++ < 4000) {
      const lat = 16 + r() * 80;
      const lon = r() * 360;
      const { pos, dir } = placeOnPlanet(lat, lon, 0.01);
      if (dir.angleTo(pondDir) * PLANET_R < POND.r + 0.15) continue;
      const s = 0.8 + r() * 0.5;
      for (let k = 0; k < 3; k++) out.push({ pos, dir, tilt: 0.35 * (k - 1), spin: r() * 6, s: s * (k === 1 ? 1.15 : 0.9) });
    }
    return out;
  }, []);
  useEffect(() => {
    const o = new Object3D();
    const up = new Vector3(0, 1, 0);
    blades.forEach((b, i) => {
      o.position.copy(b.pos);
      o.quaternion.setFromUnitVectors(up, b.dir);
      o.rotateY(b.spin);
      o.rotateZ(b.tilt);
      o.translateY(0.05 * b.s);
      o.scale.set(b.s, b.s, b.s);
      o.updateMatrix();
      mesh.current?.setMatrixAt(i, o.matrix);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  }, [blades]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, blades.length]} castShadow>
      <capsuleGeometry args={[0.014, 0.08, 4, 8]} />
      <meshStandardMaterial color="#93b985" roughness={1} />
    </instancedMesh>
  );
}

/** A very faint, soft haze at the planet's edge: like the soft edge of a watercolour wash. */
export function Haze({ tod }: { tod: TimeOfDay }) {
  const mat = useRef<MeshStandardMaterial>(null);
  const target = useMemo(() => new Color(), []);
  useFrame((_, dt) => {
    mat.current?.color.lerp(target.set(PALETTE[tod].fog), Math.min(1, dt * 1.5));
  });
  return (
    <mesh>
      <sphereGeometry args={[PLANET_R * 1.06, 64, 48]} />
      <meshStandardMaterial ref={mat} color={PALETTE[tod].fog} transparent opacity={0.12} side={BackSide} depthWrite={false} roughness={1} />
    </mesh>
  );
}
