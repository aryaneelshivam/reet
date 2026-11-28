/**
 * The drawing for a People avatar, in a 240×240 box. Flat shapes, no outlines, and an
 * all-Indian wardrobe: kurta to lehenga, dupatta to dastar, jhumkas to mehendi.
 *
 * Layers (so Buddy.tsx can move each one without redrawing the rest):
 *   BackArt      long hair, buns, the dupatta and pagri falling behind: behind the body
 *   BodyArt      legs, footwear, the outfit, jewellery on the neck, the left arm   ArmArt the right arm
 *   HeadBase     ears, braids, head shape, beard     FaceArt eyes, brows, nose, mouth, marks, glasses
 *   HairFrontArt fringe and headwear
 * Loose parts (ponytail, braids, earrings, pagri tail, maang tikka, dupatta/pallu end) are also
 * drawn on their own so they can swing; `dynamic` leaves them out of the layer drawings.
 * HeadArt draws the head in one go (for still pictures).
 *
 * The head is drawn at "portrait" size (about 96 wide, neck at y 128) and shrunk onto the
 * body by HEAD_T, so the figure is about three heads tall while the face keeps its detail.
 */
import { memo, useId } from 'react';
import { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import { OUTFIT_INFO, shade, type Avatar, type BrowStyle, type EyeShape } from './avatar';
import { BEARD_ZONE, FACES } from './faces';

export const INK = '#3C3C3C';
const MOUTH = '#5E2129';
const TONGUE = '#FF8FA0';
const BLUSH = '#FF7A8A';
const GOLD = '#D9A21B';
const GOLD_DARK = '#A8770B';
const KUMKUM = '#C8102E';
const HENNA = '#B5532C';
const JASMINE = '#FFFDF4';

const BUILD_SCALE = { slim: 0.88, regular: 1, broad: 1.14 } as const;
const shoulderShift = (a: Avatar) => 27 * (BUILD_SCALE[a.build] - 1);

/** Pivot points the animations rotate/scale around (body viewBox units). */
export const PIVOT = { feet: { x: 120, y: 229 }, neck: { x: 120, y: 90 }, headTop: { x: 120, y: 24 } };
export const shoulderOf = (a: Avatar) => ({ x: 147 + shoulderShift(a), y: 104 });

export const HEAD_SCALE = 0.7;
export const HEAD_T = `translate(${PIVOT.neck.x} ${PIVOT.neck.y}) scale(${HEAD_SCALE}) translate(-120 -128)`;
/** Portrait (head) coordinates → body coordinates. */
export const toBody = (x: number, y: number) => ({ x: PIVOT.neck.x + (x - 120) * HEAD_SCALE, y: PIVOT.neck.y + (y - 128) * HEAD_SCALE });

/** A unique id per drawing, for clip paths (ids are document-wide on web). */
const useClipId = () => `c${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

type P2 = [number, number];
const lerp = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** a point along a quadratic curve */
const qpt = (t: number, p0: P2, p1: P2, p2: P2): P2 => lerp(lerp(p0, p1, t), lerp(p1, p2, t), t);

// ---------------------------------------------------------------- face state

export type Eyes = 'open' | 'wide' | 'closed' | 'happy' | 'wink' | 'stars' | 'hearts' | 'dizzy';
export type Lids = 'none' | 'sleepy' | 'sad' | 'squint';
export type Brows = 'normal' | 'raised' | 'high' | 'worried' | 'thinking' | 'flat';
export type Mouth = 'smile' | 'small' | 'grin' | 'love' | 'o' | 'frown' | 'wobble' | 'flat' | 'talk1' | 'talk2' | 'talk3' | 'yawn' | 'tongue' | 'smirk';

export interface Face {
  eyes: Eyes;
  lids: Lids;
  brows: Brows;
  mouth: Mouth;
  blush: boolean;
  /** pupil offset, about ±4 */
  gaze: { x: number; y: number };
  /** 0 = open, 1 = closed: the upper lid during a blink */
  blink: number;
  /** pupil size: >1 dilated (interest, love), <1 small (surprise) */
  pupil: number;
}

export const NEUTRAL_FACE: Face = { eyes: 'open', lids: 'none', brows: 'normal', mouth: 'smile', blush: false, gaze: { x: 0, y: 0 }, blink: 0, pupil: 1 };

/** head coverings that hide the hair */
const coversHair = (a: Avatar) => ['hijab', 'dastar', 'patka', 'pagri'].includes(a.headwear);
const earsShow = (a: Avatar) => !['hijab', 'dastar'].includes(a.headwear) && !['bob', 'long', 'wavy'].includes(a.hair);
const hasGajra = (a: Avatar) => (a.hairJewel === 'gajra' || a.hairJewel === 'both') && !coversHair(a) && a.hair !== 'bald';
const hasTikka = (a: Avatar) => (a.hairJewel === 'tikka' || a.hairJewel === 'both') && !coversHair(a);
const EAR_R = { small: 8.5, medium: 11, big: 13.5 } as const;

/**
 * Hair and headwear are drawn for a head 96 wide with its crown at y 30 (the square, round and
 * heart faces). FIT stretches them to each face's own width and crown, so nothing spills past the skull.
 */
const SKULL: Record<Avatar['face'], { half: number; top: number }> = {
  square: { half: 48, top: 30 },
  round: { half: 49, top: 30 },
  heart: { half: 48, top: 30 },
  oval: { half: 44, top: 28 },
  long: { half: 44, top: 26 },
  wide: { half: 52, top: 34 },
};
const fitOf = (a: Avatar) => ({ sx: SKULL[a.face].half / 48, dy: SKULL[a.face].top - 30 });
const fitT = (a: Avatar) => {
  const { sx, dy } = fitOf(a);
  return `translate(120 ${dy}) scale(${sx} 1) translate(-120 0)`;
};
/** a point on the hair or headwear, moved the way FIT moves it */
const fitPt = (a: Avatar, x: number, y: number) => {
  const { sx, dy } = fitOf(a);
  return { x: 120 + (x - 120) * sx, y: y + dy };
};
const hasBraids = (a: Avatar) => !coversHair(a) && (a.hair === 'braids' || a.hair === 'choti');

// ---------------------------------------------------------------- behind the body

/** Long hair, buns and the cloth that falls behind: dupatta, pagri tail, ponytail. */
export const BackArt = memo(function BackArt({ a, dynamic }: { a: Avatar; dynamic?: boolean }) {
  return (
    <G transform={HEAD_T}>
      <G transform={fitT(a)}>
        {coversHair(a) ? null : <BackHair a={a} />}
        {hasGajra(a) && a.hair === 'bun' ? <Gajra onBun /> : null}
        {a.headwear === 'dupatta' ? <Path d="M54 60 C54 20 88 10 120 10 C152 10 186 20 186 60 L192 168 Q120 182 48 168 Z" fill={shade(a.hatColor, -0.1)} /> : null}
      </G>
      {/* plaits, ponytail and the pagri's tail hang down the back, behind the shoulders */}
      {!dynamic && hasBraids(a) ? (
        <>
          {a.hair === 'braids' ? (
            <>
              <BraidShape a={a} side="l" part={1} />
              <BraidShape a={a} side="l" part={2} />
            </>
          ) : null}
          <BraidShape a={a} side="r" part={1} />
          <BraidShape a={a} side="r" part={2} />
        </>
      ) : null}
      {!dynamic && a.hair === 'ponytail' && !coversHair(a) ? <TailShape a={a} /> : null}
      {!dynamic && a.headwear === 'pagri' ? <PagriTailShape a={a} /> : null}
    </G>
  );
});

function BackHair({ a }: { a: Avatar }) {
  const c = a.hairColor;
  switch (a.hair) {
    case 'bob':
      return <Rect x={62} y={30} width={116} height={98} rx={42} fill={c} />;
    case 'long':
      return <Path d="M58 74 C58 28 88 18 120 18 C152 18 182 28 182 74 L184 152 Q184 162 174 162 L66 162 Q56 162 56 152 Z" fill={c} />;
    case 'wavy':
      return (
        <Path
          d="M58 74 C58 28 88 18 120 18 C152 18 182 28 182 74 C182 100 190 120 182 140 C176 156 166 146 160 156 C154 164 146 152 140 158 L100 158 C94 152 86 164 80 156 C74 146 64 156 58 140 C50 120 58 100 58 74 Z"
          fill={c}
        />
      );
    case 'puffs':
      return (
        <G fill={c}>
          <Circle cx={80} cy={32} r={22} />
          <Circle cx={160} cy={32} r={22} />
        </G>
      );
    case 'bun':
      return <Circle cx={120} cy={21} r={17} fill={c} />;
    default:
      return null;
  }
}

/** Jasmine buds: around a bun, or tucked above the right ear. */
function Gajra({ onBun }: { onBun?: boolean }) {
  const buds: P2[] = onBun
    ? Array.from({ length: 12 }, (_, i) => {
        const r = (i * 30 * Math.PI) / 180;
        return [120 + Math.cos(r) * 18.5, 22 + Math.sin(r) * 18.5];
      })
    : Array.from({ length: 6 }, (_, i) => {
        const r = ((-76 + i * 11) * Math.PI) / 180;
        return [120 + Math.cos(r) * 56, 80 + Math.sin(r) * 56];
      });
  return (
    <G>
      {buds.map(([x, y], i) => (
        <G key={i}>
          <Circle cx={x} cy={y} r={3.1} fill={JASMINE} />
          <Circle cx={x} cy={y} r={1} fill="#F2D16B" />
          {i % 2 ? <Circle cx={x + 2.6} cy={y + 2.2} r={1.1} fill="#4F8A3A" /> : null}
        </G>
      ))}
    </G>
  );
}

// ---------------------------------------------------------------- fabric

/** Bandhani dots or a block-printed motif, clipped to the garment by the caller. */
function PatternFill({ fabric, color }: { fabric: Avatar['fabric']; color: string }) {
  const n = parseInt(color.slice(1), 16);
  const light = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 200;
  if (fabric === 'bandhani') {
    let d = '';
    for (let y = 98, row = 0; y < 224; y += 6.5, row++)
      for (let x = 66 + (row % 2) * 3.25; x < 176; x += 6.5) d += `M${(x - 0.9).toFixed(2)} ${y} a0.9 0.9 0 1 0 1.8 0 a0.9 0.9 0 1 0 -1.8 0 `;
    return <Path d={d} fill={light ? shade(color, -0.45) : '#FFFFFF'} opacity={0.9} />;
  }
  if (fabric === 'block') {
    let d = '';
    for (let y = 102, row = 0; y < 224; y += 11, row++)
      for (let x = 68 + (row % 2) * 5.5; x < 176; x += 11)
        for (const [dx, dy] of [
          [1.5, 0],
          [-1.5, 0],
          [0, 1.5],
          [0, -1.5],
        ])
          d += `M${(x + dx - 0.85).toFixed(2)} ${y + dy} a0.85 0.85 0 1 0 1.7 0 a0.85 0.85 0 1 0 -1.7 0 `;
    return <Path d={d} fill={light ? shade(color, -0.4) : shade(color, 0.45)} opacity={0.75} />;
  }
  return null;
}

/** Tunic outline (kurta, kurti, kameez, sherwani…) from the shoulders to `hem`, flaring by `flare`. */
const tunic = (hem: number, flare: number) =>
  `M104 97 Q92 97 89 106 L${89 - flare} ${hem - 5} Q${89 - flare} ${hem} ${94 - flare} ${hem} L${146 + flare} ${hem} Q${151 + flare} ${hem} ${151 + flare} ${hem - 5} L151 106 Q148 97 136 97 Z`;
const CHOLI = 'M104 97 Q92 97 89 106 L90 125 Q90 128 93 128 L147 128 Q150 128 150 125 L151 106 Q148 97 136 97 Z';
const SAREE_SKIRT = 'M95 133 L145 133 L149 214 Q149 220 143 220 L97 220 Q91 220 91 214 Z';
const LEHENGA_SKIRT = 'M95 134 L145 134 L168 213 Q169 219 163 219 L77 219 Q71 219 72 213 Z';
const ANARKALI = 'M104 97 Q92 97 89 106 L91.5 132 L72 208 Q71 214 77 214 L163 214 Q169 214 168 208 L148.5 132 L151 106 Q148 97 136 97 Z';
/** the pallu (or a dupatta) across the chest, from the left shoulder to the right hip */
const ACROSS = 'M92 103 L105 97 L152 143 L151 157 Z';
const JACKET = 'M104 97 Q94 97 91 106 L92 146 Q92 151 97 151 L143 151 Q148 151 148 146 L149 106 Q146 97 136 97 Z';

/** One garment shape with its fabric pattern clipped inside it. */
function Cloth({ d, color, fabric, id, opacity = 1 }: { d: string | string[]; color: string; fabric: Avatar['fabric']; id: string; opacity?: number }) {
  const ds = Array.isArray(d) ? d : [d];
  return (
    <G opacity={opacity}>
      <Defs>
        <ClipPath id={id}>
          {ds.map((x) => (
            <Path key={x} d={x} />
          ))}
        </ClipPath>
      </Defs>
      {ds.map((x) => (
        <Path key={x} d={x} fill={color} />
      ))}
      <G clipPath={`url(#${id})`}>
        <PatternFill fabric={fabric} color={color} />
      </G>
    </G>
  );
}

