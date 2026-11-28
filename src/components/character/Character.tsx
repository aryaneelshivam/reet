import { Buddy, type BuddyProps } from '../buddy/Buddy';
import type { CharacterConfig } from '../../lib/types';

type Props = Omit<BuddyProps, 'avatar'> & {
  /** the companion (or a preview of one): drawn from its avatar */
  look: Pick<CharacterConfig, 'avatar'>;
};

/** The companion: a person built in the Create Avatar editor (src/components/buddy). */
export function Character({ look, ...rest }: Props) {
  return <Buddy avatar={look.avatar} {...rest} />;
}
