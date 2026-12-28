import * as AppleAuthentication from 'expo-apple-authentication';

export const appleAvailable = true;

// Returns Apple's identity token, or null if the person closed the sheet.
export async function appleToken(): Promise<string | null> {
  try {
    const cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    if (!cred.identityToken) throw new Error('Apple sign-in did not work. Try again');
    return cred.identityToken;
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    throw new Error('Apple sign-in did not work. Try again');
  }
}

// A fresh Sign in with Apple for deleting an account: the token says who, and
// the code lets the server revoke Apple's grant. null if the person backed out.
export async function appleProof(): Promise<{ appleToken: string; appleCode: string } | null> {
  try {
    const cred = await AppleAuthentication.signInAsync();
    if (!cred.identityToken || !cred.authorizationCode) throw new Error('no token');
    return { appleToken: cred.identityToken, appleCode: cred.authorizationCode };
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    throw new Error('Apple sign-in did not work. Try again');
  }
}
