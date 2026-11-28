import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Color, DirectionalLight, Fog, Group, HemisphereLight, Vector3 } from 'three';
import { FxProvider } from './Fx';
import { GlowLevel } from './Glow';
import { PALETTE, type TimeOfDay } from './palette';
import { Haze, Planet } from './Planet';
import { Flowers, Pebbles, PuffTree, Saucer, Shroom, Sprig, type PropKind } from './Props';
import { Celestial, ClayClouds, Fireflies, SkyOrb, Stars, WatercolourSky } from './Sky';
import { PLANET_R } from './util';

export type WorldTap = PropKind | 'pond' | 'ground';

export interface WorldHandle {
  /** Turn the planet by a horizontal drag distance in screen points. */
  spinBy: (dx: number) => void;
  /** Let go of a drag; vx is the release velocity in points per millisecond. */
  release: (vx: number) => void;
}

interface Props {
  tod: TimeOfDay;
  onCycleTime: () => void;
  onTap: (what: WorldTap) => void;
  /** Where the top of the planet (the character's spot) lands on screen, as a fraction of height. */
  onAnchor: (yFraction: number) => void;
}

const FOV = 30;
const CAMERA = { position: [0, 5, 19] as [number, number, number], fov: FOV };
/** The planet appears this many screen-widths wide, so it reads as a little world curving away. */
const PLANET_SCREEN_WIDTHS = 1.2;
const ELEVATION = (16 * Math.PI) / 180; // look down on it a little
/** Where the top of the planet (the character's feet) should sit, as a fraction of screen height. */
const TOP_AT = 0.6;
const DRAG_TO_RADIANS = 0.006;

type Spin = { angle: number; vel: number; dragging: boolean };

/**
 * The character's home: a handcrafted miniature planet in a soft, atmospheric sky.
 * Drag sideways to turn it; tap things on it. The top of the planet stays put (the character stands there).
 */
export const World = forwardRef<WorldHandle, Props>(function World({ tod, onCycleTime, onTap, onAnchor }, ref) {
  const spin = useRef<Spin>({ angle: 0, vel: 0, dragging: false });
  useImperativeHandle(ref, () => ({
    spinBy: (dx) => {
      spin.current.dragging = true;
      spin.current.angle += dx * DRAG_TO_RADIANS;
      spin.current.vel = dx * DRAG_TO_RADIANS * 60;
    },
    release: (vx) => {
      spin.current.dragging = false;
      spin.current.vel = vx * 1000 * DRAG_TO_RADIANS; // radians per second
    },
  }));

  // Web: a trackpad pinch over the world shouldn't zoom the whole page (it arrives as ctrl+wheel).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const block = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    const blockGesture = (e: Event) => e.preventDefault();
    document.addEventListener('wheel', block, { passive: false });
    document.addEventListener('gesturestart', blockGesture);
    return () => {
      document.removeEventListener('wheel', block);
      document.removeEventListener('gesturestart', blockGesture);
    };
  }, []);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Canvas shadows flat camera={CAMERA} dpr={[1, 2]} gl={{ antialias: true }} style={{ flex: 1 }}>
        <Scene tod={tod} spin={spin} onCycleTime={onCycleTime} onTap={onTap} onAnchor={onAnchor} />
      </Canvas>
    </View>
  );
});

