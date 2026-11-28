import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { type, useTheme } from '../theme';

/** Padded content inside a Section. */
export function Pad({ children, first }: { children: ReactNode; first?: boolean }) {
  const t = useTheme();
  return <View style={{ padding: 16, gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: t.border }}>{children}</View>;
}

export function Label({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[type.small, { color: t.sub, fontWeight: '600' }]}>{children}</Text>;
}

export function Note({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[type.small, { color: t.sub }]}>{children}</Text>;
}
