import { requireOptionalNativeModule } from 'expo';

type GoogleSheet = {
  // Shows Google's account sheet. The ID token it resolves to is for the web
  // client; null means the person closed the sheet.
  signIn(webClientId: string): Promise<string | null>;
  signOut(): Promise<void>;
};

// Android only: null everywhere else.
export default requireOptionalNativeModule<GoogleSheet>('KhelGoogleSignIn');
