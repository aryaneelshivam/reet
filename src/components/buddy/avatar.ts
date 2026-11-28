/**
 * The People avatar, built in the Create Avatar editor. Every option is Indian attire and
 * adornment: kurta to lehenga, dupatta to dastar, jhumkas to mehendi. Original flat, chunky 2D
 * art; parts.tsx draws each option and faces.ts holds the face-shape geometry.
 */

export const FACE_SHAPES = ['square', 'round', 'oval', 'heart', 'long', 'wide'] as const;
export const HAIR_STYLES = ['long', 'choti', 'braids', 'bun', 'ponytail', 'puffs', 'bob', 'wavy', 'curls', 'short', 'sidePart', 'quiff', 'bald'] as const;
export const EYE_SHAPES = ['round', 'big', 'narrow', 'lashes', 'droopy'] as const;
export const BROW_STYLES = ['soft', 'thick', 'thin', 'arched', 'straight'] as const;
export const NOSES = ['button', 'round', 'long', 'wide', 'pointed'] as const;
export const NOSE_RINGS = ['none', 'stud', 'nath'] as const;
export const MOUTHS = ['small', 'medium', 'wide'] as const;
export const EARS = ['small', 'medium', 'big'] as const;
export const CHEEKS = ['plain', 'rosy', 'dimples'] as const;
/** forehead marks and a beauty spot */
export const MARKS = ['none', 'bindi', 'fancyBindi', 'tilak', 'mole'] as const;
export const BUILDS = ['slim', 'regular', 'broad'] as const;
export const GLASSES = ['none', 'round', 'square', 'big', 'cat'] as const;
export const FACIAL_HAIR = ['none', 'stubble', 'mustache', 'curled', 'goatee', 'beard', 'full'] as const;
export const HEADWEAR = ['none', 'dupatta', 'hijab', 'dastar', 'patka', 'pagri', 'gandhiTopi', 'taqiyah'] as const;
export const HAIR_JEWELS = ['none', 'gajra', 'tikka', 'both'] as const;
export const EARRINGS = ['none', 'studs', 'jhumka', 'chandbali', 'hoops'] as const;
export const NECKLACES = ['none', 'chain', 'choker', 'mala'] as const;
export const BANGLES = ['none', 'glass', 'gold', 'kada'] as const;
export const OUTFITS = ['kurta', 'kurti', 'salwar', 'anarkali', 'saree', 'lehenga', 'sherwani', 'nehru', 'dhoti'] as const;
export const FABRICS = ['plain', 'zari', 'bandhani', 'block'] as const;
export const FOOTWEAR = ['jutti', 'kolhapuri'] as const;

export type FaceShape = (typeof FACE_SHAPES)[number];
export type HairStyle = (typeof HAIR_STYLES)[number];
export type EyeShape = (typeof EYE_SHAPES)[number];
export type BrowStyle = (typeof BROW_STYLES)[number];
export type Nose = (typeof NOSES)[number];
export type NoseRing = (typeof NOSE_RINGS)[number];
export type MouthSize = (typeof MOUTHS)[number];
export type EarSize = (typeof EARS)[number];
export type Cheeks = (typeof CHEEKS)[number];
export type Mark = (typeof MARKS)[number];
export type Build = (typeof BUILDS)[number];
export type Glasses = (typeof GLASSES)[number];
export type FacialHair = (typeof FACIAL_HAIR)[number];
export type Headwear = (typeof HEADWEAR)[number];
export type HairJewel = (typeof HAIR_JEWELS)[number];
export type Earrings = (typeof EARRINGS)[number];
export type Necklace = (typeof NECKLACES)[number];
export type Bangles = (typeof BANGLES)[number];
export type Outfit = (typeof OUTFITS)[number];
export type Fabric = (typeof FABRICS)[number];
export type Footwear = (typeof FOOTWEAR)[number];

export interface Avatar {
  skin: string;
  build: Build;
  face: FaceShape;
  ears: EarSize;
  cheeks: Cheeks;
  freckles: boolean;
  mark: Mark;
  hair: HairStyle;
  hairColor: string;
  hairJewel: HairJewel;
  eyes: EyeShape;
  eyeColor: string;
  brows: BrowStyle;
  nose: Nose;
  noseRing: NoseRing;
  mouth: MouthSize;
  glasses: Glasses;
  glassesColor: string;
  /** drawn in the hair colour */
  facialHair: FacialHair;
  headwear: Headwear;
  hatColor: string;
  earrings: Earrings;
  necklace: Necklace;
  bangles: Bangles;
  mehendi: boolean;
  outfit: Outfit;
  outfitColor: string;
  /** the dupatta, the saree blouse, the Nehru jacket, the angavastram */
  accent: string;
  fabric: Fabric;
  /** churidar, salwar or dhoti */
  pants: string;
  footwear: Footwear;
  /** footwear colour */
  shoes: string;
}

