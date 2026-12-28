import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from './icons';
import { useInstall } from './install';
import { Text } from './text';
import { C } from './theme';
import { Tap } from './ui';

// "Install app", shown only while the browser can install it (see install.ts).
export function InstallButton({ style }: { style?: StyleProp<ViewStyle> }) {
  const { can, install } = useInstall();
  if (!can) return null;
  return (
    <Tap
      onPress={install}
      accessibilityRole="button"
      accessibilityLabel="Install app"
      hitSlop={8}
      style={({ pressed }) => [s.pill, pressed && { backgroundColor: C.hi }, style]}>
      <Icon name="download" size={18} color={C.violet} />
      <Text style={s.text}>Install app</Text>
    </Tap>
  );
}

const s = StyleSheet.create({
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1,
    borderColor: C.lineHi, backgroundColor: C.card,
  },
  text: { color: C.text, fontSize: 14, fontWeight: '800' },
});
