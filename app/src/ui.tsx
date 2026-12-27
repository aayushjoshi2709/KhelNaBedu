import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Vibration, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './text';
import { Icon, type IconName } from './icons';
import { C, FRAMES, MAX_W } from './theme';
import { useLayout } from './layout';

// A short tick on Android when something is pressed. iOS has no short
// vibration without a native module, and the web has none at all.
export function haptic() {
  if (Platform.OS === 'android') Vibration.vibrate(8);
}

// Pressable with feedback built in: a tick on phones, and a dimmed pressed
// state unless the caller draws its own (by passing style as a function).
export function Tap({ style, onPressIn, ...rest }: PressableProps) {
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        haptic();
        onPressIn?.(e);
      }}
      style={(state) => (typeof style === 'function' ? style(state) : [style, state.pressed && { opacity: 0.6 }])}
    />
  );
}

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger' | 'text';
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
  big?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Btn({ label, onPress, kind = 'primary', disabled, busy, small, big, style }: BtnProps) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={small ? 6 : 2}
      onPressIn={haptic}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        s.btn,
        small && s.small,
        big && s.big,
        kind === 'primary' && s.primary,
        kind === 'ghost' && s.ghost,
        kind === 'danger' && s.danger,
        off && { opacity: 0.45 },
        pressed && kind === 'primary' && { borderBottomWidth: 1, transform: [{ translateY: 2 }] },
        pressed && kind !== 'primary' && { backgroundColor: C.hi },
        style,
      ]}>
      {busy ? (
        <ActivityIndicator color={kind === 'primary' ? C.onAccent : C.text} />
      ) : (
        <Text
          numberOfLines={1}
          style={[
            s.label,
            small && { fontSize: 14 },
            kind === 'primary' && { color: C.onAccent },
            kind === 'text' && { color: C.violet },
            kind === 'danger' && { color: C.bad },
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

// `frame` is a shop frame id: a coloured ring drawn inside the avatar's own
// size, so a framed avatar takes the same room as a plain one.
export function Avatar({ name, color, size = 36, style, frame }: { name: string; color: string; size?: number; style?: StyleProp<ViewStyle>; frame?: string }) {
  const f = frame ? FRAMES[frame] : undefined;
  const w = Math.max(2, Math.round(size * 0.07));
  const face = (d: number) => (
    <View style={[{ width: d, height: d, borderRadius: d, backgroundColor: color }, s.center, !f && style]}>
      <Text style={{ color: '#14162b', fontWeight: '900', fontSize: d * 0.42 }}>{name[0]?.toUpperCase()}</Text>
    </View>
  );
  if (!f) return face(size);
  const gap = f.outer ? w : 0;
  return (
    <View style={[{ width: size, height: size, borderRadius: size, borderWidth: w, borderColor: f.ring, backgroundColor: C.bg }, s.center, style]}>
      {f.outer ? (
        <View style={[{ width: size - 2 * w - 2, height: size - 2 * w - 2, borderRadius: size, borderWidth: gap, borderColor: f.outer }, s.center]}>
          {face(size - 4 * w - 6)}
        </View>
      ) : (
        face(size - 2 * w - 4)
      )}
    </View>
  );
}

// A rounded square in a soft tint with the icon in the full tint colour.
// Icon tiles are filled with their colour. By default the tint is a bright
// one and the icon is dark; `fill` is for deep cover colours (white icon);
// `solid` is for tiles that sit on a coloured cover (white icon, light wash).
export function IconTile({ icon, tint, size = 44, solid, fill }: { icon: IconName; tint: string; size?: number; solid?: boolean; fill?: boolean }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: solid ? 'rgba(255,255,255,0.22)' : tint }, s.center]}>
      <Icon name={icon} size={size * 0.56} color={solid || fill ? '#FFFFFF' : '#1B1030'} />
    </View>
  );
}

