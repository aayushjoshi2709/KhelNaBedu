import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, useSyncExternalStore } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, BackHandler, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Vibration, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './text';
import { Icon, type IconName } from './icons';
import { ART, C, FRAMES, MAX_W } from './theme';
import { useLayout } from './layout';

// useAndroidBack runs onBack for Android's back button or back swipe, which
// otherwise closes the app. null leaves the button alone. A pop-up that is open
// takes the press first. The web build has no such button.
export function useAndroidBack(onBack: (() => void) | null) {
  const latest = useRef(onBack);
  latest.current = onBack;
  const on = !!onBack;
  useEffect(() => {
    if (Platform.OS !== 'android' || !on) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current?.();
      return true;
    });
    return () => sub.remove();
  }, [on]);
}

// useReducedMotion is whether the person has asked their device for less
// movement. Nothing that only decorates should move then.
export function useReducedMotion() {
  const [less, setLess] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setLess).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setLess);
    return () => sub?.remove();
  }, []);
  return less;
}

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
  icon?: IconName; // drawn in place of the label, which is then only read out
  say?: string; // read out instead of the label; start it with the label's words
};

export function Btn({ label, onPress, kind = 'primary', disabled, busy, small, big, style, icon, say }: BtnProps) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={say ?? label}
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
      ) : icon ? (
        <Icon name={icon} size={20} color={kind === 'primary' ? C.onAccent : C.text} />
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
// onOffline: offered beside the bar while there is no connection.
export function ConnBar({ online, onOffline }: { online: boolean; onOffline?: () => void }) {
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
      {down && onOffline && (
        <Tap style={s.connAction} onPress={onOffline} hitSlop={10} accessibilityRole="button">
          <Text style={s.connActionText}>Play offline</Text>
        </Tap>
      )}
    </View>
  );
}

// iOS shows one pop-up at a time: a second one asked for while another is in
// front is dropped for good, with no error. So pop-ups (and full-screen ads)
// count themselves here, and one that arrives by itself, such as a friend's
// invite, waits its turn.
let popups = 0;
const popupWatchers = new Set<() => void>();
export function holdPopups() {
  popups++;
  popupWatchers.forEach((w) => w());
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    popups--;
    popupWatchers.forEach((w) => w());
  };
}

export const popupUp = () => popups > 0;

const watchPopups = (look: () => void) => {
  popupWatchers.add(look);
  return () => {
    popupWatchers.delete(look);
  };
};
// True while any pop-up is up, for what should wait until it is out of the way.
export const useCovered = () => useSyncExternalStore(watchPopups, popupUp, popupUp);

// True from the moment a waiting pop-up may show until it is closed. After
// another one closes it allows a moment for that one to finish going away.
function useTurn(waiting: boolean) {
  const [turn, setTurn] = useState(false);
  useEffect(() => {
    if (!waiting) return setTurn(false);
    let t: ReturnType<typeof setTimeout> | undefined;
    const look = (wait: number) => {
      clearTimeout(t);
      if (popups > 0) return;
      if (wait) t = setTimeout(() => setTurn(true), wait);
      else setTurn(true);
    };
    const changed = () => look(450);
    popupWatchers.add(changed);
    look(0);
    return () => {
      popupWatchers.delete(changed);
      clearTimeout(t);
    };
  }, [waiting]);
  return waiting && turn;
}

// Bottom sheet. Tapping outside closes it.
// A pop-up that fits the screen it is on: a sheet that slides up from the
// bottom on a phone, a centred dialog with a close button on anything wider.
// For a field near the end of a sheet: while it is typed in, the sheet keeps
// its end in view, so the keyboard does not cover the field and the button
// under it.
export const SheetKeepEnd = createContext<(on: boolean) => void>(() => {});

// True inside the pop-up of a sheet, for a second sheet opened from it (`over`).
const Stacked = createContext(false);

