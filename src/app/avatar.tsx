import { router } from 'expo-router';
import { AvatarBuilder } from '../components/avatar/AvatarBuilder';
import { toast } from '../components/ui';
import { setState, useStore } from '../lib/store';

/** Settings → Customize look: edit the companion's avatar. DONE saves, the X discards. */
export default function AvatarScreen() {
  const avatar = useStore((s) => s.character.avatar);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  return (
    <AvatarBuilder
      initial={avatar}
      title="Edit look"
      onClose={close}
      onDone={(next) => {
        setState((s) => ({ character: { ...s.character, avatar: next, style: 'buddy' } }));
        toast('Looking good!', 'heart');
        close();
      }}
    />
  );
}