const bandCollar = (c: string, zari: boolean) => <Path d="M106.5 97.5 Q120 102 133.5 97.5 L133.5 101 Q120 105.5 106.5 101 Z" fill={zari ? GOLD : shade(c, -0.12)} />;
const roundNeck = (c: string, edge: string) => (
  <G>
    <Path d="M107 97.5 Q120 110 133 97.5" stroke={shade(c, -0.22)} strokeWidth={2.2} fill="none" strokeLinecap="round" />
    {[0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88].map((t) => {
      const p = qpt(t, [103, 101], [120, 121], [137, 101]);
      return <Circle key={t} cx={p[0]} cy={p[1]} r={0.95} fill={edge} />;
    })}
  </G>
);

/** A kurta-like tunic: side slits that show what's underneath, and its neckline. */
function Tunic({ a, id, hem, flare, slit, neck }: { a: Avatar; id: string; hem: number; flare: number; slit: number; neck: 'band' | 'round' }) {
  const c = a.outfitColor;
  const zari = a.fabric === 'zari';
  const edge = zari ? GOLD : shade(c, -0.2);
  return (
    <G>
      <Cloth d={tunic(hem, flare)} color={c} fabric={a.fabric} id={id} />
      <Path d={`M${91 - flare} ${hem} L${94} ${slit} L${97.5} ${hem} Z M${149 + flare} ${hem} L${146} ${slit} L${142.5} ${hem} Z`} fill={a.pants} />
      {zari ? <Path d={`M${88 - flare} ${hem - 3} L${152 + flare} ${hem - 3}`} stroke={GOLD} strokeWidth={3} /> : null}
      {neck === 'band' ? (
        <G>
          {bandCollar(c, zari)}
          <Path d="M120 102.5 L120 128" stroke={edge} strokeWidth={1.8} />
          {[109, 116, 123].map((y) => (
            <Circle key={y} cx={121.8} cy={y} r={1.2} fill={zari ? GOLD_DARK : shade(c, -0.35)} />
          ))}
        </G>
      ) : (
        roundNeck(c, edge)
      )}
    </G>
  );
}

/** The whole outfit, from the shoulders down (legs and feet are drawn first, underneath). */
function Garment({ a }: { a: Avatar }) {
  const id = useClipId();
  const c = a.outfitColor;
  const zari = a.fabric === 'zari';
  const border = zari ? GOLD : a.accent;
  switch (a.outfit) {
    case 'kurta':
      return <Tunic a={a} id={id} hem={197} flare={3} slit={172} neck="band" />;
    case 'kurti':
      return <Tunic a={a} id={id} hem={182} flare={3.5} slit={166} neck="round" />;
    case 'salwar':
      return (
        <G>
          <Tunic a={a} id={id} hem={196} flare={3} slit={170} neck="round" />
          {/* the dupatta, worn across both shoulders */}
          <Path d="M89 103 Q120 135 151 103 L151 111 Q120 145 89 111 Z" fill={a.accent} opacity={0.94} />
          <Path d="M89 103 Q120 135 151 103 M89 111 Q120 145 151 111" stroke={zari ? GOLD : shade(a.accent, -0.2)} strokeWidth={1.4} fill="none" />
        </G>
      );
    case 'nehru':
      return (
        <G>
          <Tunic a={a} id={id} hem={197} flare={3} slit={172} neck="band" />
          <Path d={JACKET} fill={a.accent} />
          <Path d="M107 97.5 Q120 101.5 133 97.5 L133 101.5 Q120 105.5 107 101.5 Z" fill={shade(a.accent, -0.15)} />
          <Path d="M120 103 L120 151 M99 116 L108 115 M98 139 L107 139 M133 139 L142 139" stroke={shade(a.accent, -0.28)} strokeWidth={1.5} strokeLinecap="round" />
          {[109, 118, 127, 136, 145].map((y) => (
            <Circle key={y} cx={122.2} cy={y} r={1.3} fill={GOLD} />
          ))}
        </G>
      );
    case 'dhoti':
      return (
        <G>
          <Tunic a={a} id={id} hem={176} flare={2} slit={160} neck="band" />
          {/* the angavastram over the left shoulder */}
          <Path d="M90 102 L104 96 L107 103 L93 110 Z" fill={a.accent} />
          <Path d="M90.5 103.5 L104.5 97.5" stroke={zari ? GOLD : shade(a.accent, -0.2)} strokeWidth={1.4} />
        </G>
      );
    case 'sherwani':
      return (
        <G>
          <Cloth d={tunic(200, 1)} color={c} fabric={a.fabric} id={id} />
          {bandCollar(c, zari)}
          <Path d="M120 103 L120 200" stroke={shade(c, -0.22)} strokeWidth={1.6} />
          {zari ? <Path d="M117.2 103 L117.2 200 M122.8 103 L122.8 200 M89 197 L151 197" stroke={GOLD} strokeWidth={1.4} /> : null}
          {[110, 123, 136, 149, 162, 175, 188].map((y) => (
            <Circle key={y} cx={120} cy={y} r={1.7} fill={GOLD} stroke={GOLD_DARK} strokeWidth={0.5} />
          ))}
          <Path d="M99 112 L108 112 L103.5 106.5 Z" fill={a.accent} />
          <Path d="M98 112.5 L109 112.5" stroke={shade(c, -0.25)} strokeWidth={1.6} strokeLinecap="round" />
        </G>
      );
    case 'anarkali':
      return (
        <G>
          <Cloth d={ANARKALI} color={c} fabric={a.fabric} id={id} />
          {roundNeck(c, zari ? GOLD : shade(c, -0.2))}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <Path key={i} d={`M${96 + i * 8} 134 L${75 + i * 15} 211`} stroke={shade(c, -0.13)} strokeWidth={1.1} />
          ))}
          <Path d="M91.5 132 L148.5 132" stroke={border} strokeWidth={3} />
          <Path d="M73 208 L167 208" stroke={border} strokeWidth={5} />
        </G>
      );
    case 'saree':
      return (
        <G>
          <Path d={CHOLI} fill={a.accent} />
          <Path d="M107 97.5 Q120 106 133 97.5" stroke={shade(a.accent, -0.25)} strokeWidth={2} fill="none" strokeLinecap="round" />
          <Rect x={95} y={125} width={50} height={11} fill={a.skin} />
          <Cloth d={[SAREE_SKIRT, ACROSS]} color={c} fabric={a.fabric} id={id} />
          {[113, 116.5, 120, 123.5, 127].map((x) => (
            <Path key={x} d={`M${x} 140 L${x + (x - 120) * 0.25} 213`} stroke={shade(c, -0.16)} strokeWidth={1.1} />
          ))}
          <Path d="M91.5 215.5 L148.5 215.5" stroke={border} strokeWidth={6.5} />
          <Path d="M92.5 103.5 L150.5 156 M105.5 97.5 L152 143" stroke={border} strokeWidth={2.6} />
        </G>
      );
    case 'lehenga':
      return (
        <G>
          <Path d={CHOLI} fill={a.accent} />
          <Path d="M107 97.5 Q120 106 133 97.5" stroke={shade(a.accent, -0.25)} strokeWidth={2} fill="none" strokeLinecap="round" />
          <Rect x={95} y={124} width={50} height={13} fill={a.skin} />
          <Cloth d={LEHENGA_SKIRT} color={c} fabric={a.fabric} id={id} />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <Path key={i} d={`M${100 + i * 6.67} 137 L${80 + i * 13.3} 206`} stroke={shade(c, -0.14)} strokeWidth={1.1} />
          ))}
          <Path d="M73.5 211 L166.5 211" stroke={border} strokeWidth={9} />
          {Array.from({ length: 11 }, (_, i) => (
            <Circle key={i} cx={78 + i * 8.4} cy={201.5} r={1.1} fill={zari ? GOLD : shade(c, 0.5)} />
          ))}
          {/* a sheer dupatta across the chest */}
          <Path d={ACROSS} fill={a.accent} opacity={0.82} />
          <Path d="M92.5 103.5 L150.5 156 M105.5 97.5 L152 143" stroke={zari ? GOLD : shade(a.accent, -0.2)} strokeWidth={2} />
        </G>
      );
  }
}

