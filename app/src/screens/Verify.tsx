import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '../text';
import { api } from '../api';
import { Icon } from '../icons';
import { C } from '../theme';
import type { User } from '../types';
import { Btn, IconTile, Sheet, Tap, ui } from '../ui';
import { DeleteAccount } from './DeleteAccount';

// Shown after sign-up, and at login for an account whose email is not
// confirmed yet. Nothing else in the app opens until the code is right.
export function Verify({ user, token, onDone, onLogout, onDeleted }: {
  user: User;
  token: string;
  onDone: (u: User) => void;
  onLogout: () => void;
  onDeleted: () => void;
}) {
  // The space above follows the window's height: as a share of its width it
  // pushed the form off a wide screen.
  const top = Math.min(96, useWindowDimensions().height * 0.09);
  const [deleteAsk, setDeleteAsk] = useState(false);
  const deleting = useRef(false); // a request is in flight: the sheet stays
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // No code is sent on log in or a reload, so there is nothing to wait for then.
  const [wait, setWait] = useState(user.codeSent === undefined ? 0 : 30);
  const [note, setNote] = useState('');
  // true: just emailed. false: it could not be. Unknown after a reload or log in.
  const [sent, setSent] = useState(user.codeSent);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      onDone(await api<User>('/api/verify', { code: value }, token));
    } catch (e: any) {
      setError(e.message);
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    setNote('');
    try {
      await api('/api/verify/resend', {}, token);
      setSent(true);
      setNote('We sent a new code.');
      setWait(30);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={[s.wrap, { paddingTop: top }]} keyboardShouldPersistTaps="handled">
        <View style={s.box}>
          <View style={{ alignItems: 'center', gap: 12 }}>
            <IconTile icon="email-check-outline" tint={C.accent} size={64} />
            <Text style={[ui.h1, { textAlign: 'center' }]}>{sent ? 'Check your email' : 'Confirm your email'}</Text>
            <Text style={[ui.dim, { textAlign: 'center' }]}>
              {sent ? 'We sent a 6-digit code to' : sent === false ? 'We could not send your code yet to' : 'Enter the 6-digit code for'}{'\n'}
              <Text style={{ color: C.text, fontWeight: '700' }}>{user.email}</Text>
            </Text>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={s.label}>Code</Text>
            <TextInput
              style={[ui.codeInput, !!error && { borderColor: C.bad }]}
              placeholder="000000"
              placeholderTextColor={C.mute}
              keyboardType="number-pad"
              inputMode="numeric"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              maxLength={6}
              value={code}
              onChangeText={(v) => {
                const d = v.replace(/\D/g, '');
                setCode(d);
                setError('');
                if (d.length === 6) submit(d);
              }}
              accessibilityLabel="Code from the email"
            />
            {error ? <Text style={s.err}>{error}</Text> : note ? <Text style={s.note}>{note}</Text> : null}
          </View>
          <Btn big label="Confirm" onPress={() => submit()} busy={busy} disabled={code.length !== 6} />
          <Btn kind="ghost" label={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'} disabled={wait > 0} onPress={resend} />
          <Tap onPress={onLogout} hitSlop={12} style={{ alignSelf: 'center', paddingVertical: 8 }} accessibilityRole="button">
            <Text style={s.link}>
              <Icon name="logout" size={13} color={C.dim} /> Log out
            </Text>
          </Tap>
          <Tap onPress={() => setDeleteAsk(true)} hitSlop={12} style={{ alignSelf: 'center', paddingVertical: 8 }} accessibilityRole="button">
            <Text style={{ color: C.mute, fontSize: 14, fontWeight: '700' }}>Delete account</Text>
          </Tap>
        </View>
      </ScrollView>
      <Sheet visible={deleteAsk} onClose={() => !deleting.current && setDeleteAsk(false)}>
        {deleteAsk && <DeleteAccount user={user} token={token} onDeleted={onDeleted} onCancel={() => setDeleteAsk(false)} onBusy={(b) => (deleting.current = b)} />}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 24 },
  box: { width: '100%', maxWidth: 380, gap: 16 },
  label: { color: C.dim, fontSize: 14, fontWeight: '700', marginLeft: 4 },
  err: { color: C.bad, fontSize: 14, fontWeight: '600', marginLeft: 4 },
  note: { color: C.good, fontSize: 14, fontWeight: '600', marginLeft: 4 },
  link: { color: C.dim, fontSize: 14, fontWeight: '700' },
});