// Connection status strip, shown at the top of every screen. It waits a
// moment before appearing so a quick reconnect (or app start) does not flash,
// and confirms briefly when the connection is back.
export function ConnBar({ online }: { online: boolean }) {
  const [state, setState] = useState<'ok' | 'down' | 'back'>('ok');
  const wasDown = useRef(false);
  useEffect(() => {
    if (!online) {
      const t = setTimeout(() => {
        wasDown.current = true;
        setState('down');
      }, 1200);
      return () => clearTimeout(t);
    }
    if (!wasDown.current) return;
    wasDown.current = false;
    setState('back');
    const t = setTimeout(() => setState('ok'), 2000);
    return () => clearTimeout(t);
  }, [online]);
  if (state === 'ok') return null;
  const down = state === 'down';
  return (
    <View accessibilityLiveRegion="polite" style={[s.conn, { backgroundColor: down ? C.badTint : C.goodTint }]}>
      {down ? <ActivityIndicator size="small" color={C.bad} /> : <Icon name="check-circle" size={16} color={C.good} />}
      <Text style={[s.connText, { color: down ? C.bad : C.good }]}>{down ? 'No connection. Trying again…' : 'Back online'}</Text>
    </View>
  );
}

// Bottom sheet. Tapping outside closes it.
// A pop-up that fits the screen it is on: a sheet that slides up from the
// bottom on a phone, a centred dialog with a close button on anything wider.
export function Sheet({ visible, onClose, children, tall }: { visible: boolean; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const { mid } = useLayout();
  if (mid) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
        <KeyboardAvoidingView style={s.dialogWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={[StyleSheet.absoluteFill, s.backdrop]} onPress={onClose} accessibilityLabel="Close" />
          <View style={[s.dialog, tall && { height: '70%' }]}>
            <Pressable onPress={onClose} hitSlop={8} style={s.dialogClose} accessibilityRole="button" accessibilityLabel="Close">
              <Icon name="close" size={20} color={C.dim} />
            </Pressable>
            {children}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[s.sheet, tall && { height: '62%' }]}>
          <View style={s.grab} />
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const ui = StyleSheet.create({
  input: {
    backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12, color: C.text,
    paddingHorizontal: 16, height: 52, fontSize: 16,
  },
  card: {
    backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.line,
    borderBottomWidth: 3, borderBottomColor: C.edge,
  },
  // Spacing scale: 2, 4, 6, 8, 12, 16, 20, 24, 32. Cards pad 16, rows gap 12.
  // Type scale: 12 caption, 14 small, 16 body, 18 title, 24 heading, 34 display,
  // all in Poppins (see text.tsx).
  // Only text inputs use 16 (iOS zooms the page on smaller inputs), and game
  // pieces (dice, hands, big numerals) are sized as pictures, not text.
  display: { color: C.text, fontSize: 34, fontWeight: '900' },
  h1: { color: C.text, fontSize: 24, fontWeight: '800' },
  h2: { color: C.text, fontSize: 18, fontWeight: '700' },
  body: { color: C.text, fontSize: 16, fontWeight: '600' },
  dim: { color: C.dim, fontSize: 14, fontWeight: '600' },
  caption: { color: C.mute, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  pill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
});

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  btn: { borderRadius: 12, height: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  small: { height: 40, paddingHorizontal: 12, borderRadius: 10 },
  big: { height: 54 },
  primary: { backgroundColor: C.accent, borderBottomWidth: 3, borderBottomColor: C.accentEdge },
  ghost: { backgroundColor: C.cardHi, borderWidth: 1, borderColor: C.line },
  danger: { backgroundColor: C.badTint },
  label: { color: C.text, fontWeight: '800', fontSize: 16 },
  backdrop: { flex: 1, backgroundColor: 'rgba(4,6,16,0.72)' },
  sheet: {
    backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingBottom: 24,
    paddingTop: 12, gap: 12, width: '100%', maxWidth: MAX_W, alignSelf: 'center', borderTopWidth: 1, borderColor: C.line,
    marginTop: -24, maxHeight: '92%',
  },
  dialogWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: {
    backgroundColor: C.card, borderRadius: 24, padding: 24, paddingTop: 28, gap: 12, width: '100%', maxWidth: 520,
    maxHeight: '88%', borderWidth: 1, borderColor: C.line, overflow: 'hidden',
  },
  dialogClose: {
    position: 'absolute', top: 12, right: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: C.cardHi,
    alignItems: 'center', justifyContent: 'center', zIndex: 1,
  },
  conn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8 },
  connText: { fontSize: 14, fontWeight: '800' },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: C.lineHi, alignSelf: 'center', marginBottom: 6 },
});
