// Ads on the web: placeholders only. Metro picks ads.native.tsx on phones,
// where real Google (AdMob) ads run.
import {
  PlaceholderBanner,
  PlaceholderInterstitialHost,
  requestPlaceholderInterstitial,
  requestPlaceholderLongAd,
} from './adsPlaceholder';

// The web has no ad network yet (AdSense is not wired in), so the published
// site draws none even while ads are switched on. The development server shows
// the placeholders, to try the slots.
export const canShowAds = __DEV__;
// Nothing to start on the web: the placeholders are plain views.
export const startAds = () => Promise.resolve();
export const Banner = PlaceholderBanner;
export const InterstitialHost = PlaceholderInterstitialHost;
export const showInterstitial = requestPlaceholderInterstitial;
export const showLongAd = requestPlaceholderLongAd;