/** Churidar (gathered at the ankle), salwar (baggy, cuffed) or dhoti (draped, pleated). */
function Legs({ a }: { a: Avatar }) {
  const kind = OUTFIT_INFO[a.outfit].legs;
  const c = a.pants;
  const fold = shade(c, -0.16);
  if (kind === 'churidar')
    return (
      <G>
        <Rect x={99} y={154} width={19} height={67} rx={7} fill={c} />
        <Rect x={122} y={154} width={19} height={67} rx={7} fill={c} />
        {[205, 209, 213].map((y) => (
          <Path key={y} d={`M100.5 ${y} q8.5 2.2 16 0 M123.5 ${y} q8.5 2.2 16 0`} stroke={fold} strokeWidth={1.2} fill="none" strokeLinecap="round" />
        ))}
      </G>
    );
  if (kind === 'salwar') {
    const leg = (m: (x: number) => number) => `M${m(95)} 154 L${m(120)} 154 L${m(121)} 196 Q${m(120.5)} 207 ${m(117)} 211 L${m(101)} 211 Q${m(95.5)} 207 ${m(94.5)} 196 Z`;
    const id = (x: number) => x;
    const mir = (x: number) => 240 - x;
    return (
      <G>
        <Path d={leg(id)} fill={c} />
        <Path d={leg(mir)} fill={c} />
        <Rect x={100.5} y={209} width={17} height={11} rx={3} fill={shade(c, -0.06)} />
        <Rect x={122.5} y={209} width={17} height={11} rx={3} fill={shade(c, -0.06)} />
        <Path d="M100 172 q4 6 0 13 M115 167 q-4 8 0 15 M140 172 q-4 6 0 13 M125 167 q4 8 0 15" stroke={fold} strokeWidth={1.2} fill="none" strokeLinecap="round" />
      </G>
    );
  }
  if (kind === 'dhoti')
    return (
      <G>
        <Rect x={101} y={200} width={15} height={21} rx={6} fill={a.skin} />
        <Rect x={124} y={200} width={15} height={21} rx={6} fill={a.skin} />
        <Path d="M90 150 L150 150 L154 206 Q153 214 146 214 L126 214 Q123 196 120 178 Q117 196 114 214 L94 214 Q87 214 86 206 Z" fill={c} />
        <Path d="M116 152 L114 178 M120 152 L120 176 M124 152 L126 178 M96 168 q5 10 2 24 M144 168 q-5 10 -2 24" stroke={fold} strokeWidth={1.2} fill="none" strokeLinecap="round" />
        <Path d="M94 212.6 L114 212.6 M126 212.6 L146 212.6" stroke={fold} strokeWidth={1.3} />
      </G>
    );
  return null;
}

/** Juttis (closed, embroidered, toes curling out) or Kolhapuris (open sandals). */
function Feet({ a }: { a: Avatar }) {
  const c = a.shoes;
  const stitch = c.toUpperCase() === GOLD ? KUMKUM : GOLD;
  const foot = (side: 'l' | 'r') => {
    const m = (x: number) => (side === 'l' ? x : 240 - x);
    const lo = (x0: number, x1: number) => Math.min(m(x0), m(x1));
    if (a.footwear === 'kolhapuri')
      return (
        <G key={side}>
          <Rect x={lo(96, 118)} y={216} width={22} height={11.5} rx={5} fill={a.skin} />
          <Rect x={lo(93.5, 120)} y={225.5} width={26.5} height={4.2} rx={2} fill={shade(c, -0.15)} />
          <Rect x={lo(96, 118)} y={219.5} width={22} height={3.2} rx={1.5} fill={c} />
          <Circle cx={m(115)} cy={224.5} r={1.7} stroke={c} strokeWidth={1.2} fill="none" />
        </G>
      );
    return (
      <G key={side}>
        <Path d={`M${m(119)} 218 L${m(119)} 227 Q${m(119)} 229 ${m(116.5)} 229 L${m(97)} 229 Q${m(91)} 229 ${m(88.5)} 224.5 Q${m(88)} 220.5 ${m(91.2)} 222.4 Q${m(93.5)} 219 ${m(99)} 218 Z`} fill={c} />
        {[103, 107.5, 112].map((x) => (
          <Circle key={x} cx={m(x)} cy={221.6} r={0.95} fill={stitch} />
        ))}
        <Path d={`M${m(93)} 228.4 L${m(118)} 228.4`} stroke={shade(c, -0.28)} strokeWidth={1.3} />
      </G>
    );
  };
  return (
    <G>
      {foot('l')}
      {foot('r')}
    </G>
  );
}

/** A gold chain with a pendant, a jewelled choker, or a bead mala. */
function Necklace({ a }: { a: Avatar }) {
  switch (a.necklace) {
    case 'chain':
      return (
        <G>
          <Path d="M112.5 99.5 Q120 114 127.5 99.5" stroke={GOLD} strokeWidth={1.3} fill="none" />
          <Circle cx={120} cy={113} r={2.1} fill={GOLD} />
          <Circle cx={120} cy={113} r={0.9} fill={KUMKUM} />
        </G>
      );
    case 'choker':
      return (
        <G>
          <Path d="M111 99 Q120 106.5 129 99" stroke={GOLD} strokeWidth={4.2} fill="none" strokeLinecap="round" />
          {[0.2, 0.35, 0.5, 0.65, 0.8].map((t, i) => {
            const p = qpt(t, [111, 99], [120, 106.5], [129, 99]);
            return <Circle key={t} cx={p[0]} cy={p[1] + 0.3} r={1} fill={i % 2 ? '#1F9E5B' : KUMKUM} />;
          })}
        </G>
      );
    case 'mala':
      return (
        <G>
          {Array.from({ length: 13 }, (_, i) => {
            const p = qpt(0.05 + i * 0.075, [111, 99], [120, 128], [129, 99]);
            return <Circle key={i} cx={p[0]} cy={p[1]} r={i === 6 ? 2 : 1.45} fill="#7A4A2A" />;
          })}
          <Path d="M120 115.5 L120 120.5" stroke={KUMKUM} strokeWidth={1.4} strokeLinecap="round" />
        </G>
      );
    default:
      return null;
  }
}

// ---------------------------------------------------------------- arms

