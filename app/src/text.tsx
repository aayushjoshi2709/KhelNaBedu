import { createContext, useContext, type ComponentProps, type ComponentRef } from 'react';
import {
  StyleSheet, Text as RNText, TextInput as RNTextInput, type TextProps, type TextStyle,
} from 'react-native';

// One typeface for the whole app: Poppins, a clean geometric sans with strong
// bold weights for headings. Each weight is its own font file, so a style's
// fontWeight is turned into the matching family here and every screen keeps
// writing fontWeight as usual.
// Poppins runs heavy and wide, so each weight a style asks for is drawn one
// step lighter: 900 as ExtraBold, 800 as Bold, 700 as SemiBold, 600 as Medium
// and 500 as Regular.
export const FONTS = {
  '500': 'Poppins_400Regular',
  '600': 'Poppins_500Medium',
  '700': 'Poppins_600SemiBold',
  '800': 'Poppins_700Bold',
  '900': 'Poppins_800ExtraBold',
} as const;

function family(weight: TextStyle['fontWeight']): string {
  const w = weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 500 : Number(weight);
  if (w >= 900) return FONTS['900'];
  if (w >= 800) return FONTS['800'];
  if (w >= 700) return FONTS['700'];
  if (w >= 600) return FONTS['600'];
  return FONTS['500'];
}

// Text inside Text takes its parent's font unless it sets a weight itself.
const Nested = createContext(false);

export function Text({ style, ...rest }: TextProps) {
  const nested = useContext(Nested);
  const flat = StyleSheet.flatten(style) ?? {};
  const own = flat.fontFamily || (nested && flat.fontWeight == null);
  const font: TextStyle | undefined = own ? undefined : { fontFamily: family(flat.fontWeight), fontWeight: 'normal' };
  return (
    <Nested.Provider value={true}>
      <RNText {...rest} style={font ? [style, font] : style} />
    </Nested.Provider>
  );
}

export type InputRef = ComponentRef<typeof RNTextInput>;

export function TextInput({ style, ...rest }: ComponentProps<typeof RNTextInput>) {
  const flat = StyleSheet.flatten(style) ?? {};
  // letterSpacing is said outright because iOS reuses native fields: one that
  // had the wide spacing of the email code would keep it on the next screen.
  return <RNTextInput {...rest} style={[{ letterSpacing: 0 }, style, { fontFamily: family(flat.fontWeight ?? '600'), fontWeight: 'normal' }]} />;
}
