// Sign in with Apple only exists on iOS. See appleSignIn.ios.ts.
export const appleAvailable = false;
export async function appleToken(): Promise<string | null> {
  return null;
}