/** One arm: sleeve (long, three-quarter or short) in the outfit's colour, bangles, a hand (with mehendi). */
function Arm({ a, side }: { a: Avatar; side: 'l' | 'r' }) {
  const info = OUTFIT_INFO[a.outfit];
  const shift = shoulderShift(a) * (side === 'l' ? -1 : 1);
  const m = (x: number) => (side === 'l' ? x : 240 - x);
  const p0: P2 = [m(93), 104];
  const p1: P2 = [m(85), 132];
  const p2: P2 = [m(88), 162];
  const reach = info.sleeves === 'long' ? 1 : info.sleeves === 'threeQuarter' ? 0.66 : 0.32;
  const upTo = (t: number) => {
    const c = lerp(p0, p1, t);
    const e = qpt(t, p0, p1, p2);
    return `M${p0[0]} ${p0[1]} Q${c[0]} ${c[1]} ${e[0]} ${e[1]}`;
  };
  const sleeve = shade(info.sleeveColor === 'accent' ? a.accent : a.outfitColor, -0.07);
  const cuff = a.fabric === 'zari' || a.outfit === 'sherwani';
  const hand: P2 = [m(88.5), 168];
  const at = (t: number) => qpt(t, p0, p1, p2);
  const bangles: { t: number; color: string; w?: number }[] =
    a.bangles === 'glass'
      ? [
          { t: 0.86, color: '#D81B60' },
          { t: 0.9, color: '#1F9E5B' },
          { t: 0.94, color: GOLD },
          { t: 0.98, color: '#D81B60' },
        ]
      : a.bangles === 'gold'
        ? [
            { t: 0.9, color: GOLD },
            { t: 0.95, color: GOLD_DARK },
            { t: 0.99, color: GOLD },
          ]
        : a.bangles === 'kada'
          ? [{ t: 0.95, color: '#9AA3A8', w: 2.8 }]
          : [];
  return (
    <G transform={`translate(${shift} 0)`}>
      {reach < 1 ? <Path d={upTo(1)} stroke={a.skin} strokeWidth={11} strokeLinecap="round" fill="none" /> : null}
      <Path d={upTo(reach)} stroke={sleeve} strokeWidth={reach < 1 ? 13.5 : 12.5} strokeLinecap="round" fill="none" />
      {cuff ? <Path d={`M${at(reach - 0.07)[0]} ${at(reach - 0.07)[1]} L${at(reach - 0.015)[0]} ${at(reach - 0.015)[1]}`} stroke={GOLD} strokeWidth={reach < 1 ? 13.5 : 12.5} /> : null}
      {bangles.map((b) => {
        const p = at(b.t);
        return <Ellipse key={b.t} cx={p[0]} cy={p[1]} rx={7.2} ry={b.w ? 2.4 : 1.9} fill="none" stroke={b.color} strokeWidth={b.w ?? 1.7} />;
      })}
      <Circle cx={hand[0]} cy={hand[1]} r={7} fill={a.skin} />
      {a.mehendi ? (
        <G fill={HENNA}>
          <Circle cx={hand[0]} cy={hand[1] + 0.5} r={1.8} />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const r = (deg * Math.PI) / 180;
            return <Circle key={deg} cx={hand[0] + Math.cos(r) * 3.8} cy={hand[1] + 0.5 + Math.sin(r) * 3.8} r={0.65} />;
          })}
        </G>
      ) : (
        <Path d={`M${hand[0] - 3} ${hand[1] + 2.5} q3 2 6 0`} stroke={shade(a.skin, -0.2)} strokeWidth={1.3} strokeLinecap="round" fill="none" />
      )}
    </G>
  );
}

/** The right arm, on its own layer so it can wave and gesture. */
export const ArmArt = memo(function ArmArt({ a }: { a: Avatar }) {
  return <Arm a={a} side="r" />;
});

export const Shadow = memo(function Shadow({ a }: { a: Avatar }) {
  const wide = a.outfit === 'lehenga' || a.outfit === 'anarkali';
  return <Ellipse cx={120} cy={230} rx={(wide ? 48 : 38) * BUILD_SCALE[a.build]} ry={5} fill="#000" opacity={0.08} />;
});

/** Legs, footwear, the outfit, jewellery at the neck and the left arm. Redrawn only when the avatar changes. */
export const BodyArt = memo(function BodyArt({ a, dynamic }: { a: Avatar; dynamic?: boolean }) {
  const s = BUILD_SCALE[a.build];
  return (
    <G>
      <G transform={`translate(120 0) scale(${s} 1) translate(-120 0)`}>
        <Rect x={112.5} y={84} width={15} height={17} rx={5} fill={shade(a.skin, -0.14)} />
        <Legs a={a} />
        <Feet a={a} />
        <Garment a={a} />
        <Necklace a={a} />
      </G>
      <Arm a={a} side="l" />
      {!dynamic ? <ClothTailShape a={a} /> : null}
    </G>
  );
});

// ---------------------------------------------------------------- head base

/** Ears, braids, the head itself, stud earrings and beards. Moves with the head but doesn't "turn". */
export const HeadBase = memo(function HeadBase({ a, dynamic }: { a: Avatar; dynamic?: boolean }) {
  const id = useClipId();
  const geo = FACES[a.face];
  const skinDark = shade(a.skin, -0.14);
  const showEars = earsShow(a);
  const r = EAR_R[a.ears];
  const earL = 120 - geo.earX;
  const earR = 120 + geo.earX;
  const beard = a.facialHair === 'beard' || a.facialHair === 'full' || a.facialHair === 'stubble';
  // a beard follows the jaw: barely wider than the face, a little longer below the chin
  const beardScale = a.facialHair === 'full' ? [1.05, 1.17] : a.facialHair === 'beard' ? [1.03, 1.07] : [1.01, 1.02];
  return (
    <G transform={HEAD_T}>
      <Defs>
        <ClipPath id={`${id}b`}>
          <Path d={BEARD_ZONE} />
        </ClipPath>
      </Defs>
      {a.headwear === 'hijab' && !dynamic ? <DrapeShape a={a} /> : null}
      {showEars ? (
        <G>
          <Circle cx={earL} cy={84} r={r} fill={a.skin} />
          <Circle cx={earR} cy={84} r={r} fill={a.skin} />
          <Circle cx={earL - r * 0.42} cy={84} r={r * 0.42} fill={skinDark} />
          <Circle cx={earR + r * 0.42} cy={84} r={r * 0.42} fill={skinDark} />
        </G>
      ) : null}
      <Path d={geo.path} fill={a.skin} />
      {showEars && a.earrings === 'studs' ? (
        <G fill={GOLD}>
          <Circle cx={earL - r * 0.35} cy={84 + r + 2} r={3.6} />
          <Circle cx={earR + r * 0.35} cy={84 + r + 2} r={3.6} />
        </G>
      ) : null}
      {showEars && !dynamic ? (
        <>
          <EarringShape a={a} side="l" />
          <EarringShape a={a} side="r" />
        </>
      ) : null}
      {beard ? (
        <G clipPath={`url(#${id}b)`} opacity={a.facialHair === 'stubble' ? 0.28 : 1}>
          <Path d={geo.path} fill={a.facialHair === 'stubble' ? shade(a.hairColor, 0.1) : a.hairColor} transform={`translate(120 66) scale(${beardScale[0]} ${beardScale[1]}) translate(-120 -66)`} />
        </G>
      ) : null}
      {a.facialHair === 'goatee' ? <Path d="M108 121 Q120 117 132 121 Q130 133 120 134 Q110 133 108 121 Z" fill={a.hairColor} transform={`translate(0 ${(geo.jawY - 126) * 0.7})`} /> : null}
    </G>
  );
});

// ---------------------------------------------------------------- loose parts
// These swing on their own (see the physics in Buddy.tsx). Each is drawn in portrait
// coordinates (body coordinates for the dupatta/pallu end) and also used in still pictures.

/** where an earring hangs from */
const earAttach = (a: Avatar, side: 'l' | 'r') => {
  const r = EAR_R[a.ears];
  const x = FACES[a.face].earX + r * 0.35;
  return { x: side === 'l' ? 120 - x : 120 + x, y: 84 + r + 2 };
};

export function TailShape({ a }: { a: Avatar }) {
  return (
    <G transform={fitT(a)}>
      <Path d="M146 34 C172 28 186 52 180 80 C175 104 180 122 188 138 C168 134 158 116 160 92 C162 70 158 52 140 44 Z" fill={a.hairColor} />
      <Ellipse cx={150} cy={38} rx={7} ry={5} fill="#FF6F91" transform="rotate(-25 150 38)" />
    </G>
  );
}

/** where a plait starts (left side; the right one mirrors it) */
const BRAID_X = 84;
const BRAID_Y = 96;

/** A plait in two linked pieces (1 = top, 2 = bottom with its tassel), so it bends like a rope. */
export function BraidShape({ a, side, part }: { a: Avatar; side: 'l' | 'r'; part: 1 | 2 }) {
  const X = (x: number) => (side === 'r' ? 240 - x : x);
  const seam = shade(a.hairColor, -0.22);
  const range = part === 1 ? [0, 1, 2, 3] : [4, 5, 6];
  // starts behind the ear, inside the head's outline, and falls down the back past the shoulder
  return (
    <G transform={fitT(a)}>
      {range.map((i) => (
        <Ellipse key={i} cx={X(BRAID_X - i * 2.2)} cy={BRAID_Y + i * 12} rx={8} ry={7.4} fill={a.hairColor} stroke={seam} strokeWidth={1.2} />
      ))}
      {part === 2 ? (
        <>
          <Rect x={X(side === 'r' ? BRAID_X - 6 : BRAID_X - 20)} y={BRAID_Y + 80} width={14} height={4.5} rx={2} fill={KUMKUM} />
          <Path d={`M${X(BRAID_X - 19)} ${BRAID_Y + 84} Q${X(BRAID_X - 13)} ${BRAID_Y + 100} ${X(BRAID_X - 7)} ${BRAID_Y + 84} Z`} fill={a.hairColor} />
        </>
      ) : null}
    </G>
  );
}

/** the hijab's drape over the neck and shoulders */
export function DrapeShape({ a }: { a: Avatar }) {
  return <Path d="M72 118 Q120 150 168 118 L178 162 Q120 180 62 162 Z" fill={shade(a.hatColor, -0.1)} />;
}

