import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '../text';
import { api } from '../api';
import { C } from '../theme';
import type { User } from '../types';
import { Btn, IconTile, ShowToggle, ui, useAndroidBack } from '../ui';

// Forgot password: ask for the username or email, email a code, then take
// the code and a new password together.
export function Reset({ start, onAuth, onBack }: { start: string; onAuth: (token: string, user: User, byPassword?: boolean) => void; onBack: () => void }) {
  // The space above follows the window's height: as a share of its width it
  // pushed the form off a wide screen.
  const top = Math.min(96, useWindowDimensions().height * 0.09);
  const [login, setLogin] = useState(start);
  useAndroidBack(onBack);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/api/password/forgot', { login: login.trim() });
      setSent(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api<{ token: string; user: User }>('/api/password/reset', { login: login.trim(), code, password });
      onAuth(res.token, res.user, true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const aboutPass = /password/i.test(error);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={[s.wrap, { paddingTop: top }]} keyboardShouldPersistTaps="handled">
        <View style={s.box}>
          <View style={{ alignItems: 'center', gap: 12 }}>
            <IconTile icon="lock-reset" tint={C.accent} size={64} />
            <Text style={[ui.h1, { textAlign: 'center' }]}>{sent ? 'Set a new password' : 'Forgot your password?'}</Text>
            <Text style={[ui.dim, { textAlign: 'center' }]}>
              {sent
                ? 'If that account has an email, we sent a 6-digit code there. Type the code and a new password.'
                : 'Type your username or email. We will email you a code.'}
            </Text>
          </View>
          {!sent ? (
            <>
              <View style={s.field}>
                <Text style={s.label}>Username or email</Text>
                <TextInput
                  style={[ui.input, !!error && s.bad]}
                  placeholder="Your username or email"
                  placeholderTextColor={C.mute}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  returnKeyType="send"
                  maxLength={254}
                  value={login}
                  onChangeText={(v) => (setLogin(v), setError(''))}
                  onSubmitEditing={() => login.trim() && send()}
                  accessibilityLabel="Username or email"
                />
                {!!error && <Text style={s.err}>{error}</Text>}
              </View>
              <Btn big label="Email me a code" onPress={send} busy={busy} disabled={!login.trim()} />
            </>
          ) : (
            <>
              <View style={s.field}>
                <Text style={s.label}>Code</Text>
                <TextInput
                  style={[ui.input, !!error && !aboutPass && s.bad]}
                  placeholder="6 digits"
                  placeholderTextColor={C.mute}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  autoFocus
                  maxLength={6}
                  value={code}
                  onChangeText={(v) => (setCode(v.replace(/\D/g, '')), setError(''))}
                  accessibilityLabel="Code from the email"
                />
                {!!error && !aboutPass && <Text style={s.err}>{error}</Text>}
              </View>
              <View style={s.field}>
                <Text style={s.label}>New password</Text>
                <View>
                  <TextInput
                    style={[ui.input, { paddingRight: 70 }, aboutPass && s.bad]}
                    placeholder="Make a new password"
                    placeholderTextColor={C.mute}
                    secureTextEntry={!show}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    textContentType="newPassword"
                    maxLength={72}
                    value={password}
                    onChangeText={(v) => (setPassword(v), setError(''))}
                    accessibilityLabel="New password"
                  />
                  <ShowToggle show={show} onPress={() => setShow(!show)} />
                </View>
                {aboutPass ? <Text style={s.err}>{error}</Text> : <Text style={s.hint}>At least 6 characters</Text>}
              </View>
              <Btn big label="Save and log in" onPress={save} busy={busy} disabled={code.length !== 6 || password.length < 6} />
            </>
          )}
          <Btn kind="text" label="Back to log in" onPress={onBack} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 24 },
  box: { width: '100%', maxWidth: 380, gap: 16 },
  field: { gap: 6 },
  label: { color: C.dim, fontSize: 14, fontWeight: '700', marginLeft: 4 },
  hint: { color: C.mute, fontSize: 14, marginLeft: 4 },
  err: { color: C.bad, fontSize: 14, fontWeight: '600', marginLeft: 4 },
  bad: { borderColor: C.bad },
});