/** What each outfit is made of: what shows below it, its sleeves, and its loose drape. */
export const OUTFIT_INFO: Record<Outfit, { legs: 'churidar' | 'salwar' | 'dhoti' | 'none'; sleeves: 'long' | 'threeQuarter' | 'short'; sleeveColor: 'main' | 'accent'; drape?: 'main' | 'accent'; usesAccent: boolean }> = {
  kurta: { legs: 'churidar', sleeves: 'long', sleeveColor: 'main', usesAccent: false },
  kurti: { legs: 'churidar', sleeves: 'threeQuarter', sleeveColor: 'main', usesAccent: false },
  salwar: { legs: 'salwar', sleeves: 'threeQuarter', sleeveColor: 'main', drape: 'accent', usesAccent: true },
  anarkali: { legs: 'churidar', sleeves: 'long', sleeveColor: 'main', drape: 'accent', usesAccent: true },
  saree: { legs: 'none', sleeves: 'short', sleeveColor: 'accent', drape: 'main', usesAccent: true },
  lehenga: { legs: 'none', sleeves: 'short', sleeveColor: 'accent', drape: 'accent', usesAccent: true },
  sherwani: { legs: 'churidar', sleeves: 'long', sleeveColor: 'main', usesAccent: true },
  nehru: { legs: 'churidar', sleeves: 'long', sleeveColor: 'main', usesAccent: true },
  dhoti: { legs: 'dhoti', sleeves: 'long', sleeveColor: 'main', drape: 'accent', usesAccent: true },
};

// ---------------------------------------------------------------- palettes

/** a wide Indian range, light wheatish to deep brown */
export const SKIN_TONES = ['#F3D3B5', '#EBC39E', '#E0AE85', '#D69B6F', '#C98A5C', '#B9784D', '#A86A43', '#93573A', '#7C4630', '#653826'];
/** black to brown, henna-dyed, grey and white */
export const HAIR_COLORS = ['#1C1A1A', '#2B2321', '#3E2A22', '#5A3A2A', '#8A3B26', '#B5522E', '#9A9590', '#E8E4DE'];
export const EYE_COLORS = ['#2B1E16', '#3E2A1E', '#5C3A21', '#7A5A2E', '#6E7B3A', '#5E7470'];
/** saffron, marigold, rani pink, maroon, peacock, indigo, jamuni, khadi cream, leaf green, mustard */
export const OUTFIT_COLORS = ['#E8562A', '#F2B233', '#D81B60', '#8E1E3D', '#0F7B6C', '#1F4E9C', '#7B3FA0', '#F5EBDD', '#3E7D3A', '#E0A51B', '#FFFFFF'];
export const ACCENT_COLORS = ['#F2B233', '#D9A21B', '#E8562A', '#D81B60', '#8E1E3D', '#0F7B6C', '#1F4E9C', '#7B3FA0', '#F5EBDD', '#3E7D3A'];
export const PANTS_COLORS = ['#F5EBDD', '#FFFFFF', '#E8C9A0', '#F2B233', '#D81B60', '#1F4E9C', '#3E7D3A', '#2B2321'];
export const HAT_COLORS = ['#FFFFFF', '#F5EBDD', '#E8562A', '#F2B233', '#D81B60', '#8E1E3D', '#0F7B6C', '#1F4E9C', '#7B3FA0', '#1C1A1A'];
export const FRAME_COLORS = ['#3C3C3C', '#8B5E3C', '#C9A227', '#8E1E3D', '#1F4E9C', '#0F7B6C'];
export const SHOE_COLORS = ['#8B5A2B', '#D9A21B', '#8E1E3D', '#2B2321', '#E8562A', '#0F7B6C'];

// ---------------------------------------------------------------- presets