/** Hoops, jhumkas (little gold bells) or chandbalis (crescent moons). Studs are drawn on the head. */
export function EarringShape({ a, side }: { a: Avatar; side: 'l' | 'r' }) {
  const p = earAttach(a, side);
  switch (a.earrings) {
    case 'hoops':
      return <Circle cx={p.x} cy={p.y + 4} r={5.5} stroke={GOLD} strokeWidth={2.6} fill="none" />;
    case 'jhumka':
      return (
        <G>
          <Circle cx={p.x} cy={p.y} r={2.4} fill={GOLD} />
          <Path d={`M${p.x} ${p.y + 2} L${p.x} ${p.y + 4.5}`} stroke={GOLD} strokeWidth={1.2} />
          <Path d={`M${p.x - 5.5} ${p.y + 12} Q${p.x} ${p.y + 1.5} ${p.x + 5.5} ${p.y + 12} Z`} fill={GOLD} />
          <Path d={`M${p.x - 5.5} ${p.y + 12} L${p.x + 5.5} ${p.y + 12}`} stroke={GOLD_DARK} strokeWidth={1} />
          <Circle cx={p.x} cy={p.y + 8} r={1.1} fill={KUMKUM} />
          {[-4, -1.3, 1.3, 4].map((dx) => (
            <Circle key={dx} cx={p.x + dx} cy={p.y + 13.6} r={0.95} fill="#FFFFFF" />
          ))}
        </G>
      );
    case 'chandbali':
      return (
        <G>
          <Circle cx={p.x} cy={p.y} r={2.2} fill={GOLD} />
          <Path d={`M${p.x - 7} ${p.y + 4} A7 7 0 0 0 ${p.x + 7} ${p.y + 4} A5.6 4.6 0 0 1 ${p.x - 7} ${p.y + 4} Z`} fill={GOLD} />
          <Circle cx={p.x} cy={p.y + 8.6} r={1.1} fill="#1F9E5B" />
          {[-5, -2.5, 0, 2.5, 5].map((dx) => (
            <Circle key={dx} cx={p.x + dx} cy={p.y + 4 + Math.sqrt(Math.max(0, 49 - dx * dx)) + 1.4} r={0.85} fill="#FFFFFF" />
          ))}
        </G>
      );
    default:
      return null;
  }
}

/** the pagri's tail (turra): tucked in behind the right ear, falling down the back */
export function PagriTailShape({ a }: { a: Avatar }) {
  const c = a.hatColor;
  return (
    <G transform={fitT(a)}>
      <Path d="M146 52 C162 60 170 86 168 132 L154 130 C156 98 152 74 140 62 Z" fill={shade(c, -0.06)} />
      <Path d="M156 70 C162 86 163 106 161 128" stroke={shade(c, -0.22)} strokeWidth={1.6} fill="none" />
      <Path d="M154 130 L168 132" stroke={a.fabric === 'zari' ? GOLD : shade(c, 0.3)} strokeWidth={3} />
    </G>
  );
}

/** the maang tikka: a chain down the parting and a jewel on the forehead */
export function TikkaShape({ a }: { a: Avatar }) {
  return (
    <G transform={fitT(a)}>
      <Path d="M120 22 L120 40" stroke={GOLD} strokeWidth={1.1} />
      <Circle cx={120} cy={44} r={3.8} fill={GOLD} />
      <Circle cx={120} cy={44} r={1.8} fill={KUMKUM} />
      <Path d="M118 47.5 Q120 52.5 122 47.5 Z" fill={GOLD} />
      <Circle cx={120} cy={51.5} r={1.1} fill="#FFFFFF" />
    </G>
  );
}

/** how far the dupatta, pallu or angavastram hangs (body y) */
const clothEnd = (a: Avatar) => (a.outfit === 'saree' ? 176 : a.outfit === 'dhoti' ? 150 : 168);

/** The free end of the dupatta, pallu or angavastram, hanging from the left shoulder (body coordinates). */
export function ClothTailShape({ a }: { a: Avatar }) {
  const info = OUTFIT_INFO[a.outfit];
  if (!info.drape) return null;
  const c = info.drape === 'main' ? a.outfitColor : a.accent;
  const edge = a.fabric === 'zari' ? GOLD : shade(c, -0.22);
  const end = clothEnd(a);
  const sheer = a.outfit === 'lehenga' || a.outfit === 'salwar' || a.outfit === 'anarkali';
  return (
    <G transform={`translate(${-shoulderShift(a)} 0)`} opacity={sheer ? 0.9 : 1}>
      <Path d={`M83 101 Q90 97 98 101 L96 ${end} Q89 ${end + 4} 82 ${end} Z`} fill={c} />
      <Path d={`M84.5 104 L83.5 ${end - 2} M96.5 104 L95.5 ${end - 2}`} stroke={edge} strokeWidth={1.6} />
      <Path d={`M84 ${end + 1} l0 4 M87.5 ${end + 2} l0 4 M91 ${end + 2} l0 4 M94.5 ${end + 1} l0 4`} stroke={edge} strokeWidth={1.2} strokeLinecap="round" />
    </G>
  );
}

export interface Piece {
  /** the little drawing's box, in body coordinates */
  box: { x: number; y: number; w: number; h: number };
  /** the point it hangs or swings from */
  pivot: { x: number; y: number };
  /** where a two-piece part bends (braids) */
  joint?: { x: number; y: number };
}
export interface Rig {
  tail?: Piece;
  braidL?: Piece;
  braidR?: Piece;
  drape?: Piece;
  earL?: Piece;
  earR?: Piece;
  pagriTail?: Piece;
  tikka?: Piece;
  cloth?: Piece;
  /** how freely the hair behind the head swings (1 = long hair) */
  backFlop: number;
  /** bouncy hair that jiggles when squashed */
  curly: boolean;
}

const BACK_FLOP: Partial<Record<Avatar['hair'], number>> = { long: 1, wavy: 1.15, bob: 0.55, puffs: 0.5, bun: 0.35 };

/** Which loose parts this avatar has, where each is drawn, and where it swings from. */
export function rigOf(a: Avatar): Rig {
  const box = (x0: number, y0: number, x1: number, y1: number) => {
    const p = toBody(x0, y0);
    const q = toBody(x1, y1);
    return { x: p.x - 2, y: p.y - 2, w: q.x - p.x + 4, h: q.y - p.y + 4 };
  };
  // the same, for hair and headwear (which FIT stretches to the face)
  const fbox = (x0: number, y0: number, x1: number, y1: number) => {
    const p = fitPt(a, x0, y0);
    const q = fitPt(a, x1, y1);
    return box(Math.min(p.x, q.x), p.y, Math.max(p.x, q.x), q.y);
  };
  const fat = (x: number, y: number) => {
    const p = fitPt(a, x, y);
    return toBody(p.x, p.y);
  };
  const covered = coversHair(a);
  const rig: Rig = { backFlop: covered ? 0 : (BACK_FLOP[a.hair] ?? 0.4), curly: !covered && ['curls', 'puffs', 'bun'].includes(a.hair) };
  if (a.hair === 'ponytail' && !covered) rig.tail = { box: fbox(136, 24, 192, 142), pivot: fat(150, 36) };
  // plaits: x from BRAID_X (top) to BRAID_X - 13.2 (tip), y from BRAID_Y to the tassel
  const bx0 = BRAID_X - 24;
  const bx1 = BRAID_X + 10;
  if (!covered && a.hair === 'braids') rig.braidL = { box: fbox(bx0, BRAID_Y - 10, bx1, BRAID_Y + 102), pivot: fat(BRAID_X, BRAID_Y - 6), joint: fat(BRAID_X - 7.7, BRAID_Y + 42) };
  if (hasBraids(a)) rig.braidR = { box: fbox(240 - bx1, BRAID_Y - 10, 240 - bx0, BRAID_Y + 102), pivot: fat(240 - BRAID_X, BRAID_Y - 6), joint: fat(240 - BRAID_X + 7.7, BRAID_Y + 42) };
  if (a.headwear === 'hijab') rig.drape = { box: box(60, 116, 180, 182), pivot: toBody(120, 118) };
  if (earsShow(a) && ['hoops', 'jhumka', 'chandbali'].includes(a.earrings)) {
    for (const side of ['l', 'r'] as const) {
      const p = earAttach(a, side);
      rig[side === 'l' ? 'earL' : 'earR'] = { box: box(p.x - 9, p.y - 4, p.x + 9, p.y + 17), pivot: toBody(p.x, p.y) };
    }
  }
  if (a.headwear === 'pagri') rig.pagriTail = { box: fbox(136, 48, 172, 138), pivot: fat(146, 56) };
  if (hasTikka(a)) rig.tikka = { box: fbox(113, 19, 127, 54), pivot: fat(120, 22) };
  if (OUTFIT_INFO[a.outfit].drape) {
    const sh = shoulderShift(a);
    rig.cloth = { box: { x: 78 - sh, y: 95, w: 24, h: clothEnd(a) - 95 + 9 }, pivot: { x: 90 - sh, y: 100 } };
  }
  return rig;
}

// ---------------------------------------------------------------- face features

const EYE = { l: 102, r: 138, y: 80 };
const EYE_DIMS: Record<EyeShape, { rx: number; ry: number; pr: number }> = {
  round: { rx: 13.5, ry: 15.5, pr: 8.5 },
  big: { rx: 15, ry: 17.5, pr: 9.5 },
  narrow: { rx: 14, ry: 11.5, pr: 7.5 },
  lashes: { rx: 13.5, ry: 15.5, pr: 8.5 },
  droopy: { rx: 13.5, ry: 15, pr: 8.5 },
};
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const isDark = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 70;
};

