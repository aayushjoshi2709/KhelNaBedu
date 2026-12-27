// Ads on the web: placeholders only. Metro picks ads.native.tsx on phones,
// where real Google (AdMob) ads run.
import {
  PlaceholderBanner,
  PlaceholderInterstitialHost,
  requestPlaceholderInterstitial,
  requestPlaceholderLongAd,
} from './adsPlaceholder';

export const Banner = PlaceholderBanner;
export const InterstitialHost = PlaceholderInterstitialHost;
export const showInterstitial = requestPlaceholderInterstitial;
export const showLongAd = requestPlaceholderLongAd;
