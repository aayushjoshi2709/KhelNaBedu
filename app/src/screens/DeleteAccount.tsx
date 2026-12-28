import { useContext, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../text';
import { api } from '../api';
import { appleAvailable, appleProof } from '../appleSignIn';
import { Icon, type IconName } from '../icons';
import { C } from '../theme';
import type { User } from '../types';
import { Btn, IconTile, SheetKeepEnd, Tap, ui } from '../ui';
import { Auth } from './Auth';

// Deleting an account: the same question in the app (Me, or before the email
// is confirmed) and on the web page a store listing links to.

type Ask = { password: boolean; apple: boolean; keepDays: number };

const GOES: [IconName, string][] = [
  ['account-remove-outline', 'Your profile and password'],
  ['account-group-outline', 'Friends, requests and blocked players'],
  ['star-circle-outline', 'XP, level, streaks, coins and frames'],
  ['gamepad-variant-outline', 'Your game record'],
  ['chat-outline', 'Messages you sent at tables'],
];
const STAYS: [IconName, string][] = [
  ['card-account-details-outline', 'Your username, email, join date and the Google or Apple sign-in you used, for legal requests'],
  ['flag-outline', 'Reports other players made about you'],
];

function Lines({ rows, color }: { rows: [IconName, string][]; color: string }) {
  return (
    <View style={s.lines}>
      {rows.map(([icon, text]) => (
        <View key={icon} style={s.line}>
          <Icon name={icon} size={20} color={color} />
          <Text style={s.lineText}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

// What goes and what stays, said before anyone is asked to confirm. keepDays
// is null until the server has said how long anything is kept.
function WhatHappens({ keepDays }: { keepDays: number | null }) {
  return (
    <>
      <Text style={ui.caption}>Deleted at once</Text>
      <Lines rows={GOES} color={C.violet} />
      {!!keepDays && (
        <>
          <Text style={ui.caption}>Kept for {keepDays} days, then erased</Text>
          <Lines rows={STAYS} color={C.mute} />
        </>
      )}
      <Text style={s.note}>Reports you made stay, without your name.</Text>
    </>
  );
}

export function DeleteAccount({ user, token, onDeleted, onCancel, onBusy, page }: {
  user: User;
  token: string;
  onDeleted: (keepDays: number) => void;
  onCancel: () => void;
  onBusy?: (busy: boolean) => void;
  page?: boolean; // the web page: its sign-out is the link under this
}) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [appleFailed, setAppleFailed] = useState(false); // tried: it failed, or the sheet was closed
  const [byHand, setByHand] = useState(false); // confirm without Apple
  const load = () => {
    setError('');
    api<Ask>('/api/account/delete', undefined, token).then(setAsk).catch((e) => setError(e.message));
  };
  useEffect(load, [token]);

  // The field sits at the end of a long sheet: keep it and the button above
  // the keyboard.
  const keepEnd = useContext(SheetKeepEnd);

  const withApple = !!ask?.apple && appleAvailable && !byHand;
  const ready = !!ask && (withApple || (ask.password ? value.length > 0 : value.trim().toLowerCase() === user.name.toLowerCase()));

  const remove = async () => {
    if (!ask || !ready || busy) return;
    setBusy(true);
    onBusy?.(true);
    setError('');
    try {
      const proof = withApple ? await appleProof() : ask.password ? { password: value } : { username: value.trim() };
      if (!proof) return setAppleFailed(true); // backed out of the Apple sheet
      await api('/api/account/delete', proof, token);
      onDeleted(ask.keepDays);
    } catch (e: any) {
      setError(e.message);
      if (withApple) setAppleFailed(true);
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };

  return (
    <>
      <Text style={ui.h1}>Delete your account?</Text>
      <Text style={ui.dim}>This cannot be undone.</Text>
      <WhatHappens keepDays={ask?.keepDays ?? null} />
      {user.adFree && <Text style={s.note}>Your ad-free upgrade goes with the account.</Text>}
      {!!ask && !withApple && (
        <View style={{ gap: 6 }}>
          <Text style={s.label}>{ask.password ? 'Your password' : `Type your username, ${user.name}, to confirm`}</Text>
          <TextInput
            style={[ui.input, !!error && { borderColor: C.bad }]}
            placeholder={ask.password ? 'Password' : user.name}
            placeholderTextColor={C.mute}
            secureTextEntry={ask.password}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={ask.password ? 'current-password' : 'off'}
            textContentType={ask.password ? 'password' : 'none'}
            maxLength={72}
            value={value}
            onChangeText={(v) => (setValue(v), setError(''))}
            onSubmitEditing={remove}
            onFocus={() => keepEnd(true)}
            onBlur={() => keepEnd(false)}
            accessibilityLabel={ask.password ? 'Your password' : 'Your username'}
          />
          {ask.password && <Text style={s.note}>{page ? 'Forgot it? Choose “Not you?” below, then “Forgot password?”.' : 'Forgot it? Log out, then use “Forgot password?”.'}</Text>}
        </View>
      )}
      {!!ask?.apple && !withApple && (
        <Text style={s.note}>Apple will still list KhelNaBedu until you remove it in your Apple Account, under Sign in with Apple.</Text>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {!ask && !!error ? (
        <Btn big label="Try again" onPress={load} />
      ) : (
        <Btn big kind="danger" label={withApple ? 'Confirm with Apple and delete' : 'Delete my account'} onPress={remove} busy={busy} disabled={!ready} />
      )}
      {/* The phone may hold a different Apple ID: there has to be another way through. */}
      {withApple && appleFailed && (
        <Btn kind="text" label={ask!.password ? 'Use my password instead' : 'Type my username instead'} disabled={busy} onPress={() => (setByHand(true), setError(''))} />
      )}
      <Btn kind="text" label="Keep my account" disabled={busy} onPress={onCancel} />
    </>
  );
}

// The web page at /delete-account: anyone can reach it without the app, sign
// in, and delete their account.
export function DeletePage({ user, token, onAuth, onDeleted, onSignOut }: {
  user: User | null;
  token: string | null;
  onAuth: (token: string, user: User) => void;
  onDeleted: () => void;
  onSignOut: () => void;
}) {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [keepDays, setKeepDays] = useState<number | null>(null);
  useEffect(() => {
    api<{ keepDays: number }>('/api/config').then((c) => setKeepDays(c.keepDays)).catch(() => {});
  }, []);
  const home = () => {
    window.location.href = '/';
  };

  if (done) {
    return (
      <View style={s.done}>
        <IconTile icon="check-circle-outline" tint={C.good} size={64} />
        <Text style={[ui.h1, { textAlign: 'center' }]}>Your account has been deleted</Text>
        <Text style={[ui.dim, { textAlign: 'center' }]}>
          {keepDays ? `Your sign-up details are kept for ${keepDays} days and then erased.` : 'Nothing of it is kept.'}
        </Text>
        <Btn kind="ghost" label="Go to KhelNaBedu" onPress={home} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }
  if (!user || !token) {
    return (
      <Auth
        signInOnly
        onAuth={onAuth}
        header={
          <View style={s.head}>
            <Text style={s.brand}>
              KhelNa<Text style={{ color: C.accent }}>Bedu</Text>
            </Text>
            <Text style={ui.h1}>Delete your account</Text>
            <Text style={ui.dim}>Sign in below, check what will be deleted, then confirm. In the app it is under Me, “Delete account”.</Text>
            <WhatHappens keepDays={keepDays} />
          </View>
        }
      />
    );
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <View style={s.box}>
          <Text style={s.brand}>
            KhelNa<Text style={{ color: C.accent }}>Bedu</Text>
          </Text>
          <Text style={ui.dim}>Signed in as {user.name}</Text>
          <DeleteAccount
            page
            onBusy={setBusy}
            user={user}
            token={token}
            onCancel={home}
            onDeleted={(days) => {
              setKeepDays(days);
              setDone(true);
              onDeleted();
            }}
          />
          <Tap onPress={onSignOut} disabled={busy} hitSlop={12} style={s.other} accessibilityRole="button">
            <Text style={s.note}>Not you? Sign in to another account</Text>
          </Tap>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  lines: { gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lineText: { flex: 1, color: C.text, fontSize: 16 },
  note: { color: C.mute, fontSize: 14 },
  label: { color: C.dim, fontSize: 14, fontWeight: '700', marginLeft: 4 },
  error: { color: C.bad, fontSize: 14, fontWeight: '600' },
  head: { gap: 12, marginBottom: 8 },
  brand: { color: C.text, fontSize: 24, fontWeight: '900' },
  wrap: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingVertical: 32 },
  box: { width: '100%', maxWidth: 380, gap: 12 },
  other: { alignSelf: 'center', paddingVertical: 8 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, maxWidth: 420, alignSelf: 'center' },
});