function Eye({ cx, side, face, a, kind }: { cx: number; side: 'l' | 'r'; face: Face; a: Avatar; kind: Eyes }) {
  const y = EYE.y;
  const out = side === 'l' ? -1 : 1;
  if (kind === 'closed' || face.blink >= 1) {
    return <Path d={`M${cx - 12} ${y + 1} Q${cx} ${y + 8} ${cx + 12} ${y + 1}`} stroke={INK} strokeWidth={4.5} strokeLinecap="round" fill="none" />;
  }
  if (kind === 'happy') {
    return <Path d={`M${cx - 12} ${y + 5} Q${cx} ${y - 10} ${cx + 12} ${y + 5}`} stroke={INK} strokeWidth={5} strokeLinecap="round" fill="none" />;
  }
  if (kind === 'hearts') {
    return (
      <G>
        <Path d={`M${cx} ${y + 11} C${cx - 19} ${y - 1} ${cx - 10} ${y - 17} ${cx} ${y - 7} C${cx + 10} ${y - 17} ${cx + 19} ${y - 1} ${cx} ${y + 11} Z`} fill="#FF4D6D" />
        <Ellipse cx={cx - 5} cy={y - 6} rx={2.6} ry={1.8} fill="#FFFFFF" opacity={0.8} />
      </G>
    );
  }
  const d = EYE_DIMS[a.eyes];
  const wide = kind === 'wide';
  const rx = d.rx + (wide ? 1.5 : 0);
  const ry = d.ry + (wide ? 2.5 : 0);
  const white = <Ellipse cx={cx} cy={y} rx={rx} ry={ry} fill="#FFFFFF" />;
  if (kind === 'stars') {
    const pts = Array.from({ length: 10 }, (_, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? 10 : 4.4;
      return `${(cx + Math.cos(ang) * rr).toFixed(1)} ${(y + 1 + Math.sin(ang) * rr).toFixed(1)}`;
    });
    return (
      <G>
        {white}
        <Path d={`M${pts.join(' L')} Z`} fill={GOLD} stroke="#E0A100" strokeWidth={1.2} strokeLinejoin="round" />
      </G>
    );
  }
  if (kind === 'dizzy') {
    return (
      <G>
        {white}
        <Path d={`M${cx} ${y} m-1.5 0 a1.5 1.5 0 1 1 3 0 a4 4 0 1 1 -8 0 a6.5 6.5 0 1 1 13 0 a9 9 0 1 1 -18 0`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" fill="none" />
      </G>
    );
  }
  // ---- an open eye: white, iris, pupil, two glints, and lids
  const pr = d.pr * (wide ? 0.78 : 1) * face.pupil;
  const px = cx + clamp(face.gaze.x, rx - pr - 0.8);
  const py = y + clamp(2 + face.gaze.y, ry - pr - 0.8);
  const top = y - ry - 3;
  let yo = -Infinity; // lid edge at the outer corner
  let yi = -Infinity; // and at the inner corner
  if (a.eyes === 'droopy') {
    yo = y - ry + 9;
    yi = y - ry + 3;
  }
  if (face.lids === 'sleepy') [yo, yi] = [Math.max(yo, y + 1), Math.max(yi, y + 1)];
  if (face.lids === 'sad') [yo, yi] = [Math.max(yo, y - 1), Math.max(yi, y - 11)];
  if (face.lids === 'squint') [yo, yi] = [Math.max(yo, y - 6), Math.max(yi, y - 6)];
  if (face.blink > 0) {
    const yb = top + face.blink * (2 * ry + 3);
    [yo, yi] = [Math.max(yo, yb), Math.max(yi, yb)];
  }
  const o = cx + out * (rx + 2);
  const i = cx - out * (rx + 2);
  const hasLid = yo > top + 1 || yi > top + 1;
  const edge = (t: number) => yo + (yi - yo) * t; // along the lid edge, outer → inner
  const lo = cx + out * (rx - 1.5);
  const li = cx - out * (rx - 1.5);
  const dark = isDark(a.eyeColor);
  return (
    <G>
      {white}
      <Circle cx={px} cy={py} r={pr} fill={a.eyeColor} />
      {!dark ? <Circle cx={px} cy={py} r={pr * 0.5} fill={shade(a.eyeColor, -0.65)} /> : null}
      <Circle cx={px + pr * 0.33} cy={py - pr * 0.36} r={pr * 0.31} fill="#FFFFFF" />
      <Circle cx={px - pr * 0.34} cy={py + pr * 0.36} r={pr * 0.13} fill="#FFFFFF" opacity={0.9} />
      {hasLid ? (
        <G>
          <Path d={`M${o} ${top} L${i} ${top} L${i} ${yi} L${o} ${yo} Z`} fill={a.skin} />
          <Path d={`M${lo} ${edge(1.5 / (2 * rx + 4))} L${li} ${edge(1 - 1.5 / (2 * rx + 4))}`} stroke={shade(a.skin, -0.32)} strokeWidth={2.2} strokeLinecap="round" />
        </G>
      ) : null}
      {a.eyes === 'lashes' && (!hasLid || Math.max(yo, yi) < y - ry + 5) ? (
        <Path d={`M${cx + out * (rx - 3)} ${y - ry + 5} l${out * 6} -5 M${cx + out * (rx - 8)} ${y - ry + 1.5} l${out * 4} -6`} stroke={INK} strokeWidth={3.2} strokeLinecap="round" />
      ) : null}
    </G>
  );
}

type Pt = [number, number];
const BROWS: Record<Exclude<Brows, 'thinking'>, [Pt, Pt, Pt]> = {
  normal: [[91, 60], [102, 54], [113, 58]],
  raised: [[91, 55], [102, 48], [113, 53]],
  high: [[91, 50], [102, 42], [113, 48]],
  worried: [[91, 61], [102, 58], [113, 52]],
  flat: [[91, 61], [102, 60], [113, 61]],
};
const BROW_STYLE: Record<BrowStyle, { w: number; arch: number; reach: number }> = {
  soft: { w: 5.5, arch: 0, reach: 0 },
  thick: { w: 8, arch: 0, reach: 1.5 },
  thin: { w: 3.4, arch: -1, reach: 0 },
  arched: { w: 5, arch: -4.5, reach: 0 },
  straight: { w: 6.2, arch: 4, reach: 1 },
};

function BrowsArt({ brows, style, color }: { brows: Brows; style: BrowStyle; color: string }) {
  const st = BROW_STYLE[style];
  const path = ([p1, c, p2]: [Pt, Pt, Pt], mirror: boolean) => {
    const m = ([x, y]: Pt): Pt => (mirror ? [240 - x, y] : [x, y]);
    const [p, q, r] = [m([p1[0] - st.reach, p1[1]]), m([c[0], c[1] + st.arch]), m(p2)];
    return `M${p[0]} ${p[1]} Q${q[0]} ${q[1]} ${r[0]} ${r[1]}`;
  };
  const left = BROWS[brows === 'thinking' ? 'flat' : brows];
  const right = BROWS[brows === 'thinking' ? 'raised' : brows];
  return <Path d={`${path(left, false)} ${path(right, true)}`} stroke={color} strokeWidth={st.w} strokeLinecap="round" fill="none" />;
}

const SMILING: Mouth[] = ['smile', 'grin', 'love', 'talk1', 'talk2', 'talk3', 'tongue', 'smirk'];
const STROKED: Partial<Record<Mouth, string>> = {
  smile: 'M109 107 Q120 117 131 107',
  small: 'M113 108 Q120 113 127 108',
  love: 'M106 105 Q120 121 134 105',
  frown: 'M110 115 Q120 106 130 115',
  wobble: 'M109 112 Q114.5 107.5 120 112 Q125.5 116.5 131 112',
  flat: 'M112 113 L128 109',
  smirk: 'M110 111 Q121 115 131 105',
};

function MouthArt({ mouth, line }: { mouth: Mouth; line: string }) {
  const stroked = STROKED[mouth];
  if (stroked) return <Path d={stroked} stroke={line} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
  switch (mouth) {
    case 'grin':
      return (
        <G>
          <Path d="M106 105 L134 105 Q134 123 120 123 Q106 123 106 105 Z" fill={MOUTH} />
          <Path d="M108.5 105 L131.5 105 L131 109.5 Q120 111 109 109.5 Z" fill="#FFFFFF" />
          <Path d="M111 119.5 Q120 113 129 119.5 Q125 123 120 123 Q115 123 111 119.5 Z" fill={TONGUE} />
        </G>
      );
    case 'talk1':
      return (
        <G>
          <Path d="M113 107 L127 107 Q127 116 120 116 Q113 116 113 107 Z" fill={MOUTH} />
          <Path d="M115.5 114 Q120 111 124.5 114 Q123 116 120 116 Q117 116 115.5 114 Z" fill={TONGUE} />
        </G>
      );
    case 'talk2':
      return (
        <G>
          <Path d="M108 106 L132 106 Q132 120 120 120 Q108 120 108 106 Z" fill={MOUTH} />
          <Path d="M110 106 L130 106 L129.5 109 Q120 110.5 110.5 109 Z" fill="#FFFFFF" />
          <Path d="M112 117 Q120 112 128 117 Q124.5 120 120 120 Q115.5 120 112 117 Z" fill={TONGUE} />
        </G>
      );
    case 'talk3':
      return (
        <G>
          <Ellipse cx={120} cy={111} rx={6.5} ry={7.5} fill={MOUTH} />
          <Path d="M115.5 115 Q120 112 124.5 115 Q122.5 118.5 120 118.5 Q117.5 118.5 115.5 115 Z" fill={TONGUE} />
        </G>
      );
    case 'o':
      return <Ellipse cx={120} cy={113} rx={7} ry={9} fill={MOUTH} />;
    case 'yawn':
      return (
        <G>
          <Ellipse cx={120} cy={114} rx={8.5} ry={11} fill={MOUTH} />
          <Path d="M113.5 120 Q120 115.5 126.5 120 Q124 125 120 125 Q116 125 113.5 120 Z" fill={TONGUE} />
        </G>
      );
    case 'tongue':
      return (
        <G>
          <Path d="M114 110.5 Q114 121 120 121 Q126 121 126 110.5 Z" fill={TONGUE} />
          <Path d="M120 112 L120 117.5" stroke={shade(TONGUE, -0.2)} strokeWidth={1.4} strokeLinecap="round" />
          <Path d="M108 107 Q120 115 132 107" stroke={line} strokeWidth={4.5} strokeLinecap="round" fill="none" />
        </G>
      );
    default:
      return null;
  }
}

function NoseArt({ nose, skin }: { nose: Avatar['nose']; skin: string }) {
  const c = shade(skin, -0.14);
  const hi = <Ellipse cx={117.2} cy={94.6} rx={2} ry={1.3} fill="#FFFFFF" opacity={0.32} />;
  switch (nose) {
    case 'round':
      return (
        <G>
          <Circle cx={120} cy={96} r={7} fill={c} />
          <Ellipse cx={117} cy={93.2} rx={2.3} ry={1.5} fill="#FFFFFF" opacity={0.32} />
        </G>
      );
    case 'long':
      return (
        <G>
          <Path d="M116 84 Q120 82 124 84 L125.5 97 Q120 103 114.5 97 Z" fill={c} />
          <Ellipse cx={118.3} cy={90} rx={1.1} ry={2.8} fill="#FFFFFF" opacity={0.3} />
        </G>
      );
    case 'wide':
      return (
        <G>
          <Ellipse cx={120} cy={98} rx={9.5} ry={5} fill={c} />
          <Circle cx={115} cy={99.6} r={1.5} fill={shade(skin, -0.34)} />
          <Circle cx={125} cy={99.6} r={1.5} fill={shade(skin, -0.34)} />
          <Ellipse cx={116.5} cy={95.8} rx={2.2} ry={1.1} fill="#FFFFFF" opacity={0.3} />
        </G>
      );
    case 'pointed':
      return (
        <G>
          <Path d="M118.6 85.5 Q120 84.6 121.4 85.5 L127 98 Q120 103 113 98 Z" fill={c} />
          <Ellipse cx={118.6} cy={92} rx={1} ry={2.4} fill="#FFFFFF" opacity={0.3} />
        </G>
      );
    default:
      return (
        <G>
          <Ellipse cx={120} cy={97} rx={6} ry={4.5} fill={c} />
          {hi}
        </G>
      );
  }
}

function GlassesArt({ a }: { a: Avatar }) {
  if (a.glasses === 'none') return null;
  const earX = FACES[a.face].earX;
  const L = EYE.l;
  const R = EYE.r;
  const y = EYE.y;
  const cat = (cx: number, dir: number) => {
    const o = (dx: number) => cx + dir * dx; // dx > 0 = towards the ear
    return `M${o(18)} ${y - 9} Q${cx} ${y - 13} ${o(-16)} ${y - 8} Q${o(-18)} ${y + 12} ${o(-1)} ${y + 14} Q${o(16)} ${y + 14} ${o(17.5)} ${y - 2} Z M${o(18)} ${y - 9} L${o(23)} ${y - 15}`;
  };
  const frames =
    a.glasses === 'round' ? (
      <>
        <Circle cx={L} cy={y} r={17.5} />
        <Circle cx={R} cy={y} r={17.5} />
      </>
    ) : a.glasses === 'square' ? (
      <>
        <Rect x={L - 17} y={y - 15} width={34} height={30} rx={7} />
        <Rect x={R - 17} y={y - 15} width={34} height={30} rx={7} />
      </>
    ) : a.glasses === 'big' ? (
      <>
        <Rect x={L - 18.5} y={y - 18} width={37} height={36} rx={14} />
        <Rect x={R - 18.5} y={y - 18} width={37} height={36} rx={14} />
      </>
    ) : (
      <Path d={`${cat(L, -1)} ${cat(R, 1)}`} />
    );
  return (
    <G stroke={a.glassesColor} strokeWidth={3.8} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* a faint lens sheen */}
      <Path d={`M${L - 9} ${y - 10} l5 -3 M${R - 9} ${y - 10} l5 -3`} stroke="#FFFFFF" strokeWidth={2} opacity={0.7} />
      {frames}
      <Path d={`M119 79 Q120 77 121 79 M${L - 18} 78 L${120 - earX + 1} 75 M${R + 18} 78 L${120 + earX - 1} 75`} />
    </G>
  );
}

