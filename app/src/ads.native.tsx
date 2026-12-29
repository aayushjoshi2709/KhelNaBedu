import { StyleSheet, View } from 'react-native';
import { AD_UNITS } from './config';
import { C } from './theme';
import { holdPopups } from './ui';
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
  gma.default(); // throws where the native module is missing
} catch {
  gma = null;
}

export const canShowAds = true;

let started: Promise<unknown> | null = null;

// Starts Google's SDK and loads the first full-screen ads. Called only once ads
// are to be shown, so while they are switched off none is asked for. Draw a
// Banner only after it resolves, so the rating limit below covers that too.
export function startAds(): Promise<unknown> {
  if (!gma) return Promise.resolve();
  if (!started) {
    const ads = gma.default();
    // Nothing rated above "teen" (which leaves out gambling and adult ads):
    // the app does not ask anyone's age.
    const chain: Promise<unknown> = ads
      .setRequestConfiguration({ maxAdContentRating: gma.MaxAdContentRating.T })
      .catch(() => {})
      .then(() => ads.initialize())
      .catch(() => {});
    chain.then(preload);
    chain.then(preloadLong);
    started = chain;
  }
  return started;
}

let ready: any = null;

function preload() {
  if (!gma) return;
  const ad = gma.InterstitialAd.createForAdRequest(AD_UNITS.interstitial ?? gma.TestIds.INTERSTITIAL);
  ad.addAdEventListener(gma.AdEventType.LOADED, () => (ready = ad));
  ad.load();
}

// Shows a loaded full-screen ad and resolves once it is gone, however that
// happens. Pop-ups that open by themselves wait for it (see holdPopups).
// onShow runs as the ad is about to open; not at all if there is no ad.
function present(ad: any, reload: () => void, onShow?: () => void): Promise<void> {
  return new Promise((done) => {
    const release = holdPopups();
    onShow?.();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      release();
      reload();
      done();
    };
    ad.addAdEventListener(gma.AdEventType.CLOSED, finish);
    ad.addAdEventListener(gma.AdEventType.ERROR, finish);
    try {
      ad.show()?.catch(finish); // an ad that cannot open must not hold pop-ups back
    } catch {
      finish();
    }
  });
}

// Shows a full-screen ad if one has loaded; resolves when it is dismissed.
export function showInterstitial(onShow?: () => void): Promise<void> {
  if (!gma) return requestPlaceholderInterstitial(onShow);
  if (!ready) return Promise.resolve();
  const ad = ready;
  ready = null;
  return present(ad, preload, onShow);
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

export function showLongAd(onShow?: () => void): Promise<void> {
  if (!gma) return requestPlaceholderLongAd(onShow);
  if (!readyLong) return showInterstitial(onShow); // nothing loaded: fall back to the short ad
  const ad = readyLong;
  readyLong = null;
  return present(ad, preloadLong, onShow);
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
