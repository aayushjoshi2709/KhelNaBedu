import { createContext, useContext, useState, type ComponentProps, type ComponentRef } from 'react';
import {
  Platform, StyleSheet, Text as RNText, TextInput as RNTextInput, type TextProps, type TextStyle,
} from 'react-native';
import { C } from './theme';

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

// On the web, text whose font has not arrived yet is set in the system's
// sans-serif rather than the browser's default serif.
const FALLBACK = Platform.OS === 'web' ? ', system-ui, sans-serif' : '';

function family(weight: TextStyle['fontWeight']): string {
  const w = weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 500 : Number(weight);
  const step = w >= 900 ? '900' : w >= 800 ? '800' : w >= 700 ? '700' : w >= 600 ? '600' : '500';
  return FONTS[step] + FALLBACK;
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

export function TextInput({ style, onFocus, onBlur, ...rest }: ComponentProps<typeof RNTextInput>) {
  const flat = StyleSheet.flatten(style) ?? {};
  // A field with a border shows where typing goes by turning it violet; an
  // error's red stays. The browser's own ring would be a second outline.
  const [focused, setFocused] = useState(false);
  const boxed = !!flat.borderWidth;
  return (
    <RNTextInput
      // Without these, the caret and selection are the system's teal or blue.
      // Android paints the highlight as given, so it gets a see-through violet.
      selectionColor={Platform.OS === 'android' ? `${C.violet}66` : C.violet}
      cursorColor={C.violet}
      selectionHandleColor={C.violet}
      {...rest}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        // letterSpacing is said outright because iOS reuses native fields: one that
        // had the wide spacing of the email code would keep it on the next screen.
        { letterSpacing: 0 },
        style,
        boxed && focused && flat.borderColor !== C.bad && { borderColor: C.violet },
        boxed && Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
        { fontFamily: family(flat.fontWeight ?? '600'), fontWeight: 'normal' },
      ]}
    />
  );
}
