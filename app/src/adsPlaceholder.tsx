import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { C } from './theme';
import { holdPopups } from './ui';

// Stand-ins shown where Google ads cannot run: the web development server and
// Expo Go, while ads are switched on (the published web app shows none; see
// canShowAds in ads.tsx). They are labelled as placeholders and earn nothing;
// they exist so the ad slots and the remove-ads flow can be tried without a
// native build.

let open: ((done: () => void, long: boolean) => void) | null = null;

export const LONG_AD_SECONDS = 30;

export function requestPlaceholderInterstitial(onShow?: () => void): Promise<void> {
  return new Promise((done) => {
    if (!open) return done();
    onShow?.();
    open(done, false);
  });
}

// The long ad: covers the whole screen and can be skipped after 30 seconds.
export function requestPlaceholderLongAd(onShow?: () => void): Promise<void> {
  return new Promise((done) => {
    if (!open) return done();
    onShow?.();
    open(done, true);
  });
}

export function PlaceholderBanner({ onRemoveAds }: { onRemoveAds: () => void }) {
  return (
    <Pressable style={s.banner} onPress={onRemoveAds} accessibilityRole="button">
      <Text style={s.tag}>AD</Text>
      <Text style={s.bannerText} numberOfLines={1}>Ad placeholder. Google ads appear here in the phone app.</Text>
      <Text style={s.link}>Remove ads</Text>
    </Pressable>
  );
}

export function PlaceholderInterstitialHost({ onRemoveAds }: { onRemoveAds: () => void }) {
  const [done, setDone] = useState<(() => void) | null>(null);
  const [left, setLeft] = useState(0);
  const [long, setLong] = useState(false);

  useEffect(() => {
    open = (d, isLong) => {
      setLong(isLong);
      setLeft(isLong ? LONG_AD_SECONDS : 3);
      setDone(() => d);
    };
    return () => {
      open = null;
    };
  }, []);

  useEffect(() => {
    if (done) return holdPopups();
  }, [done]);

  useEffect(() => {
    if (!done || left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [done, left]);

  const close = () => {
    done?.();
    setDone(null);
  };

  return (
    <Modal visible={!!done} transparent animationType="fade" onRequestClose={() => { if (left <= 0) close(); }}>
      <View style={[s.backdrop, long && s.full]}>
        <View style={[s.sheet, long && s.fullSheet]}>
          <Text style={s.tag}>AD</Text>
          {long && <Text style={s.count}>{left > 0 ? left : '✓'}</Text>}
          <Text style={s.title}>{long ? 'Long ad placeholder' : 'Full-screen ad placeholder'}</Text>
          <Text style={s.body}>
            {long
              ? `In the phone app a Google video ad fills the screen here. You can skip after ${LONG_AD_SECONDS} seconds.`
              : 'In the phone app a Google ad plays here between games.'}
          </Text>
          <Pressable
            style={s.primary}
            onPress={() => {
              close();
              onRemoveAds();
            }}>
            <Text style={s.primaryText}>Remove ads forever</Text>
          </Pressable>
          <Pressable style={[s.secondary, left > 0 && { opacity: 0.5 }]} disabled={left > 0} onPress={close}>
            <Text style={s.secondaryText}>{left > 0 ? `Skip in ${left}` : 'Skip'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 50,
    backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line,
  },
  tag: {
    color: C.bg, backgroundColor: C.dim, fontSize: 12, fontWeight: '800', paddingHorizontal: 4,
    paddingVertical: 1, borderRadius: 3, overflow: 'hidden', alignSelf: 'center',
  },
  bannerText: { color: C.dim, fontSize: 14, flex: 1 },
  link: { color: C.violet, fontSize: 14, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(5,7,20,0.92)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  full: { backgroundColor: C.bg, padding: 0 },
  fullSheet: { flex: 1, maxWidth: 480, borderRadius: 0, backgroundColor: C.bg, justifyContent: 'center' },
  count: { color: C.accent, fontSize: 72, fontWeight: '900', textAlign: 'center' },
  sheet: { backgroundColor: C.card, borderRadius: 16, padding: 24, width: '100%', maxWidth: 360, gap: 12 },
  title: { color: C.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  body: { color: C.dim, fontSize: 16, textAlign: 'center', marginBottom: 8 },
  primary: { backgroundColor: C.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: '#1a1300', fontWeight: '800', fontSize: 16 },
  secondary: { borderRadius: 10, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: C.line },
  secondaryText: { color: C.text, fontWeight: '600' },
});