const BASE: Avatar = {
  skin: '#C98A5C',
  build: 'regular',
  face: 'heart',
  ears: 'medium',
  cheeks: 'plain',
  freckles: false,
  mark: 'bindi',
  hair: 'choti',
  hairColor: '#1C1A1A',
  hairJewel: 'none',
  eyes: 'lashes',
  eyeColor: '#3E2A1E',
  brows: 'arched',
  nose: 'button',
  noseRing: 'stud',
  mouth: 'medium',
  glasses: 'none',
  glassesColor: '#3C3C3C',
  facialHair: 'none',
  headwear: 'none',
  hatColor: '#F5EBDD',
  earrings: 'jhumka',
  necklace: 'none',
  bangles: 'glass',
  mehendi: false,
  outfit: 'salwar',
  outfitColor: '#D81B60',
  accent: '#F2B233',
  fabric: 'bandhani',
  pants: '#F5EBDD',
  footwear: 'jutti',
  shoes: '#D9A21B',
};

export interface Preset {
  id: string;
  label: string;
  blurb: string;
  avatar: Avatar;
}

export const PRESETS: Preset[] = [
  // the default companion
  {
    id: 'mitra',
    label: 'Mitra',
    blurb: 'a playful, wise old friend',
    avatar: { ...BASE, skin: '#A86A43', face: 'long', freckles: true, mark: 'mole', hair: 'curls', hairColor: '#E8E4DE', hairJewel: 'none', eyes: 'droopy', brows: 'thick', noseRing: 'none', glasses: 'round', glassesColor: '#3C3C3C', facialHair: 'full', headwear: 'none', hatColor: '#FFFFFF', earrings: 'none', necklace: 'none', bangles: 'none', outfit: 'sherwani', outfitColor: '#F5EBDD', accent: '#8E1E3D', fabric: 'bandhani', pants: '#FFFFFF', footwear: 'kolhapuri', shoes: '#8B5A2B' },
  },
  { id: 'priya', label: 'Priya', blurb: 'a cheerful college student', avatar: BASE },
  {
    id: 'arjun',
    label: 'Arjun',
    blurb: 'a curious young engineer',
    avatar: { ...BASE, skin: '#B9784D', face: 'long', mark: 'none', hair: 'sidePart', eyes: 'round', brows: 'straight', noseRing: 'none', facialHair: 'stubble', earrings: 'none', bangles: 'none', outfit: 'nehru', outfitColor: '#F5EBDD', accent: '#1F4E9C', fabric: 'plain', pants: '#FFFFFF', footwear: 'kolhapuri', shoes: '#8B5A2B' },
  },
  {
    id: 'meenakshi',
    label: 'Meenakshi',
    blurb: 'a warm, wise grandmother',
    avatar: { ...BASE, skin: '#93573A', face: 'round', cheeks: 'rosy', hair: 'bun', hairColor: '#9A9590', hairJewel: 'gajra', eyes: 'round', brows: 'thin', glasses: 'round', glassesColor: '#C9A227', earrings: 'studs', necklace: 'chain', bangles: 'gold', outfit: 'saree', outfitColor: '#0F7B6C', accent: '#8E1E3D', fabric: 'zari', footwear: 'kolhapuri', shoes: '#8B5A2B' },
  },
  {
    id: 'harpreet',
    label: 'Harpreet',
    blurb: 'a big-hearted farmer and storyteller',
    avatar: { ...BASE, skin: '#C98A5C', build: 'broad', face: 'wide', ears: 'big', mark: 'none', hair: 'short', eyes: 'round', brows: 'thick', noseRing: 'none', facialHair: 'full', headwear: 'dastar', hatColor: '#E8562A', earrings: 'none', bangles: 'kada', outfit: 'kurta', outfitColor: '#FFFFFF', fabric: 'plain', pants: '#FFFFFF', shoes: '#8E1E3D' },
  },
  {
    id: 'ayesha',
    label: 'Ayesha',
    blurb: 'a bookish poet',
    avatar: { ...BASE, skin: '#D69B6F', face: 'oval', mark: 'none', hair: 'long', eyes: 'big', noseRing: 'none', glasses: 'cat', glassesColor: '#8E1E3D', headwear: 'hijab', hatColor: '#7B3FA0', earrings: 'none', mehendi: true, outfit: 'anarkali', outfitColor: '#0F7B6C', accent: '#F2B233', fabric: 'zari', pants: '#F5EBDD', shoes: '#D9A21B' },
  },
  {
    id: 'raghav',
    label: 'Raghav',
    blurb: 'a gentle retired schoolteacher',
    avatar: { ...BASE, skin: '#A86A43', face: 'square', mark: 'tilak', hair: 'short', hairColor: '#E8E4DE', eyes: 'droopy', brows: 'thick', noseRing: 'none', glasses: 'round', facialHair: 'curled', headwear: 'gandhiTopi', hatColor: '#FFFFFF', earrings: 'none', bangles: 'none', outfit: 'dhoti', outfitColor: '#F5EBDD', accent: '#8E1E3D', fabric: 'plain', pants: '#FFFFFF', footwear: 'kolhapuri', shoes: '#8B5A2B' },
  },
  {
    id: 'ishita',
    label: 'Ishita',
    blurb: 'a dancer who lives for festivals',
    avatar: { ...BASE, skin: '#E0AE85', face: 'oval', cheeks: 'dimples', mark: 'fancyBindi', hair: 'bun', hairJewel: 'both', noseRing: 'nath', earrings: 'chandbali', necklace: 'choker', mehendi: true, outfit: 'lehenga', outfitColor: '#D81B60', accent: '#F2B233', fabric: 'zari', shoes: '#D9A21B' },
  },
];

