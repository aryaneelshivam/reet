import { useFrame } from '@react-three/fiber';
import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';
import { Color, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';

export type BurstKind = 'flecks' | 'petals' | 'drops' | 'puff';

type Particle = { alive: boolean; pos: Vector3; vel: Vector3; life: number; age: number; size: number; spin: number; gravity: number; drag: number };

const POOL = 80;

/** A few soft, pastel flecks: a gentle response, never fireworks. */
const KINDS: Record<BurstKind, { colors: string[]; count: number; speed: number; up: number; gravity: number; life: [number, number]; size: [number, number]; drag: number }> = {
  flecks: { colors: ['#f6d6dc', '#fff3d6', '#dcebd6', '#e3ddf3'], count: 7, speed: 0.4, up: 0.7, gravity: -0.5, life: [0.9, 1.3], size: [0.025, 0.04], drag: 1.8 },
  petals: { colors: ['#f7c9d3', '#fde7c4', '#ffffff'], count: 6, speed: 0.45, up: 0.8, gravity: -0.6, life: [1.1, 1.5], size: [0.03, 0.045], drag: 1.8 },
  drops: { colors: ['#bfe0ef', '#d9eef7'], count: 6, speed: 0.4, up: 1.1, gravity: -2.4, life: [0.6, 0.8], size: [0.025, 0.035], drag: 0.6 },
  puff: { colors: ['#ffffff', '#f6f1ec'], count: 5, speed: 0.2, up: 0.4, gravity: 0.1, life: [0.9, 1.2], size: [0.05, 0.08], drag: 1.2 },
};

type Emit = (kind: BurstKind, at: Vector3) => void;
const FxContext = createContext<Emit>(() => {});
export const useBurst = () => useContext(FxContext);

/** One pooled instanced mesh for every burst in the world (cheap on phones). */
export function FxProvider({ children }: { children: ReactNode }) {
  const mesh = useRef<InstancedMesh>(null);
  const particles = useMemo<Particle[]>(
    () => Array.from({ length: POOL }, () => ({ alive: false, pos: new Vector3(), vel: new Vector3(), life: 1, age: 0, size: 0.04, spin: 0, gravity: 0, drag: 1 })),
    [],
  );
  const next = useRef(0);
  const tmp = useMemo(() => ({ o: new Object3D(), m: new Matrix4(), c: new Color(), q: new Quaternion() }), []);

  const emit = useMemo<Emit>(
    () => (kind, at) => {
      const k = KINDS[kind];
      for (let i = 0; i < k.count; i++) {
        const p = particles[next.current];
        next.current = (next.current + 1) % POOL;
        const a = Math.random() * Math.PI * 2;
        const s = k.speed * (0.4 + Math.random() * 0.6);
        p.alive = true;
        p.pos.copy(at);
        p.vel.set(Math.cos(a) * s, k.up * (0.6 + Math.random() * 0.6), Math.sin(a) * s);
        p.life = k.life[0] + Math.random() * (k.life[1] - k.life[0]);
        p.age = 0;
        p.size = k.size[0] + Math.random() * (k.size[1] - k.size[0]);
        p.spin = (Math.random() - 0.5) * 8;
        p.gravity = k.gravity;
        p.drag = k.drag;
        const idx = particles.indexOf(p);
        mesh.current?.setColorAt(idx, tmp.c.set(k.colors[Math.floor(Math.random() * k.colors.length)]));
      }
      if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    },
    [particles, tmp],
  );

  useFrame((state, dtRaw) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(dtRaw, 1 / 20);
    const t = state.clock.elapsedTime;
    particles.forEach((p, i) => {
      if (!p.alive) {
        tmp.o.scale.setScalar(0);
      } else {
        p.age += dt;
        if (p.age > p.life) p.alive = false;
        p.vel.y += p.gravity * dt;
        p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
        p.pos.addScaledVector(p.vel, dt);
        p.pos.x += Math.sin(t * 3 + i) * 0.002; // a little flutter
        const fade = 1 - Math.pow(p.age / p.life, 2);
        tmp.o.position.copy(p.pos);
        tmp.o.rotation.set(p.spin * p.age, p.spin * p.age * 0.7, 0);
        tmp.o.scale.setScalar(Math.max(0, p.size * fade));
      }
      tmp.o.updateMatrix();
      m.setMatrixAt(i, tmp.o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <FxContext.Provider value={emit}>
      {children}
      <instancedMesh ref={mesh} args={[undefined, undefined, POOL]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial transparent opacity={0.9} />
      </instancedMesh>
    </FxContext.Provider>
  );
}