/** Eyes, brows, nose, mouth, cheeks and glasses: the part that turns to look around. */

/** how far the nose reaches to the left of centre, for the nose pin and nath */
const NOSE_EDGE: Record<Avatar['nose'], number> = { button: 6, round: 7, long: 5.5, wide: 9.5, pointed: 6.5 };

/** Bindi, decorative bindi or tilak on the forehead. */
function ForeheadMark({ mark }: { mark: Avatar['mark'] }) {
  if (mark === 'bindi') return <Circle cx={120} cy={63} r={2.6} fill={KUMKUM} />;
  if (mark === 'fancyBindi')
    return (
      <G>
        <Path d="M120 56.5 Q123.4 61.5 120 66 Q116.6 61.5 120 56.5 Z" fill="#B0123A" />
        <Circle cx={120} cy={54.3} r={1.05} fill={GOLD} />
        <Circle cx={120} cy={61.8} r={0.9} fill={GOLD} />
      </G>
    );
  if (mark === 'tilak')
    return (
      <G>
        <Rect x={118.7} y={43} width={2.6} height={19} rx={1.3} fill="#E0531C" />
        <Circle cx={120} cy={63} r={1.9} fill={KUMKUM} />
      </G>
    );
  return null;
}

/** A nose pin, or a nath: a hoop with pearls and a fine chain back towards the ear. */
function NoseRingArt({ a }: { a: Avatar }) {
  const edge = NOSE_EDGE[a.nose];
  if (a.noseRing === 'stud')
    return (
      <G>
        <Circle cx={120 - edge + 1.4} cy={98.5} r={1.5} fill={GOLD} />
        <Circle cx={120 - edge + 1} cy={98} r={0.5} fill="#FFFFFF" />
      </G>
    );
  if (a.noseRing === 'nath') {
    const cx = 120 - edge - 2.5;
    return (
      <G>
        <Path d={`M${cx - 3} 99 Q92 94 80 82`} stroke={GOLD} strokeWidth={0.9} fill="none" />
        <Circle cx={cx} cy={103.5} r={5.4} stroke={GOLD} strokeWidth={1.5} fill="none" />
        {[110, 135, 160].map((deg) => {
          const r = (deg * Math.PI) / 180;
          return <Circle key={deg} cx={cx + Math.cos(r) * 5.4} cy={103.5 + Math.sin(r) * 5.4} r={0.95} fill="#FFFFFF" />;
        })}
      </G>
    );
  }
  return null;
}

