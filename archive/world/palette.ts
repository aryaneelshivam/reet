export type TimeOfDay = 'day' | 'sunset' | 'night';

export function timeOfDay(d = new Date()): TimeOfDay {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 7 && h < 17.5) return 'day';
  if ((h >= 17.5 && h < 20) || (h >= 5.5 && h < 7)) return 'sunset';
  return 'night';
}

export const NEXT_TIME: Record<TimeOfDay, TimeOfDay> = { day: 'sunset', sunset: 'night', night: 'day' };

export interface Palette {
  skyTop: string;
  skyBottom: string;
  /** soft watercolour blooms washed into the sky */
  washA: string;
  washB: string;
  wash: number;
  fog: string;
  light: string;
  lightIntensity: number;
  lightPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /** 0..1: how much the few warm lights (saucer windows, fireflies) show */
  glow: number;
  stars: number;
  fireflies: number;
  cloud: string;
  orb: string;
}

/** Muted, chalky pastels: like a watercolour wash over soft clay. Night stays dusky blue, never black. */
export const PALETTE: Record<TimeOfDay, Palette> = {
  day: {
    skyTop: '#bcd8ec',
    skyBottom: '#fbeadc',
    washA: '#f4cdd6',
    washB: '#d4e6cf',
    wash: 0.5,
    fog: '#f5ebe2',
    light: '#fff4e8',
    lightIntensity: 1.9,
    lightPos: [4, 7, 6],
    hemiSky: '#f3f0ff',
    hemiGround: '#d9cbb8',
    hemiIntensity: 1.35,
    glow: 0.15,
    stars: 0,
    fireflies: 0,
    cloud: '#ffffff',
    orb: '#f3c9c0',
  },
  sunset: {
    skyTop: '#b8b3da',
    skyBottom: '#f6c6b4',
    washA: '#f2a9b4',
    washB: '#f7dca6',
    wash: 0.55,
    fog: '#ecd0c8',
    light: '#ffc9a8',
    lightIntensity: 1.6,
    lightPos: [6, 3, 3],
    hemiSky: '#e6dcff',
    hemiGround: '#c9a896',
    hemiIntensity: 1.2,
    glow: 0.6,
    stars: 0.25,
    fireflies: 0.4,
    cloud: '#ffe6e0',
    orb: '#e9b8c8',
  },
  night: {
    skyTop: '#3d4778',
    skyBottom: '#8381b0',
    washA: '#6f6aa8',
    washB: '#5f84a8',
    wash: 0.45,
    fog: '#5d5f8f',
    light: '#c9d3ff',
    lightIntensity: 1.1,
    lightPos: [-4, 6, 4],
    hemiSky: '#a9b2e6',
    hemiGround: '#5a5378',
    hemiIntensity: 1.1,
    glow: 1,
    stars: 0.8,
    fireflies: 1,
    cloud: '#b9b8e0',
    orb: '#b8b2e3',
  },
};
