import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PointsMaterial, ShaderMaterial } from 'three';
import { Glow } from './Glow';
import { PALETTE, type TimeOfDay } from './palette';
import { placeOnPlanet, rng } from './util';

const ease = (dt: number) => Math.min(1, dt * 1.5);
const noRaycast = () => null;

/**
 * A watercolour sky: a soft gradient with slow, blotchy pigment blooms, a touch of paper grain and
 * slightly darker edges where the paint pools. It runs up the screen, not by world height, because
 * the camera looks down on the planet.
 */
export function WatercolourSky({ tod }: { tod: TimeOfDay }) {
  const mat = useMemo(() => {
    const p = PALETTE[tod];
    return new ShaderMaterial({
      uniforms: {
        top: { value: new Color(p.skyTop) },
        bottom: { value: new Color(p.skyBottom) },
        washA: { value: new Color(p.washA) },
        washB: { value: new Color(p.washB) },
        wash: { value: p.wash },
        screen: { value: [1000, 1000] },
        time: { value: 0 },
      },
      vertexShader: `void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 washA; uniform vec3 washB; uniform float wash;
        uniform vec2 screen; uniform float time;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.55; for (int k = 0; k < 5; k++){ v += a * n(p); p *= 2.02; a *= 0.5; } return v; }
        void main(){
          vec2 uv = gl_FragCoord.xy / screen;
          vec2 q = vec2(uv.x * screen.x / screen.y, uv.y);
          // the base wash, with a wobbly edge between top and bottom colours
          float edge = uv.y + (fbm(q * 2.0 + time * 0.01) - 0.5) * 0.18;
          vec3 c = mix(bottom, top, smoothstep(0.35, 0.95, edge));
          // pigment blooms: soft blotches that pool darker at their rims
          float a = fbm(q * 1.6 + vec2(time * 0.006, 0.0));
          float b = fbm(q * 1.3 + vec2(3.7, time * 0.004));
          float bloomA = smoothstep(0.5, 0.7, a);
          float bloomB = smoothstep(0.52, 0.72, b);
          float rimA = smoothstep(0.5, 0.56, a) - smoothstep(0.56, 0.66, a);
          c = mix(c, washA, bloomA * wash * 0.55);
          c = mix(c, washB, bloomB * wash * 0.45);
          c *= 1.0 - rimA * wash * 0.06;
          // paper grain and a gentle vignette
          float grain = (h(gl_FragCoord.xy * 0.7) - 0.5) * 0.035 + (n(gl_FragCoord.xy * 0.08) - 0.5) * 0.03;
          vec2 v = uv - 0.5;
          float vig = 1.0 - dot(v, v) * 0.22;
          gl_FragColor = vec4((c + grain) * vig, 1.0); }`,
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tmp = useMemo(() => new Color(), []);
  useFrame((state, dt) => {
    const p = PALETTE[tod];
    const k = ease(dt);
    (mat.uniforms.top.value as Color).lerp(tmp.set(p.skyTop), k);
    (mat.uniforms.bottom.value as Color).lerp(tmp.set(p.skyBottom), k);
    (mat.uniforms.washA.value as Color).lerp(tmp.set(p.washA), k);
    (mat.uniforms.washB.value as Color).lerp(tmp.set(p.washB), k);
    mat.uniforms.wash.value += (p.wash - mat.uniforms.wash.value) * k;
    mat.uniforms.screen.value = [state.size.width * state.viewport.dpr, state.size.height * state.viewport.dpr];
    mat.uniforms.time.value = state.clock.elapsedTime;
  });
  return (
    <mesh material={mat} renderOrder={-2} raycast={noRaycast}>
      <sphereGeometry args={[80, 32, 16]} />
    </mesh>
  );
}

/** A sprinkle of soft stars after dusk. */
export function Stars({ tod }: { tod: TimeOfDay }) {
  const geometry = useMemo(() => {
    const r = rng(42);
    const pts: number[] = [];
    for (let i = 0; i < 90; i++) {
      const a = r() * Math.PI * 2;
      const y = 0.12 + r() * 0.85;
      const rad = Math.sqrt(1 - y * y);
      pts.push(Math.cos(a) * rad * 60, y * 60 - 4, Math.sin(a) * rad * 60 - 22);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  const mat = useRef<PointsMaterial>(null);
  useFrame((s, dt) => {
    if (!mat.current) return;
    const target = PALETTE[tod].stars * (0.85 + Math.sin(s.clock.elapsedTime * 1.3) * 0.15);
    mat.current.opacity += (target - mat.current.opacity) * ease(dt);
  });
  return (
    <points geometry={geometry} raycast={noRaycast}>
      <pointsMaterial ref={mat} color="#fffaf0" size={0.32} sizeAttenuation transparent opacity={0} depthWrite={false} fog={false} />
    </points>
  );
}

/** A soft sun by day and dusk, a pale moon at night. Tap it to move time along. */
export function Celestial({ tod, onTap }: { tod: TimeOfDay; onTap: () => void }) {
  const group = useRef<Group>(null);
  const body = useRef<MeshBasicMaterial>(null);
  const target = useMemo(() => new Color(), []);
  const POS: Record<TimeOfDay, [number, number, number]> = { day: [1.4, 4.3, -9], sunset: [2, 2.7, -9], night: [1.5, 4.2, -9] };
  const COLOUR: Record<TimeOfDay, string> = { day: '#fff3d6', sunset: '#ffcfae', night: '#f3f1ff' };
  useFrame((s, dt) => {
    const g = group.current;
    if (!g) return;
    const [x, y, z] = POS[tod];
    g.position.x += (x - g.position.x) * ease(dt);
    g.position.y += (y - g.position.y) * ease(dt);
    g.position.z = z;
    g.lookAt(s.camera.position);
    body.current?.color.lerp(target.set(COLOUR[tod]), ease(dt));
  });
  return (
    <group
      ref={group}
      position={POS[tod]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 8) return;
        e.stopPropagation();
        onTap();
      }}
    >
      <mesh>
        <circleGeometry args={[0.5, 48]} />
        <meshBasicMaterial ref={body} color={COLOUR[tod]} fog={false} />
      </mesh>
      <Glow color={COLOUR[tod]} size={2.4} strength={0.3} always />
    </group>
  );
}

/** One gentle pastel planet in the sky, with a soft painted band: a whimsical alien touch. */
export function SkyOrb({ tod }: { tod: TimeOfDay }) {
  const mat = useRef<MeshStandardMaterial>(null);
  const band = useRef<MeshStandardMaterial>(null);
  const target = useMemo(() => new Color(), []);
  useFrame((_, dt) => {
    mat.current?.color.lerp(target.set(PALETTE[tod].orb), ease(dt));
  });
  return (
    <group position={[-2, 3.85, -24]} rotation={[0, 0, 0.35]} scale={0.8}>
      <mesh raycast={noRaycast}>
        <sphereGeometry args={[1.25, 48, 32]} />
        <meshStandardMaterial ref={mat} color={PALETTE[tod].orb} roughness={1} fog={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2 - 0.25, 0, 0]} raycast={noRaycast}>
        <torusGeometry args={[1.85, 0.07, 12, 64]} />
        <meshStandardMaterial ref={band} color="#fff4ea" roughness={1} fog={false} />
      </mesh>
    </group>
  );
}

/** Three puffy clay clouds drifting slowly. */
export function ClayClouds({ tod }: { tod: TimeOfDay }) {
  const group = useRef<Group>(null);
  const clouds = useMemo(
    () => [
      { x: -2.2, y: 3.1, z: -6, s: 0.8, speed: 0.05 },
      { x: 2.6, y: 2.2, z: -7.5, s: 0.65, speed: 0.035 },
      { x: 6, y: 3.8, z: -10, s: 0.9, speed: 0.04 },
    ],
    [],
  );
  const mats = useRef<MeshStandardMaterial[]>([]);
  const target = useMemo(() => new Color(), []);
  useFrame((_, dt) => {
    group.current?.children.forEach((c, i) => {
      c.position.x += clouds[i].speed * dt;
      if (c.position.x > 9) c.position.x = -9;
    });
    target.set(PALETTE[tod].cloud);
    mats.current.forEach((m) => m.color.lerp(target, ease(dt)));
  });
  const puff = (x: number, y: number, r: number, key: number) => (
    <mesh key={key} position={[x, y, 0]} raycast={noRaycast}>
      <sphereGeometry args={[r, 32, 20]} />
      <meshStandardMaterial
        ref={(m) => {
          if (m && !mats.current.includes(m)) mats.current.push(m);
        }}
        color="#ffffff"
        emissive="#ffffff"
        emissiveIntensity={0.28}
        roughness={1}
      />
    </mesh>
  );
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {puff(0, 0, 0.42, 0)}
          {puff(0.42, -0.08, 0.3, 1)}
          {puff(-0.45, -0.1, 0.28, 2)}
          {puff(0.15, 0.22, 0.28, 3)}
        </group>
      ))}
    </group>
  );
}

