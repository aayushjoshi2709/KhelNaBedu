import { StyleSheet, View } from 'react-native';
import { AD_UNITS } from './config';
import { C } from './theme';
import {
  PlaceholderBanner,
  PlaceholderInterstitialHost,
  requestPlaceholderInterstitial,
  requestPlaceholderLongAd,
} from './adsPlaceholder';

// Google Mobile Ads (AdMob). The native module is present in a development
// or release build; in Expo Go it is missing and placeholders are used.
// Until your own ad unit ids are configured, Google's test units are served.
let gma: any = null;
try {
  gma = require('react-native-google-mobile-ads');
  gma.default().initialize();
} catch {
  gma = null;
}

let ready: any = null;

function preload() {
  if (!gma) return;
  const ad = gma.InterstitialAd.createForAdRequest(AD_UNITS.interstitial ?? gma.TestIds.INTERSTITIAL);
  ad.addAdEventListener(gma.AdEventType.LOADED, () => (ready = ad));
  ad.load();
}
preload();

// Shows a full-screen ad if one has loaded; resolves when it is dismissed.
export function showInterstitial(): Promise<void> {
  if (!gma) return requestPlaceholderInterstitial();
  if (!ready) return Promise.resolve();
  const ad = ready;
  ready = null;
  return new Promise((done) => {
    const finish = () => {
      preload();
      done();
    };
    ad.addAdEventListener(gma.AdEventType.CLOSED, finish);
    ad.addAdEventListener(gma.AdEventType.ERROR, finish);
    ad.show();
  });
}

// The long ad is a Google "rewarded interstitial": a full-screen video of up
// to about 30 seconds. Google draws its own countdown and close button, and
// its policy does not allow an app to cover an ad with its own timer or to
// block the close button, so the exact length and when it can be closed are
// Google's, not ours.
let readyLong: any = null;

function preloadLong() {
  if (!gma?.RewardedInterstitialAd) return;
  const ad = gma.RewardedInterstitialAd.createForAdRequest(AD_UNITS.long ?? gma.TestIds.REWARDED_INTERSTITIAL);
  ad.addAdEventListener(gma.RewardedAdEventType.LOADED, () => (readyLong = ad));
  ad.load();
}
preloadLong();

export function showLongAd(): Promise<void> {
  if (!gma) return requestPlaceholderLongAd();
  if (!readyLong) return showInterstitial(); // nothing loaded: fall back to the short ad
  const ad = readyLong;
  readyLong = null;
  return new Promise((done) => {
    const finish = () => {
      preloadLong();
      done();
    };
    ad.addAdEventListener(gma.AdEventType.CLOSED, finish);
    ad.addAdEventListener(gma.AdEventType.ERROR, finish);
    ad.show();
  });
}

export function Banner({ onRemoveAds }: { onRemoveAds: () => void }) {
  if (!gma) return <PlaceholderBanner onRemoveAds={onRemoveAds} />;
  return (
    <View style={s.wrap}>
      <gma.BannerAd
        unitId={AD_UNITS.banner ?? gma.TestIds.BANNER}
        size={gma.BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
      />
    </View>
  );
}

export function InterstitialHost(props: { onRemoveAds: () => void }) {
  return gma ? null : <PlaceholderInterstitialHost {...props} />;
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line },
});