export const DEFAULT_AVATAR = PRESETS[0].avatar;
export const presetAvatar = (id: string) => (PRESETS.find((p) => p.id === id) ?? PRESETS[0]).avatar;

const KEYS = Object.keys(BASE) as (keyof Avatar)[];
export const sameAvatar = (x: Avatar, y: Avatar) => KEYS.every((k) => x[k] === y[k]);
/** The preset this avatar is exactly, if any (for following its name). */
export const presetOf = (a: Avatar) => PRESETS.find((p) => sameAvatar(p.avatar, a));

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** Older saves used a global wardrobe; map it onto the nearest Indian piece. */
const OLD_OUTFIT: Record<string, Outfit> = { hoodie: 'kurta', sweater: 'kurta', tee: 'kurti', dungarees: 'kurti', cardigan: 'kurta', jacket: 'nehru' };
const OLD_HEADWEAR: Record<string, Headwear> = { scarf: 'hijab', beanie: 'none', cap: 'none', headband: 'none', bow: 'none', flower: 'none' };
const OLD_HAIR: Record<string, HairStyle> = { afro: 'curls', spiky: 'short' };

/**
 * Fill gaps and drop bad values in a saved avatar. Saves from before a feature existed keep
 * the look they had (no nose ring, no bangles…) rather than taking the default preset's.
 */
export function normalizeAvatar(a: Partial<Avatar> | object | undefined): Avatar {
  const d = DEFAULT_AVATAR;
  const x = (a ?? {}) as Partial<Avatar> & Record<string, unknown>;
  const saved = !!a;
  const col = (k: keyof Avatar, alt?: unknown) => (isHex(x[k]) ? (x[k] as string) : isHex(alt) ? alt : (d[k] as string));
  const oldHat: string = typeof x.headwear === 'string' ? (x.headwear as string) : '';
  const legacy = <T,>(v: T, fresh: T) => (saved ? v : fresh);
  return {
    skin: col('skin'),
    build: oneOf(BUILDS, x.build, legacy('regular', d.build)),
    face: oneOf(FACE_SHAPES, x.face, legacy('square', d.face)),
    ears: oneOf(EARS, x.ears, legacy('medium', d.ears)),
    cheeks: oneOf(CHEEKS, x.cheeks, legacy('plain', d.cheeks)),
    freckles: typeof x.freckles === 'boolean' ? x.freckles : legacy(false, d.freckles),
    mark: oneOf(MARKS, x.mark, legacy('none', d.mark)),
    hair: oneOf(HAIR_STYLES, OLD_HAIR[x.hair as string] ?? x.hair, d.hair),
    hairColor: col('hairColor'),
    hairJewel: oneOf(HAIR_JEWELS, x.hairJewel, legacy(oldHat === 'flower' ? 'gajra' : 'none', d.hairJewel)),
    eyes: oneOf(EYE_SHAPES, x.eyes, d.eyes),
    eyeColor: col('eyeColor'),
    brows: oneOf(BROW_STYLES, x.brows, legacy('soft', d.brows)),
    nose: oneOf(NOSES, x.nose, d.nose),
    noseRing: oneOf(NOSE_RINGS, x.noseRing, legacy('none', d.noseRing)),
    mouth: oneOf(MOUTHS, x.mouth, legacy('medium', d.mouth)),
    glasses: oneOf(GLASSES, x.glasses, d.glasses),
    glassesColor: col('glassesColor'),
    facialHair: oneOf(FACIAL_HAIR, x.facialHair, d.facialHair),
    headwear: oneOf(HEADWEAR, OLD_HEADWEAR[oldHat] ?? oldHat, legacy('none', d.headwear)),
    hatColor: col('hatColor'),
    earrings: oneOf(EARRINGS, x.earrings, legacy('none', d.earrings)),
    necklace: oneOf(NECKLACES, x.necklace, legacy('none', d.necklace)),
    bangles: oneOf(BANGLES, x.bangles, legacy('none', d.bangles)),
    mehendi: typeof x.mehendi === 'boolean' ? x.mehendi : legacy(false, d.mehendi),
    outfit: oneOf(OUTFITS, OLD_OUTFIT[x.outfit as string] ?? x.outfit, d.outfit),
    outfitColor: col('outfitColor'),
    accent: col('accent', x.inner),
    fabric: oneOf(FABRICS, x.fabric, legacy('plain', d.fabric)),
    pants: col('pants'),
    footwear: oneOf(FOOTWEAR, x.footwear, d.footwear),
    shoes: col('shoes'),
  };
}

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const maybe = <T,>(p: number, yes: () => T, no: T) => (Math.random() < p ? yes() : no);

