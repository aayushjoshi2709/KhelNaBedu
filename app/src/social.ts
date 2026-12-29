import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import googleSheet from '../modules/google-sign-in';
import { appleToken } from './appleSignIn';
import { SIGN_IN } from './config';

// Closes the sign-in popup on web when the provider sends the person back.
WebBrowser.maybeCompleteAuthSession();

export type Provider = 'google' | 'apple' | 'facebook';
export const PROVIDER_NAME: Record<Provider, string> = { google: 'Google', apple: 'Apple', facebook: 'Facebook' };

const web = Platform.OS === 'web';

const GOOGLE = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};
const FACEBOOK = { authorizationEndpoint: 'https://www.facebook.com/v21.0/dialog/oauth' };

function nonce(): string {
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

// Google wants the reversed client id as the redirect scheme on iPhones.
function googleRedirect(clientId: string): string {
  if (web) return AuthSession.makeRedirectUri();
  return `${clientId.split('.').reverse().join('.')}:/oauthredirect`;
}

// Android uses Google's own account sheet. The token it gives is for the web
// client, so that is the id an Android build needs.
async function androidGoogleToken(webClientId: string): Promise<string | null> {
  if (!googleSheet) throw new Error('Google sign-in is not set up yet');
  try {
    return await googleSheet.signIn(webClientId);
  } catch (e: any) {
    console.warn('Google sign-in:', e?.message);
    // Some phones cannot do it (no usable Google services or account). The
    // sign-in screen puts a message naming email, username or password under
    // that box, so this one names none of them.
    throw new Error('Google sign-in did not work on this phone. Try another way to sign in');
  }
}

async function googleToken(): Promise<string | null> {
  const clientId = SIGN_IN.google;
  if (!clientId) throw new Error('Google sign-in is not set up yet');
  if (Platform.OS === 'android') return androidGoogleToken(clientId);
  const redirectUri = googleRedirect(clientId);
  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri,
    scopes: ['openid', 'email', 'profile'],
    // Web gets the ID token straight back; phones get a code and swap it.
    responseType: web ? AuthSession.ResponseType.IdToken : AuthSession.ResponseType.Code,
    usePKCE: !web,
    extraParams: web ? { nonce: nonce() } : undefined,
  });
  const res = await request.promptAsync(GOOGLE);
  if (res.type === 'cancel' || res.type === 'dismiss') return null;
  if (res.type !== 'success') throw new Error('Google sign-in did not work. Try again');
  if (web) return res.params.id_token ?? null;
  const tokens = await AuthSession.exchangeCodeAsync(
    { clientId, code: res.params.code, redirectUri, extraParams: { code_verifier: request.codeVerifier ?? '' } },
    GOOGLE,
  );
  if (!tokens.idToken) throw new Error('Google sign-in did not work. Try again');
  return tokens.idToken;
}

async function facebookToken(): Promise<string | null> {
  const clientId = SIGN_IN.facebook;
  if (!clientId) throw new Error('Facebook sign-in is not set up yet');
  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri: web ? AuthSession.makeRedirectUri() : `fb${clientId}://authorize`,
    scopes: ['public_profile'],
    responseType: AuthSession.ResponseType.Token,
    usePKCE: false,
  });
  const res = await request.promptAsync(FACEBOOK);
  if (res.type === 'cancel' || res.type === 'dismiss') return null;
  if (res.type !== 'success' || !res.params.access_token) throw new Error('Facebook sign-in did not work. Try again');
  return res.params.access_token;
}

// Logging out also forgets the Google account last chosen on this phone.
export async function forgetGoogle() {
  await googleSheet?.signOut().catch(() => {});
}

// Opens the provider's own sign-in and returns the token the server checks.
// null means the person backed out.
export function providerToken(p: Provider): Promise<string | null> {
  if (p === 'google') return googleToken();
  if (p === 'facebook') return facebookToken();
  return appleToken();
}
