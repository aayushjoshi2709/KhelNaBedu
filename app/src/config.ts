import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

// The app never talks to a particular server instance. EXPO_PUBLIC_API_URL
// picks the address; without it, a development build uses port 8080 on the
// machine running Expo, and a release build for phones uses the live site.
const LIVE_URL = 'https://khelnabedu.com';
function devHost(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname;
  // On a phone: the machine serving the JavaScript bundle (Expo, or Metro in a dev build).
  const bundle: string | undefined = NativeModules.SourceCode?.scriptURL;
  return Constants.expoConfig?.hostUri?.split(':')[0] ?? bundle?.match(/^https?:\/\/([^:/]+)/)?.[1] ?? 'localhost';
}

// A production web build is served from the same address as the API (see
// deploy/k8s/ingress.yaml), so it needs no configuration.
const sameOrigin = Platform.OS === 'web' && !__DEV__ && typeof window !== 'undefined' ? window.location.origin : undefined;

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? sameOrigin ?? (__DEV__ ? `http://${devHost()}:8080` : LIVE_URL)).replace(/\/$/, '');
export const WS_URL = API_URL.replace(/^http/, 'ws');

// AdMob ad unit ids. Unset means Google's test units are used.
export const AD_UNITS = {
  banner: Platform.select({
    android: process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID,
    ios: process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS,
  }),
  long: Platform.select({
    android: process.env.EXPO_PUBLIC_ADMOB_LONG_ANDROID,
    ios: process.env.EXPO_PUBLIC_ADMOB_LONG_IOS,
  }),
  interstitial: Platform.select({
    android: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID,
    ios: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS,
  }),
};

// Sign-in with Google and Facebook. Unset means that button says it is not
// set up yet. Android asks Google for a token for the web client, so it takes
// the web client id; its own Android client only has to exist in Google Cloud.
export const SIGN_IN = {
  google: Platform.select({
    web: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB,
    android: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB,
    ios: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS,
  }),
  facebook: process.env.EXPO_PUBLIC_FACEBOOK_APP_ID,
};