/** "Surprise me": a random look that hangs together (jewellery and beards follow the outfit). */
export function randomAvatar(): Avatar {
  const outfit = pick(OUTFITS);
  const draped = ['saree', 'lehenga', 'anarkali', 'salwar', 'kurti'].includes(outfit);
  const headwear = maybe(0.4, () => pick(draped ? (['dupatta', 'hijab'] as const) : (['dastar', 'patka', 'pagri', 'gandhiTopi', 'taqiyah'] as const)), 'none' as Headwear);
  return {
    skin: pick(SKIN_TONES),
    build: pick(BUILDS),
    face: pick(FACE_SHAPES),
    ears: pick(EARS),
    cheeks: pick(CHEEKS),
    freckles: Math.random() < 0.1,
    mark: draped ? pick(['none', 'bindi', 'fancyBindi', 'mole'] as const) : pick(['none', 'none', 'tilak', 'mole'] as const),
    hair: draped ? pick(['long', 'choti', 'braids', 'bun', 'ponytail', 'wavy', 'bob'] as const) : pick(['short', 'sidePart', 'quiff', 'curls', 'bald'] as const),
    hairColor: Math.random() < 0.85 ? pick(HAIR_COLORS.slice(0, 6)) : pick(HAIR_COLORS),
    hairJewel: draped ? pick(HAIR_JEWELS) : 'none',
    eyes: pick(EYE_SHAPES),
    eyeColor: pick(EYE_COLORS),
    brows: pick(BROW_STYLES),
    nose: pick(NOSES),
    noseRing: draped ? pick(NOSE_RINGS) : 'none',
    mouth: pick(MOUTHS),
    glasses: maybe(0.3, () => pick(GLASSES.slice(1)), 'none' as Glasses),
    glassesColor: pick(FRAME_COLORS),
    facialHair: draped ? 'none' : maybe(0.65, () => pick(FACIAL_HAIR.slice(1)), 'none' as FacialHair),
    headwear,
    hatColor: pick(HAT_COLORS),
    earrings: draped ? pick(EARRINGS.slice(1)) : maybe(0.2, () => 'studs' as Earrings, 'none' as Earrings),
    necklace: draped ? pick(NECKLACES) : maybe(0.25, () => pick(['chain', 'mala'] as const), 'none' as Necklace),
    bangles: draped ? pick(BANGLES.slice(1)) : maybe(0.3, () => 'kada' as Bangles, 'none' as Bangles),
    mehendi: draped && Math.random() < 0.35,
    outfit,
    outfitColor: pick(OUTFIT_COLORS),
    accent: pick(ACCENT_COLORS),
    fabric: pick(FABRICS),
    pants: pick(PANTS_COLORS),
    footwear: pick(FOOTWEAR),
    shoes: pick(SHOE_COLORS),
  };
}

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const x = amt < 0 ? v * (1 + amt) : v + (255 - v) * amt;
    return Math.max(0, Math.min(255, Math.round(x)));
  };
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
