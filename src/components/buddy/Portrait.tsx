import { memo } from 'react';
import Svg from 'react-native-svg';
import type { Avatar } from './avatar';
import { ArmArt, BackArt, BodyArt, HeadArt, NEUTRAL_FACE } from './parts';

/** A still, single-layer drawing of an avatar, for option tiles: the head, the outfit, or the feet. */
export const Portrait = memo(function Portrait({ avatar, size, frame = 'head' }: { avatar: Avatar; size: number; frame?: 'head' | 'body' | 'feet' }) {
  // head: hair to shoulders · body: chin to feet (outfits run long) · feet: shins and footwear
  const viewBox = frame === 'head' ? '60 2 120 120' : frame === 'feet' ? '72 160 96 96' : '30 58 180 180';
  return (
    <Svg width={size} height={size} viewBox={viewBox}>
      <BackArt a={avatar} />
      <BodyArt a={avatar} />
      <ArmArt a={avatar} />
      <HeadArt a={avatar} face={NEUTRAL_FACE} />
    </Svg>
  );
});
