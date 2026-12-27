import AsyncStorage from '@react-native-async-storage/async-storage';
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold, useFonts } from '@expo-google-fonts/poppins';
import { disablePush } from './src/push';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StatusBar as RNStatusBar, StyleSheet, View } from 'react-native';
import { Text } from './src/text';
import { InterstitialHost } from './src/ads';
import { api } from './src/api';
import { Paywall } from './src/Paywall';
import { Auth } from './src/screens/Auth';
import { Verify } from './src/screens/Verify';
import { Lobby } from './src/screens/Lobby';
import { Room } from './src/screens/Room';
import { Conn } from './src/socket';
import { Icon } from './src/icons';
import { C, colorOf } from './src/theme';
import { Avatar, Btn, Sheet, ui } from './src/ui';
import type { ChatMsg, GameInfo, IceServer, Room as RoomT, User } from './src/types';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [fontsReady] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold });
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [conn, setConn] = useState<Conn | null>(null);
  const [online, setOnline] = useState(false);
  const [room, setRoom] = useState<RoomT | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [games, setGames] = useState<GameInfo[]>([]);
  const [ice, setIce] = useState<IceServer[]>([]);
  const [toast, setToast] = useState('');
  const [invite, setInvite] = useState<{ from: number; name: string; room: string; game?: string } | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [elsewhere, setElsewhere] = useState(false); // this account was opened on another device
  const [attempt, setAttempt] = useState(0);
  const verified = !!user && user.verified !== false;
  const seated = useRef(false);
  const rtcHandler = useRef<((from: number, data: any) => void) | null>(null);

  const notify = useCallback((msg: string) => setToast(msg), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Restore the saved login.
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem('token');
        if (saved) {
          setUser(await api<User>('/api/me', undefined, saved));
          setToken(saved);
        }
      } catch {
        await AsyncStorage.removeItem('token');
      }
      setBooting(false);
    })();
    api<GameInfo[]>('/api/games').then(setGames).catch(() => notify('Cannot reach the server'));
    api<{ iceServers: IceServer[] }>('/api/config').then((c) => setIce(c.iceServers)).catch(() => {});
  }, []);

  // One socket for as long as we are logged in.
  useEffect(() => {
    if (!token || !verified) return;
    const c = new Conn(
      token,
      (m) => {
        switch (m.t) {
          case 'joined':
            seated.current = true;
            setChat(m.chat ?? []);
            break;
          case 'room':
            if (!seated.current) break; // a late update for a table we already left
            setRoom((prev) => (!prev || prev.id !== m.room.id || m.room.v >= prev.v ? m.room : prev));
            break;
          case 'chat':
            setChat((prev) =>
              prev.some((x) => x.ts === m.m.ts && x.from === m.m.from && x.text === m.m.text) ? prev : [...prev, m.m].slice(-100),
            );
            break;
          case 'left':
            seated.current = false;
            setRoom(null);
            setChat([]);
            break;
          case 'invite':
            setInvite({ from: m.from, name: m.name, room: m.room, game: m.game });
            break;
          case 'kicked':
            setElsewhere(true);
            break;
          case 'invited':
            notify('Invite sent');
            break;
          case 'error':
            notify(m.msg);
            break;
          case 'rtc':
            rtcHandler.current?.(m.from, m.data);
            break;
        }
      },
      setOnline,
    );
    setConn(c);
    return () => {
      c.close();
      seated.current = false;
      setConn(null);
      setRoom(null);
      setChat([]);
    };
  }, [token, verified, attempt]);

  const onAuth = async (t: string, u: User) => {
    await AsyncStorage.setItem('token', t);
    setUser(u);
    setToken(t);
  };

  const logout = async () => {
    await disablePush(token);
    await AsyncStorage.removeItem('token');
    setToken(null);
    setUser(null);
  };

  const refreshUser = useCallback(() => {
    if (token) api<User>('/api/me', undefined, token).then(setUser).catch(() => {});
  }, [token]);

  let screen;
  if (elsewhere && user) {
    screen = (
      <View style={s.elsewhere}>
        <Icon name="cellphone-link" size={56} color={C.dim} />
        <Text style={[ui.h1, { textAlign: 'center' }]}>You are signed in on another device</Text>
        <Text style={[ui.dim, { textAlign: 'center' }]}>KhelNaBedu runs on one device at a time. Using it here will pause it there.</Text>
        <Btn
          big
          label="Use it here"
          style={{ alignSelf: 'stretch', marginTop: 8 }}
          onPress={() => {
            setElsewhere(false);
            setAttempt((n) => n + 1);
          }}
        />
        <Btn kind="text" label="Log out" onPress={() => { setElsewhere(false); logout(); }} />
      </View>
    );
  } else if (booting || !fontsReady) {
    screen = <ActivityIndicator color={C.accent} style={{ flex: 1 }} />;
  } else if (user && token && !verified) {
    screen = <Verify user={user} token={token} onDone={setUser} onLogout={logout} />;
  } else if (!user || !token || !conn) {
    screen = <Auth onAuth={onAuth} />;
  } else if (room) {
    screen = (
      <Room
        key={room.id}
        user={user}
        token={token}
        conn={conn}
        online={online}
        room={room}
        chat={chat}
        games={games}
        ice={ice}
        rtcHandler={rtcHandler}
        onRemoveAds={() => setPaywall(true)}
        notify={notify}
        refreshUser={refreshUser}
      />
    );
  } else {
    screen = (
      <Lobby
        user={user}
        token={token}
        conn={conn}
        notify={notify}
        online={online}
        games={games}
        onLogout={logout}
        onRemoveAds={() => setPaywall(true)}
        refreshUser={refreshUser}
      />
    );
  }

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      {screen}
      <Sheet visible={!!invite} onClose={() => setInvite(null)}>
        {invite && (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar name={invite.name} color={colorOf(invite.from)} size={64} />
              <Text style={[ui.h1, { textAlign: 'center' }]}>
                {invite.name} wants to play{invite.game ? ` ${invite.game}` : ''}
              </Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>
                {room ? 'Joining will take you out of this table.' : 'Join their table to play and talk.'}
              </Text>
            </View>
            <Btn
              big
              label="Join them"
              onPress={() => {
                conn?.send({ t: 'join', room: invite.room });
                setInvite(null);
              }}
            />
            <Btn kind="text" label="Not now" onPress={() => setInvite(null)} />
          </>
        )}
      </Sheet>
      {!!toast && (
        <View style={s.toast} pointerEvents="none">
          <Text style={s.toastText}>{toast}</Text>
        </View>
      )}
      {user && token && (
        <>
          <Paywall visible={paywall} token={token} onClose={() => setPaywall(false)} onBought={setUser} />
          {!user.adFree && <InterstitialHost onRemoveAds={() => setPaywall(true)} />}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.bg,
    paddingTop: Platform.select({ android: RNStatusBar.currentHeight ?? 24, ios: 50, default: 0 }),
    paddingBottom: Platform.select({ android: 16, ios: 20, default: 0 }),
  },
  toast: {
    position: 'absolute', top: Platform.select({ android: (RNStatusBar.currentHeight ?? 24) + 8, ios: 58, default: 12 }),
    alignSelf: 'center', backgroundColor: C.hi, borderRadius: 999, borderWidth: 1, borderColor: C.lineHi,
    paddingHorizontal: 16, paddingVertical: 12, maxWidth: '90%',
  },
  elsewhere: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, maxWidth: 420, alignSelf: 'center' },
  toastText: { color: C.text, fontSize: 16, fontWeight: '600', textAlign: 'center' },
});