/** Eyes, brows, nose, mouth, cheeks, forehead marks, nose rings and glasses: the part that turns to look around. */
export function FaceArt({ a, face, part = 'face' }: { a: Avatar; face: Face; part?: 'face' | 'brows' }) {
  const id = useClipId();
  const geo = FACES[a.face];
  const brow = shade(a.hairColor, -0.28);
  const beard = a.facialHair === 'beard' || a.facialHair === 'full';
  const mScale = a.mouth === 'small' ? 0.84 : a.mouth === 'wide' ? 1.17 : 1;
  const blush = face.blush ? 0.38 : a.cheeks === 'rosy' ? 0.22 : 0;
  const cl = 120 - geo.cheekX;
  const cr = 120 + geo.cheekX;
  const leftEye: Eyes = face.eyes === 'wink' ? 'open' : face.eyes;
  const rightEye: Eyes = face.eyes === 'wink' ? 'happy' : face.eyes;
  // brows are drawn on their own, over the fringe and any headwear, so they always show
  if (part === 'brows')
    return (
      <G transform={HEAD_T}>
        <BrowsArt brows={face.brows} style={a.brows} color={brow} />
      </G>
    );
  return (
    <G transform={HEAD_T}>
      <Defs>
        <ClipPath id={`${id}f`}>
          <Path d={geo.path} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${id}f)`}>
        {a.freckles && !beard ? (
          <G fill={shade(a.skin, -0.3)} opacity={0.7}>
            {[
              [-4, -4],
              [2, 0],
              [-3, 3],
            ].flatMap(([dx, dy]) => [<Circle key={`l${dx}${dy}`} cx={cl + dx} cy={100 + dy} r={1.9} />, <Circle key={`r${dx}${dy}`} cx={cr - dx} cy={100 + dy} r={1.9} />])}
          </G>
        ) : null}
        {blush ? (
          // above a beard, the blush sits higher on the bare cheek
          <G fill={BLUSH} opacity={blush}>
            <Ellipse cx={cl} cy={beard ? 96 : 101} rx={beard ? 7.5 : 9} ry={beard ? 4 : 5.5} />
            <Ellipse cx={cr} cy={beard ? 96 : 101} rx={beard ? 7.5 : 9} ry={beard ? 4 : 5.5} />
          </G>
        ) : null}
        {a.mark === 'mole' ? <Circle cx={cr - 5} cy={110} r={1.9} fill={shade(a.skin, -0.5)} /> : null}
      </G>
      <ForeheadMark mark={a.mark} />
      <NoseArt nose={a.nose} skin={a.skin} />
      <NoseRingArt a={a} />
      <G transform={`translate(120 112) scale(${mScale} 1) translate(-120 -112)`}>
        {a.cheeks === 'dimples' && SMILING.includes(face.mouth) ? (
          <Path d="M104.5 104 q-2.6 3.6 0 7.2 M135.5 104 q2.6 3.6 0 7.2" stroke={shade(a.skin, -0.22)} strokeWidth={2.2} strokeLinecap="round" fill="none" />
        ) : null}
        {/* a closed smile on a dark beard needs a light line to read */}
        <MouthArt mouth={face.mouth} line={beard ? shade(a.skin, 0.45) : MOUTH} />
      </G>
      {a.facialHair === 'mustache' ? <Path d="M105 105 Q112 98 120 102 Q128 98 135 105 Q128 109 120 105.5 Q112 109 105 105 Z" fill={a.hairColor} /> : null}
      {a.facialHair === 'curled' ? (
        <Path
          d="M104 106 C100 104.5 96.5 101.5 95 96.5 C97.5 100.5 101.5 102 106 101.5 Q113 98 120 101 Q127 98 134 101.5 C138.5 102 142.5 100.5 145 96.5 C143.5 101.5 140 104.5 136 106 Q128 109 120 105.5 Q112 109 104 106 Z"
          fill={a.hairColor}
        />
      ) : null}
      <Eye cx={EYE.l} side="l" face={face} a={a} kind={leftEye} />
      <Eye cx={EYE.r} side="r" face={face} a={a} kind={rightEye} />
      <GlassesArt a={a} />
    </G>
  );
}

// ---------------------------------------------------------------- hair in front and headwear

function HairFront({ a }: { a: Avatar }) {
  const c = a.hairColor;
  switch (a.hair) {
    case 'curls':
      return (
        <G fill={c}>
          <Rect x={72} y={24} width={96} height={26} rx={13} />
          {[
            [80, 40, 13],
            [96, 29, 15],
            [120, 24, 16],
            [144, 29, 15],
            [160, 40, 13],
            [74, 52, 9],
            [166, 52, 9],
          ].map(([cx, cy, r]) => (
            <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
          ))}
        </G>
      );
    case 'bob':
      return <Path d="M66 82 C64 40 88 22 120 22 C152 22 176 40 174 82 L166 82 C165 62 158 50 144 47 C124 44 104 52 88 55 C80 57 75 66 74 82 Z" fill={c} />;
    case 'puffs':
      return <Path d="M70 66 C70 34 92 24 120 24 C148 24 170 34 170 66 C162 52 146 44 120 44 C94 44 78 52 70 66 Z" fill={c} />;
    case 'quiff':
      return <Path d="M70 64 C68 38 86 26 108 24 C116 10 144 4 164 16 C152 16 146 20 146 26 C162 32 172 46 170 64 C162 52 146 46 120 46 C96 46 80 52 70 64 Z" fill={c} />;
    case 'bun':
    case 'long':
    case 'braids':
    case 'choti':
      // a centre parting
      return <Path d="M68 76 C64 38 90 24 120 24 C150 24 176 38 172 76 C168 58 156 48 136 46 C130 51 110 51 104 46 C84 48 72 58 68 76 Z" fill={c} />;
    case 'wavy':
      return <Path d="M66 80 C64 38 90 22 122 22 C154 22 176 40 174 78 C170 62 160 50 146 46 C128 42 112 48 100 56 C88 64 76 66 66 80 Z" fill={c} />;
    case 'ponytail':
      return <Path d="M70 66 C68 34 92 22 120 22 C148 22 172 34 170 66 C166 50 150 42 128 42 C108 42 86 48 70 66 Z" fill={c} />;
    case 'sidePart':
      return (
        <G>
          <Path d="M70 64 C68 36 90 22 116 22 C146 20 170 34 170 62 C164 50 150 42 132 41 C118 40 104 43 92 50 C82 55 74 60 70 64 Z" fill={c} />
          <Path d="M97 26 Q99 36 95 46" stroke={shade(c, -0.3)} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        </G>
      );
    case 'short':
      return (
        <G fill={c}>
          <Path d="M72 60 C72 34 92 24 120 24 C148 24 168 34 168 60 C160 47 144 41 120 41 C96 41 80 47 72 60 Z" />
          <Rect x={70} y={52} width={8} height={26} rx={4} />
          <Rect x={162} y={52} width={8} height={26} rx={4} />
        </G>
      );
    case 'bald':
      return <Path d="M96 40 Q108 34 122 36" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" opacity={0.25} fill="none" />;
  }
}

function HatFront({ a }: { a: Avatar }) {
  const c = a.hatColor;
  const fold = shade(c, -0.18);
  switch (a.headwear) {
    case 'dupatta': {
      // draped over the head, the hair's parting showing at the front
      const edge = a.fabric === 'zari' ? GOLD : shade(c, -0.22);
      return (
        <G>
          <Path d="M58 156 C50 98 56 42 92 26 C108 18 132 18 148 26 C184 42 190 98 182 156 L171 156 C173 102 169 62 151 47 C137 37 103 37 89 47 C71 62 67 102 69 156 Z" fill={c} opacity={0.96} />
          <Path d="M69 156 C67 102 71 62 89 47 C103 37 137 37 151 47 C169 62 173 102 171 156" stroke={edge} strokeWidth={2.4} fill="none" />
        </G>
      );
    }
    case 'hijab':
      // a wrap that frames the face (even-odd: the inner oval is left open)
      return (
        <Path
          fillRule="evenodd"
          d="M60 84 C60 22 92 10 120 10 C148 10 180 22 180 84 C180 122 160 142 120 142 C80 142 60 122 60 84 Z M120 38 C147 38 160 58 160 84 C160 112 143 129 120 129 C97 129 80 112 80 84 C80 58 93 38 120 38 Z"
          fill={c}
        />
      );
    case 'dastar':
      // a Sikh turban: folds from both sides meeting at a peak over the forehead, snug to the head
      return (
        <G transform="translate(120 64) scale(0.94 0.9) translate(-120 -64)">
          <Path d="M62 64 C58 26 88 2 120 2 C152 2 182 26 178 64 C170 54 152 47 134 50 L120 57 L106 50 C88 47 70 54 62 64 Z" fill={c} />
          <Path d="M66 54 C82 38 104 36 120 50 M174 54 C158 38 136 36 120 50 M70 38 C90 20 112 20 126 33 M170 38 C150 20 128 20 114 33 M86 22 C102 10 128 8 146 16" stroke={fold} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        </G>
      );
    case 'patka':
      // a head cloth over a topknot
      return (
        <G>
          <Circle cx={120} cy={13} r={13} fill={c} />
          <Path d="M66 60 C64 30 90 14 120 14 C150 14 176 30 174 60 C160 50 140 46 120 46 C100 46 80 50 66 60 Z" fill={c} />
          <Path d="M120 2 L120 26 M98 22 Q120 30 142 22" stroke={fold} strokeWidth={1.5} fill="none" />
        </G>
      );
    case 'pagri':
      // a Rajasthani safa wrapped snugly round the skull, its lowest band across the forehead
      // (the tail is tucked in behind, see PagriTailShape)
      return (
        <G>
          <Path d="M66 66 C60 36 84 12 120 12 C156 12 180 36 174 66 C162 56 142 50 120 52 C98 50 78 56 66 66 Z" fill={c} />
          <Path d="M69 57 C92 41 148 39 171 55" stroke={fold} strokeWidth={4.5} opacity={0.55} fill="none" strokeLinecap="round" />
          <Path d="M70 44 C96 26 146 24 170 42" stroke={shade(c, 0.25)} strokeWidth={4.5} opacity={0.6} fill="none" strokeLinecap="round" />
          <Path d="M82 26 C104 14 138 14 158 26" stroke={fold} strokeWidth={3.5} opacity={0.5} fill="none" strokeLinecap="round" />
          <Circle cx={146} cy={44} r={3.2} fill={GOLD} />
        </G>
      );
    case 'gandhiTopi':
      return (
        <G>
          <Path d="M74 48 L82 25 Q120 15 158 25 L166 48 Q120 41 74 48 Z" fill={c} />
          <Path d="M82 26 Q120 19 158 26" stroke={shade(c, -0.12)} strokeWidth={1.4} fill="none" />
          <Path d="M78 41 Q120 35 162 41" stroke={shade(c, -0.08)} strokeWidth={1.2} fill="none" />
        </G>
      );
    case 'taqiyah':
      // a crocheted skullcap
      return (
        <G>
          <Path d="M84 38 C86 13 154 13 156 38 Q120 32 84 38 Z" fill={c} />
          {[96, 106, 116, 126, 136, 146].flatMap((x) =>
            [22, 29].map((y) => (Math.abs(x - 120) < 30 || y > 25 ? <Circle key={`${x}-${y}`} cx={x - 1} cy={y} r={1.3} stroke={shade(c, -0.18)} strokeWidth={0.8} fill="none" /> : null)),
          )}
        </G>
      );
    default:
      return null;
  }
}

/** Fringe, gajra, headwear and the maang tikka: drawn last, over the face. `dynamic` leaves out the tikka (it swings). */
export const HairFrontArt = memo(function HairFrontArt({ a, dynamic }: { a: Avatar; dynamic?: boolean }) {
  const hidden = coversHair(a);
  return (
    <G transform={HEAD_T}>
      <G transform={fitT(a)}>
        {hidden ? null : <HairFront a={a} />}
        {hasGajra(a) && a.hair !== 'bun' ? <Gajra /> : null}
        <HatFront a={a} />
      </G>
      {!dynamic && hasTikka(a) ? <TikkaShape a={a} /> : null}
    </G>
  );
});

/** The whole head in one drawing (for still pictures such as the editor's tiles). */
export function HeadArt({ a, face }: { a: Avatar; face: Face }) {
  return (
    <G>
      <HeadBase a={a} />
      <FaceArt a={a} face={face} />
      <HairFrontArt a={a} />
      <FaceArt a={a} face={face} part="brows" />
    </G>
  );
}