export function Sheet({
  visible: wanted,
  onClose,
  children,
  tall,
  footer,
  waitsTurn,
  restKey,
  over,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
  footer?: ReactNode; // buttons that stay in view under the scrolling part
  waitsTurn?: boolean; // opens by itself: show only when no other pop-up is in front
  // For one that opens by itself, saying what it asks: as it appears, and when
  // that changes, it takes no press for a moment, so that a tap meant for what
  // was there does nothing.
  restKey?: string;
  over?: ReactNode; // sheets opened from this one, which lie on top of it
}) {
  const { mid, height } = useLayout();
  const short = height < 500; // a phone held sideways: a dialog takes all it can
  const turn = useTurn(!!waitsTurn && wanted);
  const visible = waitsTurn ? turn : wanted;
  useEffect(() => {
    if (visible) return holdPopups();
  }, [visible]);
  const [armed, setArmed] = useState<string>();
  useEffect(() => {
    if (!visible || restKey === undefined) return setArmed(undefined);
    const t = setTimeout(() => setArmed(restKey), 800);
    return () => clearTimeout(t);
  }, [visible, restKey]);
  const resting = restKey !== undefined && armed !== restKey;
  const close = () => {
    if (!resting) onClose();
  };
  // What rests lets a press through to the backdrop, so one that began while
  // it rested must not count there either, however long it is held.
  const early = useRef(false);
  const outside = {
    onPressIn: () => {
      early.current = resting;
    },
    onPress: () => {
      if (!early.current) close();
      early.current = false;
    },
  };
  // Nothing is set once rested: 'auto' would keep a closing pop-up pressable on
  // the web, where its holder is what stops taking presses.
  const rests = resting && ({ pointerEvents: 'none' } as const);
  // On iOS a second sheet is a layer in the first one's pop-up, not a pop-up of
  // its own: two of those closing in the same instant, as they do when something
  // is picked from the second, leave an unseen one behind that takes every tap.
  const layer = useContext(Stacked) && Platform.OS === 'ios';
  const rise = useRef(new Animated.Value(0)).current;
  const [up, setUp] = useState(false); // the layer is drawn, also while it leaves
  const calm = useReducedMotion();
  if (layer && visible && !up) setUp(true);
  useEffect(() => {
    if (!up) return;
    const move = Animated.timing(rise, { toValue: visible ? 1 : 0, duration: calm ? 0 : 250, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    move.start(({ finished }) => finished && !visible && setUp(false));
    return () => move.stop();
  }, [up, visible]);
  // A pop-up taller than the screen scrolls, so nothing in it is ever out of
  // reach on a small phone. Tall pop-ups lay out their own lists and are left
  // alone.
  // box is the height of the scrolling part and inner of what it holds. As a
  // dialog, a body that really scrolls starts below the close button, so that
  // rows never pass under it; one that fits keeps the tighter top.
  const [box, setBox] = useState(0);
  const [inner, setInner] = useState(0);
  const scrolls = inner > box + 1;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const following = useRef(false);
  const later = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showEnd = () => {
    if (!following.current) return;
    // We are told of a new height before the keyboard has finished moving the
    // view to it: scroll once it has.
    clearTimeout(later.current);
    later.current = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 350);
  };
  const [keepEnd] = useState(() => (on: boolean) => {
    following.current = on;
    showEnd();
  });
  const body = tall ? (
    children
  ) : (
    <ScrollView
      ref={scroller}
      style={[s.sheetScroll, mid && scrolls && s.dialogScrolls]}
      contentContainerStyle={s.sheetBody}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      bounces={false}
      onLayout={(e) => {
        setBox(e.nativeEvent.layout.height); // the keyboard came or went
        showEnd();
      }}
      onContentSizeChange={(_, h) => {
        setInner(h); // an error line pushed the button down
        showEnd();
      }}>
      <SheetKeepEnd.Provider value={keepEnd}>{children}</SheetKeepEnd.Provider>
    </ScrollView>
  );
  const panel = mid ? (
    <KeyboardAvoidingView style={[s.dialogWrap, short && { padding: 8 }]} behavior="padding">
      <Pressable style={[StyleSheet.absoluteFill, s.backdrop]} {...outside} accessibilityLabel="Close" />
      <View style={[s.dialog, tall && { height: '70%' }, short && { maxHeight: '100%' }, rests]}>
        <Pressable onPress={close} hitSlop={8} style={s.dialogClose} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="close" size={20} color={C.dim} />
        </Pressable>
        {body}
        {footer}
      </View>
    </KeyboardAvoidingView>
  ) : (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Pressable style={s.backdrop} {...outside} accessibilityLabel="Close" />
      <Animated.View
        style={[s.sheet, tall && { height: '62%' }, rests, layer && { transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }]}>
        <View style={s.grab} />
        {body}
        {footer}
      </Animated.View>
    </KeyboardAvoidingView>
  );
  if (layer) {
    return up ? (
      <Animated.View accessibilityViewIsModal pointerEvents={visible ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: rise }]}>
        {panel}
      </Animated.View>
    ) : null;
  }
  return (
    <Modal visible={visible} transparent animationType={mid ? 'fade' : 'slide'} onRequestClose={close} statusBarTranslucent>
      {panel}
      {!!over && <Stacked.Provider value={true}>{over}</Stacked.Provider>}
    </Modal>
  );
}

