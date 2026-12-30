import { useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { InstallButton } from '../InstallButton';
import { Text, TextInput, type InputRef } from '../text';
import { api } from '../api';
import { Reset } from './Reset';
import { appleAvailable } from '../appleSignIn';
import { PROVIDER_NAME, providerToken, type Provider } from '../social';
import { Icon, type IconName } from '../icons';
import { C, FACE } from '../theme';
import type { User } from '../types';
import { Btn, ShowToggle, ui, Tap } from '../ui';

type Props = {
  // byPassword: the name is worth filling in next time.
  onAuth: (token: string, user: User, byPassword?: boolean) => void;
  last?: string | null; // who logged in here before, see App.tsx
  // For the account deletion page: sign in to an account that exists, never
  // make one, and show header instead of the welcome art.
  signInOnly?: boolean;
  header?: ReactNode;
};

const TILES: IconName[] = ['forum', 'dice-5', 'handshake', 'microphone', 'drama-masks'];

export function Auth({ onAuth, signInOnly, header, last }: Props) {
  // The space above follows the window's height: as a share of its width it
  // pushed the form off a wide screen.
  const top = Math.min(64, useWindowDimensions().height * 0.06);
  // Someone who has logged in here before is most likely doing so again.
  const [mode, setMode] = useState<'login' | 'register'>(signInOnly || last != null ? 'login' : 'register');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState(last ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [touched, setTouched] = useState({ e: false, u: false, p: false });
  const userRef = useRef<InputRef>(null);
  const passRef = useRef<InputRef>(null);
  const reg = mode === 'register';
  const name = username.trim();
  const nameOk = /^[A-Za-z0-9_]{3,16}$/.test(name);
  const passOk = password.length >= 6;
  // Logging in only needs both fields filled; the rules matter when creating.
  const mail = email.trim();
  const mailOk = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(mail);
  const aboutMail = /email/i.test(error);
  const mailErr = aboutMail ? error : reg && touched.e && mail.length > 0 && !mailOk ? 'Enter a real email address' : '';
  const valid = reg ? mailOk && nameOk && passOk : name.length > 0 && password.length > 0;
  // Errors sit under the field they are about. Server errors about the
  // username go under the username, everything else under the password.
  const aboutName = /username/i.test(error) && !/password/i.test(error) && !/email/i.test(error);
  const userErr = aboutName ? error : reg && touched.u && name.length > 0 && !nameOk ? 'Use 3 to 16 letters, numbers or _' : '';
  const aboutPass = /password/i.test(error);
  const passErr = aboutPass ? error : reg && touched.p && password.length > 0 && !passOk ? 'Use at least 6 characters' : '';

  const [reset, setReset] = useState(false);
  const [social, setSocial] = useState<Provider | ''>('');
  // The same three buttons sign a person up or log them in: a first-time
  // sign-in makes the account.
  const withProvider = async (p: Provider) => {
    if (social || busy) return;
    setSocial(p);
    setError('');
    try {
      const t = await providerToken(p);
      if (t) {
        const res = await api<{ token: string; user: User }>('/api/oauth', { provider: p, token: t, existing: signInOnly });
        onAuth(res.token, res.user);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSocial('');
    }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api<{ token: string; user: User; codeSent?: boolean }>(`/api/${mode}`, reg ? { email: email.trim(), username: username.trim(), password } : { username: username.trim(), password });
      onAuth(res.token, { ...res.user, codeSent: res.codeSent }, true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (reset) return <Reset start={username.trim()} onAuth={onAuth} onBack={() => setReset(false)} />;

  // The two tabs share the name box, but not what may go in it.
  const toTab = (m: 'login' | 'register') => {
    if (m === 'register' && (name === last || name.includes('@'))) setUsername('');
    else if (m === 'login' && /already has an account/.test(error)) setUsername(mail);
    else if (m === 'login' && !username) setUsername(last ?? '');
    setMode(m);
    setError('');
    setTouched({ e: false, u: false, p: false });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={[s.wrap, { paddingTop: top }]} keyboardShouldPersistTaps="handled">
        <View style={s.box}>
          {header ?? (
            <>
              <View style={s.tiles}>
                {TILES.map((t, i) => (
                  <View key={t} style={[s.tile, { transform: [{ rotate: `${(i - 2) * 5}deg` }, { translateY: Math.abs(i - 2) * 5 }] }]}>
                    <Icon name={t} size={26} color={FACE[i % FACE.length]} />
                  </View>
                ))}
              </View>
              <Text style={s.logo}>
                KhelNa<Text style={{ color: C.accent }}>Bedu</Text>
              </Text>
              <Text style={s.tag}>Play games. Make friends.</Text>
            </>
          )}

          {!signInOnly && (
            <View style={s.seg}>
              {(['register', 'login'] as const).map((m) => (
                <Tap key={m} style={[s.segItem, mode === m && s.segOn]} onPress={() => toTab(m)}>
                  <Text style={[s.segText, mode === m && { color: C.text }]}>{m === 'register' ? 'New here' : 'Log in'}</Text>
                </Tap>
              ))}
            </View>
          )}

          {reg && (
            <View style={s.fieldBox}>
              <Text style={s.label}>Email</Text>
              <TextInput
                style={[ui.input, !!mailErr && s.bad]}
                placeholder="you@example.com"
                placeholderTextColor={C.mute}
                keyboardType="email-address"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                maxLength={254}
                value={email}
                onChangeText={(v) => (setEmail(v), setError(''))}
                onSubmitEditing={() => userRef.current?.focus()}
                blurOnSubmit={false}
                onBlur={() => setTouched((t) => ({ ...t, e: true }))}
                accessibilityLabel="Email"
              />
              {mailErr ? <Text style={s.fieldErr}>{mailErr}</Text> : <Text style={s.hint}>We send a code here to confirm it is you</Text>}
            </View>
          )}
          <View style={s.fieldBox}>
            <Text style={s.label}>{reg ? 'Username' : 'Username or email'}</Text>
            <TextInput
              ref={userRef}
              style={[ui.input, !!userErr && s.bad]}
              placeholder={reg ? 'Pick a username' : 'Your username or email'}
              placeholderTextColor={C.mute}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={reg ? 'username-new' : 'username'}
              textContentType="username"
              returnKeyType="next"
              maxLength={reg ? 16 : 254}
              value={username}
              onChangeText={(v) => (setUsername(v), setError(''))}
              onSubmitEditing={() => passRef.current?.focus()}
              blurOnSubmit={false}
              onBlur={() => setTouched((t) => ({ ...t, u: true }))}
              accessibilityLabel={reg ? 'Username' : 'Username or email'}
            />
            {userErr ? <Text style={s.fieldErr}>{userErr}</Text> : reg ? <Text style={s.hint}>3 to 16 letters, numbers or _</Text> : null}
          </View>
          <View style={s.fieldBox}>
            <Text style={s.label}>Password</Text>
            <View>
              <TextInput
                ref={passRef}
                style={[ui.input, { paddingRight: 70 }, !!passErr && s.bad]}
                placeholder={reg ? 'Make a password' : 'Your password'}
                placeholderTextColor={C.mute}
                secureTextEntry={!show}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={reg ? 'new-password' : 'current-password'}
                textContentType={reg ? 'newPassword' : 'password'}
                returnKeyType="go"
                maxLength={72}
                value={password}
                onChangeText={(v) => (setPassword(v), setError(''))}
                onSubmitEditing={() => valid && submit()}
                onBlur={() => setTouched((t) => ({ ...t, p: true }))}
                accessibilityLabel="Password"
              />
              <ShowToggle show={show} onPress={() => setShow(!show)} />
            </View>
            {passErr ? <Text style={s.fieldErr}>{passErr}</Text> : reg ? <Text style={s.hint}>At least 6 characters</Text> : null}
          </View>
          {!!error && !aboutName && !aboutPass && !aboutMail && (
            <View style={s.error}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}
          <Btn big label={reg ? 'Create account' : 'Log in'} onPress={submit} busy={busy} disabled={!valid} />
          {!reg && (
            <Tap onPress={() => setReset(true)} hitSlop={12} style={{ alignSelf: 'center', paddingVertical: 6 }} accessibilityRole="button">
              <Text style={s.showText}>Forgot password?</Text>
            </Tap>
          )}
          <View style={s.orRow}>
            <View style={s.orLine} />
            <Text style={s.orText}>or</Text>
            <View style={s.orLine} />
          </View>
          {PROVIDERS.filter((p) => p.id !== 'apple' || appleAvailable).map((p) => (
            <Tap
              key={p.id}
              onPress={() => withProvider(p.id)}
              disabled={!!social || busy}
              accessibilityRole="button"
              accessibilityLabel={`Continue with ${PROVIDER_NAME[p.id]}`}
              style={({ pressed }) => [s.social, pressed && { backgroundColor: C.hi }, !!social && social !== p.id && { opacity: 0.5 }]}>
              <Icon name={p.icon} size={22} color={p.color} />
              <Text style={s.socialText}>{social === p.id ? 'Opening…' : `Continue with ${PROVIDER_NAME[p.id]}`}</Text>
            </Tap>
          ))}
          <Text style={s.foot}>
            {signInOnly
              ? 'Signed up with Google or Apple and cannot log in here? Use “Forgot password?” to set a password by email first.'
              : 'Free to play · No phone number needed'}
          </Text>
          {!signInOnly && <InstallButton style={{ alignSelf: 'center' }} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const PROVIDERS: { id: Provider; icon: IconName; color: string }[] = [
  { id: 'google', icon: 'google', color: '#EA4335' },
  { id: 'apple', icon: 'apple', color: '#FFFFFF' },
];

const s = StyleSheet.create({
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 },
  orLine: { flex: 1, height: 1, backgroundColor: C.line },
  orText: { color: C.mute, fontSize: 14, fontWeight: '700' },
  social: {
    height: 54, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.cardHi,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  socialText: { color: C.text, fontSize: 16, fontWeight: '700' },
  fieldBox: { gap: 6 },
  label: { color: C.dim, fontSize: 14, fontWeight: '700', marginLeft: 4 },
  hint: { color: C.mute, fontSize: 14, marginLeft: 4 },
  fieldErr: { color: C.bad, fontSize: 14, fontWeight: '600', marginLeft: 4 },
  bad: { borderColor: C.bad },
  wrap: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 24 },
  box: { width: '100%', maxWidth: 380, gap: 12 },
  tiles: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 16 },
  tile: {
    width: 52, height: 52, borderRadius: 16, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: C.line,
  },
  logo: { color: C.text, fontSize: 40, fontWeight: '900', textAlign: 'center', letterSpacing: -0.5 },
  tag: { color: C.dim, fontSize: 16, textAlign: 'center', marginBottom: 16 },
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: C.line },
  segItem: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.hi },
  segText: { color: C.mute, fontWeight: '700', fontSize: 16 },
  showText: { color: C.violet, fontWeight: '700', fontSize: 14 },
  error: { backgroundColor: C.badTint, borderRadius: 10, padding: 12 },
  errorText: { color: C.bad, fontSize: 14, fontWeight: '600' },
  foot: { color: C.mute, fontSize: 14, textAlign: 'center', marginTop: 4 },
});
