/**
 * Face-shape geometry, in the head's "portrait" coordinates (head about 96 wide, centred on
 * x 120, eyes at y 80, chin near y 126–132). The eyes, nose and mouth sit in the same place on
 * every shape; ears, cheeks, earrings, glasses arms and the chin follow the shape.
 */
import type { FaceShape } from './avatar';

export interface FaceGeo {
  /** outline, used to draw the head and to clip cheeks and beards to it */
  path: string;
  /** distance from the centre line to each ear */
  earX: number;
  /** distance from the centre line to each cheek (blush, freckles, dimples) */
  cheekX: number;
  /** bottom of the chin */
  jawY: number;
}

const rect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
const ellipse = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

export const FACES: Record<FaceShape, FaceGeo> = {
  square: { path: rect(72, 30, 96, 96, 32), earX: 48, cheekX: 32, jawY: 126 },
  round: { path: ellipse(120, 79, 49, 49), earX: 48, cheekX: 31, jawY: 128 },
  oval: { path: ellipse(120, 80, 44, 52), earX: 43.5, cheekX: 29, jawY: 132 },
  heart: { path: 'M72 62 C72 36 92 30 120 30 C148 30 168 36 168 62 C168 98 146 126 120 129 C94 126 72 98 72 62 Z', earX: 47, cheekX: 28, jawY: 129 },
  long: { path: rect(76, 26, 88, 104, 30), earX: 44, cheekX: 29, jawY: 130 },
  wide: { path: rect(68, 34, 104, 92, 38), earX: 52, cheekX: 34, jawY: 126 },
};

/**
 * Everything below the cheeks and the moustache line: a beard is the (slightly enlarged) face
 * clipped to this. Sideburns run down from the ears; the cheeks above stay bare.
 */
export const BEARD_ZONE = 'M20 88 L78 88 C80 100 88 108 99 108 C108 105 113 102 120 102 C127 102 132 105 141 108 C152 108 160 100 162 88 L220 88 L220 230 L20 230 Z';