function Scene({ tod, spin, onCycleTime, onTap, onAnchor }: Props & { spin: React.MutableRefObject<Spin> }) {
  const { camera, size, scene } = useThree();
  const planet = useRef<Group>(null);
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const glow = useRef(PALETTE[tod].glow);
  const tmp = useMemo(() => new Color(), []);

  // Frame the planet for this screen shape: far enough that it's a little world, never so close it fills the sky.
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const tanHalf = Math.tan(((FOV / 2) * Math.PI) / 180);
    const byWidth = PLANET_R / (PLANET_SCREEN_WIDTHS * tanHalf * aspect);
    const byHeight = (PLANET_R * 1.7) / tanHalf;
    const dist = Math.max(byWidth, byHeight);
    // aim a little above the top so the top lands at TOP_AT of the screen
    const lift = (dist * (TOP_AT - 0.5) * 2 * tanHalf) / Math.cos(ELEVATION);
    const target = new Vector3(0, lift, 0);
    camera.position.set(0, target.y + Math.sin(ELEVATION) * dist, Math.cos(ELEVATION) * dist);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const top = new Vector3(0, 0, 0).project(camera);
    onAnchor(1 - (top.y + 1) / 2);
    scene.fog = new Fog(PALETTE[tod].fog, dist - 1, dist + 14);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, scene, size.width, size.height]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const s = spin.current;
    if (!s.dragging) {
      s.angle += s.vel * dt;
      s.vel *= Math.pow(0.12, dt); // momentum that eases out
      s.angle += 0.035 * dt; // a slow, idle turn
    }
    if (planet.current) planet.current.rotation.y = s.angle;

    const p = PALETTE[tod];
    const k = Math.min(1, dt * 1.5);
    if (sun.current) {
      sun.current.color.lerp(tmp.set(p.light), k);
      sun.current.intensity += (p.lightIntensity - sun.current.intensity) * k;
      sun.current.position.lerp(new Vector3(...p.lightPos), k);
    }
    if (hemi.current) {
      hemi.current.color.lerp(tmp.set(p.hemiSky), k);
      hemi.current.groundColor.lerp(tmp.set(p.hemiGround), k);
      hemi.current.intensity += (p.hemiIntensity - hemi.current.intensity) * k;
    }
    glow.current += (p.glow - glow.current) * k;
    if (scene.fog instanceof Fog) scene.fog.color.lerp(tmp.set(p.fog), k);
  });

  const c = { onTap: (kind: PropKind) => onTap(kind) };

  return (
    <GlowLevel.Provider value={glow}>
      <FxProvider>
        <WatercolourSky tod={tod} />
        <Stars tod={tod} />
        <SkyOrb tod={tod} />
        <Celestial tod={tod} onTap={onCycleTime} />
        <ClayClouds tod={tod} />

        <hemisphereLight ref={hemi} args={[PALETTE[tod].hemiSky, PALETTE[tod].hemiGround, PALETTE[tod].hemiIntensity]} />
        <directionalLight
          ref={sun}
          position={PALETTE[tod].lightPos}
          intensity={PALETTE[tod].lightIntensity}
          color={PALETTE[tod].light}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-radius={6}
          shadow-camera-left={-4.5}
          shadow-camera-right={4.5}
          shadow-camera-top={4.5}
          shadow-camera-bottom={-4.5}
          shadow-bias={-0.0008}
        />

        <group position={[0, -PLANET_R, 0]}>
          <group ref={planet}>
            <Planet tod={tod} onTap={(kind) => onTap(kind)} />
            <Fireflies tod={tod} />

            {/* A sparse, hand-placed layout with plenty of calm space.
                lat = degrees from the top, lon = degrees round from the camera. */}
            <Saucer {...c} lat={40} lon={175} scale={1.15} yaw={0.5} />

            <PuffTree {...c} lat={36} lon={-72} scale={1.15} />
            <PuffTree {...c} lat={44} lon={78} scale={1.05} colors={['#f3c9b4', '#f8dccb']} />
            <PuffTree {...c} lat={52} lon={232} scale={1.2} colors={['#cfc4ea', '#e0d8f3']} />
            <PuffTree {...c} lat={50} lon={-148} colors={['#f2dfa8', '#f8ebc4']} />

            <Shroom {...c} lat={25} lon={32} />
            <Shroom {...c} lat={34} lon={262} cap="#f3c1a6" scale={0.85} />

            <Flowers {...c} lat={23} lon={-28} />
            <Flowers {...c} lat={42} lon={128} colors={['#ffffff', '#f7c6d0', '#fde3b0']} />

            <Pebbles {...c} lat={30} lon={105} />
            <Pebbles {...c} lat={56} lon={-30} scale={1.2} />

            <Sprig {...c} lat={27} lon={-112} />
            <Sprig {...c} lat={31} lon={306} color="#c3b6e3" bud="#fde3b0" />
          </group>
          <Haze tod={tod} />
        </group>
      </FxProvider>
    </GlowLevel.Provider>
  );
}