/** A handful of fireflies over the grass after dark. They live on the planet, so they turn with it. */
export function Fireflies({ tod }: { tod: TimeOfDay }) {
  const mesh = useRef<InstancedMesh>(null);
  const flies = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 12 }, () => {
      const { pos, dir } = placeOnPlanet(18 + r() * 50, r() * 360, 0);
      return { base: pos.clone().addScaledVector(dir, 0.2 + r() * 0.35), dir, phase: r() * 10, speed: 0.5 + r() * 0.5 };
    });
  }, []);
  const o = useMemo(() => new Object3D(), []);
  const level = useRef(0);
  useFrame((s, dt) => {
    level.current += (PALETTE[tod].fireflies - level.current) * ease(dt);
    const t = s.clock.elapsedTime;
    flies.forEach((f, i) => {
      o.position.copy(f.base).addScaledVector(f.dir, Math.sin(t * f.speed + f.phase) * 0.08);
      o.position.x += Math.sin(t * 0.5 + f.phase) * 0.06;
      const blink = 0.55 + 0.45 * Math.sin(t * 1.8 + f.phase * 3);
      o.scale.setScalar(0.022 * level.current * blink);
      o.updateMatrix();
      mesh.current?.setMatrixAt(i, o.matrix);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, flies.length]} frustumCulled={false} raycast={noRaycast}>
      <sphereGeometry args={[1, 12, 8]} />
      <meshBasicMaterial color="#fff2b8" />
    </instancedMesh>
  );
}