// Block a player, with the option to report them: the same question wherever
// it is asked (the table, a request, a friend, someone played with).
export function BlockAsk({ name, note, onBlock, onCancel }: { name: string; note: string; onBlock: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <>
      <Text style={ui.h1}>Block {name}?</Text>
      <Text style={ui.dim}>{note}</Text>
      <Text style={ui.caption}>Report them too? (optional)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[
          ['rude', 'Rude or abusive'],
          ['inappropriate', 'Inappropriate'],
          ['spam', 'Spam'],
        ].map(([id, label]) => (
          <Tap
            key={id}
            onPress={() => setReason(reason === id ? '' : id)}
            accessibilityRole="button"
            accessibilityState={{ selected: reason === id }}
            style={[ui.pill, { backgroundColor: reason === id ? C.violetTint : C.cardHi, borderWidth: 1.5, borderColor: reason === id ? C.violet : C.line, paddingVertical: 8, paddingHorizontal: 16 }]}>
            <Text style={[ui.pillText, { color: reason === id ? C.text : C.dim }]}>{label}</Text>
          </Tap>
        ))}
      </View>
      <Btn big kind="danger" label={reason ? 'Block and report' : 'Block'} onPress={() => onBlock(reason)} />
      <Btn kind="text" label="Cancel" onPress={onCancel} />
    </>
  );
}

// A choice that is on or off. The whole row is the switch.
export function ToggleRow({ title, note, on, disabled, onPress }: { title: string; note: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  // On the web a switch is worked with Space too, which react-native-web only
  // does for buttons.
  const space: Pick<PressableProps, 'onKeyDown'> = Platform.OS !== 'web' ? {} : {
    onKeyDown: (e) => {
      if (e.nativeEvent.key !== ' ' || disabled) return;
      e.preventDefault(); // or the pop-up scrolls instead
      if (!e.nativeEvent.repeat) onPress();
    },
  };
  return (
    <Tap
      {...space}
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.toggle, pressed && { backgroundColor: C.hi }, disabled && { opacity: 0.5 }]}>
      <View style={{ flex: 1 }}>
        <Text style={ui.h2}>{title}</Text>
        <Text style={ui.dim}>{note}</Text>
      </View>
      <View style={[s.track, on && s.trackOn]}>
        <View style={s.knob} />
      </View>
    </Tap>
  );
}

// Shows or hides what is typed in a password field; it sits at the field's end.
export function ShowToggle({ show, onPress }: { show: boolean; onPress: () => void }) {
  return (
    <Tap style={s.show} onPress={onPress} hitSlop={14} accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'}>
      <Text style={s.showText}>{show ? 'Hide' : 'Show'}</Text>
    </Tap>
  );
}

// Marks a favourite friend on the corner of their picture, wherever they are listed.
export function FavBadge() {
  return (
    <View style={s.favBadge}>
      <Icon name="star" size={12} color={C.accent} />
    </View>
  );
}

// The "Close" under a pop-up's buttons. The sheet form needs it; the dialog
// form has its own close button, and a second one only takes up room.
export function SheetClose({ onPress }: { onPress: () => void }) {
  const { mid } = useLayout();
  return mid ? null : <Btn kind="text" label="Close" onPress={onPress} />;
}

export const ui = StyleSheet.create({
  input: {
    backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12, color: C.text,
    paddingHorizontal: 16, height: 52, fontSize: 16,
  },
  // One border for every card: thin all round, with no heavier bottom edge.
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.line },
  // A card laid out as a row: a picture or icon, words, then what can be done.
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: C.line },
  // The large box a code is typed into.
  codeInput: {
    backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12, color: C.text, height: 64,
    fontSize: 32, fontWeight: '800', textAlign: 'center', letterSpacing: 8,
    paddingVertical: 0, // Android pads a field, which cuts letters this tall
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
    // Android draws pop-ups behind its navigation bar; 56 clears the one with
    // three buttons (48), so the last line can be seen and pressed.
    backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingBottom: Platform.OS === 'android' ? 56 : 24,
    paddingTop: 12, gap: 12, width: '100%', maxWidth: MAX_W, alignSelf: 'center', borderTopWidth: 1, borderColor: C.line,
    marginTop: -24, maxHeight: '92%',
  },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: C.line },
  track: { width: 46, height: 28, borderRadius: 14, padding: 3, borderWidth: 1, borderColor: C.lineHi, backgroundColor: C.cardHi, alignItems: 'flex-start' },
  trackOn: { backgroundColor: ART[0], borderColor: ART[0], alignItems: 'flex-end' },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.text },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetBody: { gap: 12 },
  dialogScrolls: { marginTop: 28 }, // clears the close button (12 + 36 from the top; the dialog pads 28)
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
  connAction: { borderRadius: 999, borderWidth: 1.5, borderColor: C.bad, paddingHorizontal: 12, paddingVertical: 3 },
  connActionText: { color: C.text, fontSize: 14, fontWeight: '800' },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: C.lineHi, alignSelf: 'center', marginBottom: 6 },
  show: { position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' },
  showText: { color: C.violet, fontWeight: '700', fontSize: 14 },
  favBadge: { position: 'absolute', right: -4, top: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
});
