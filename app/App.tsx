import AsyncStorage from '@react-native-async-storage/async-storage';
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold, useFonts } from '@expo-google-fonts/poppins';
import { disablePush } from './src/push';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StatusBar as RNStatusBar, StyleSheet, View } from 'react-native';
import { Text } from './src/text';
import { canShowAds, InterstitialHost, startAds } from './src/ads';
import { api } from './src/api';
import { Paywall } from './src/Paywall';
import { Auth } from './src/screens/Auth';
import { forgetGoogle } from './src/social';
import { DeletePage } from './src/screens/DeleteAccount';
import { Verify } from './src/screens/Verify';
import { Lobby } from './src/screens/Lobby';
import { Room } from './src/screens/Room';
import { Offline } from './src/offline/Offline';
import { Conn } from './src/socket';
import { Icon } from './src/icons';
import { C, colorOf } from './src/theme';
import { Avatar, Btn, Sheet, ui } from './src/ui';
import type { ChatMsg, FriendList, GameInfo, IceServer, Room as RoomT, User } from './src/types';

// The whole app is dark. Tell the browser so, or the parts it draws itself
// (scrollbars, the strip shown when a page is pulled past its end) stay white.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.style.colorScheme = 'dark';
  document.documentElement.style.backgroundColor = C.bg;
}

// The web app also serves the page a store listing links to for deleting an
// account. It opens no table connection and keeps no new login.
const DELETE_PAGE =
  Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/delete-account';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [fontsLoaded, fontError] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold });
  // A font that fails, or takes longer than the web loader waits (12 s), must not
  // hold the app on its spinner: start in the system font. The browser still
  // swaps Poppins in when the file arrives.
  const fontsReady = fontsLoaded || !!fontError;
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
  // Home's friends list, kept while the player is at a table (Home is not drawn
  // there), so that it comes back with its card at once.
  const homeFriends = useRef<{ uid: number; list: FriendList } | null>(null);
  // Blocking someone drops an invite of theirs that has not been answered, and
  // takes them off the kept list.
  const dropInvite = (from: number) => {
    setInvite((i) => (i?.from === from ? null : i));
    const k = homeFriends.current;
    if (k) k.list = { ...k.list, friends: k.list.friends.filter((f) => f.id !== from), recent: k.list.recent?.filter((f) => f.id !== from) };
  };
  const [paywall, setPaywall] = useState(false);
  const [adsSwitch, setAdsSwitch] = useState(false); // the server's, see /api/config
  const [adsStarted, setAdsStarted] = useState(false);
  const [elsewhere, setElsewhere] = useState(false); // this account was opened on another device
  const [attempt, setAttempt] = useState(0);
  const [unreached, setUnreached] = useState(false);
  // Play with no network, over whatever screen it was opened from.
  const [offline, setOffline] = useState<{ game?: string } | null>(null);
  // Offline play was opened from a game on the Games tab: go back to that tab.
  const [fromGames, setFromGames] = useState(false);
  const [tries, setTries] = useState(0);
  const verified = !!user && user.verified !== false;
  const seated = useRef(false);
  const rtcHandler = useRef<((from: number, data: any) => void) | null>(null);
  // Friends asked to the table the player is at. Kept here: the server's answer
  // to an invite that opens a table arrives before the table's screen is up.
  const [asked, setAsked] = useState<number[]>([]);
  const askedAt = useRef('');
  // The server drops an invite after ten minutes (InviteTTL), and a "no" never
  // reaches the table: either way it stops expecting that friend.
  const lapse = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const notify = useCallback((msg: string) => setToast(msg), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // What the server sets for every app: the voice servers to try, and whether
  // there are ads. They stay off until it says otherwise, so a slow or failed
  // request never shows one.
  const readConfig = () =>
    api<{ iceServers: IceServer[]; ads?: boolean }>('/api/config')
      .then((c) => {
        setIce(c.iceServers);
        setAdsSwitch(c.ads === true);
      })
      .catch(() => {});

  // Restore the saved login.
  useEffect(() => {
    (async () => {
      setUnreached(false);
      setBooting(true);
      try {
        const saved = await AsyncStorage.getItem('token');
        if (saved) {
          setUser(await api<User>('/api/me', undefined, saved));
          setToken(saved);
        }
      } catch (e: any) {
        // Throw away a login the server refuses (and this phone's push
        // registration with it), not one it merely could not be asked about.
        if (e?.status === 401) {
          await disablePush(null);
          await AsyncStorage.removeItem('token');
        } else setUnreached(true);
      }
      setBooting(false);
    })();
    api<GameInfo[]>('/api/games').then(setGames).catch(() => notify('Cannot reach the server'));
    readConfig();
  }, [tries]);

  // Ask again each time the table connection comes up. Opened with no network
  // (sw.js serves the page then), the first request for these failed.
  useEffect(() => {
    if (!online) return;
    api<GameInfo[]>('/api/games').then(setGames).catch(() => {});
    readConfig();
  }, [online]);

  // Ads need the server's switch and an account that has not paid to remove
  // them. Nothing is drawn until the phone apps have started Google's SDK.
  const adsWanted = canShowAds && adsSwitch && !!user && !user.adFree;
  useEffect(() => {
    if (adsWanted) startAds().then(() => setAdsStarted(true));
  }, [adsWanted]);
  const ads = adsWanted && adsStarted;

  // One socket for as long as we are logged in.
  useEffect(() => {
    if (!token || !verified || DELETE_PAGE) return;
    const c = new Conn(
      token,
      (m) => {
        switch (m.t) {
          case 'joined':
            seated.current = true;
            setChat(m.chat ?? []);
            if (askedAt.current !== m.room) {
              askedAt.current = m.room; // another table, nobody asked to it yet
              setAsked([]);
            }
            break;
          case 'room':
            if (!seated.current) break; // a late update for a table we already left
            setRoom((prev) => (!prev || prev.id !== m.room.id || m.room.v >= prev.v ? m.room : prev));
            // Someone who has arrived has had their invite: if they leave, ask afresh.
            setAsked((a) => {
              const waiting = a.filter((id) => !m.room.members.some((x: { id: number }) => x.id === id));
              return waiting.length === a.length ? a : waiting;
            });
            break;
          case 'chat':
            setChat((prev) =>
              // 50 is the server's chatHistory. A screen holds no line the table
              // has dropped, so what a deleted account said is gone here too.
              prev.some((x) => x.ts === m.m.ts && x.from === m.m.from && x.text === m.m.text) ? prev : [...prev, m.m].slice(-50),
            );
            break;
          case 'history': // the table's messages again, without ones now removed
            if (seated.current) setChat(m.chat ?? []);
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
            setInvite(null);
            setElsewhere(true);
            break;
          case 'deleted':
            accountGone.current(token);
            break;
          case 'invited':
            setAsked((a) => (a.includes(m.to) ? a : [...a, m.to]));
            clearTimeout(lapse.current[m.to]);
            lapse.current[m.to] = setTimeout(() => setAsked((a) => a.filter((id) => id !== m.to)), 10 * 60 * 1000);
            notify(m.push ? 'Invite sent. Stay here; they may not see it soon.' : 'Invite sent');
            break;
          case 'missed': // invited while away, and the table is gone
            setInvite((i) => (i?.from === m.from ? null : i));
            notify(`${m.name} invited you, but has left that table`);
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
      setOnline(false); // said here, at once: a closed connection reports nothing more
      seated.current = false;
      setConn(null);
      setRoom(null);
      setChat([]);
      setInvite(null); // one still waiting its turn belongs to this login
      askedAt.current = '';
      setAsked([]);
    };
  }, [token, verified, attempt]);

  // Sitting down at a table ends offline play.
  useEffect(() => {
    if (!room) return;
    setOffline(null);
    setFromGames(false);
  }, [room?.id]);

  // An invite to the table this player has since sat down at is done with.
  useEffect(() => {
    if (room && invite?.room === room.id) setInvite(null);
  }, [room?.id, invite?.room]);

  const onAuth = async (t: string, u: User) => {
    // The deletion page keeps no login: it may be a borrowed computer.
    if (!DELETE_PAGE) await AsyncStorage.setItem('token', t);
    setUser(u);
    setToken(t);
  };

  const logout = async () => {
    await disablePush(token);
    forgetGoogle();
    // Only the login that is ending is forgotten: another tab may have saved a different one.
    if (token && (await AsyncStorage.getItem('token')) === token) await AsyncStorage.removeItem('token');
    setElsewhere(false);
    setToken(null);
    setUser(null);
  };

  // The account was deleted, from here or from somewhere else. Held in a ref
  // because the table connection calls it long after it was set up.
  const accountGone = useRef((_ended: string | null) => {});
  accountGone.current = (ended: string | null) => {
    if (ended !== token) return; // a late word about a login already left
    if (user) AsyncStorage.removeItem(`welcomed:${user.id}`).catch(() => {});
    logout();
    notify('Your account has been deleted');
  };

  // A login can end while the app is open: it expires, or the account is
  // deleted elsewhere. The table connection is then refused without saying
  // why, so while it is down, ask.
  useEffect(() => {
    // An unconfirmed account has no table connection at all: keep asking.
    if (!token || DELETE_PAGE || (verified && (!conn || online))) return;
    let live = true;
    const t = setInterval(() => {
      api('/api/me', undefined, token).catch((e) => {
        if (!live || e.status !== 401) return;
        logout();
        notify('Please log in again');
      });
    }, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [conn, online, token, verified]);

  useEffect(() => {
    if (DELETE_PAGE) document.title = 'Delete your account · KhelNaBedu';
  }, []);

  const refreshUser = useCallback(() => {
    if (token) api<User>('/api/me', undefined, token).then(setUser).catch(() => {});
  }, [token]);

  let screen;
  if (DELETE_PAGE) {
    screen =
      booting || !fontsReady ? (
        <ActivityIndicator color={C.accent} style={{ flex: 1 }} />
      ) : (
        <DeletePage user={user} token={token} onAuth={onAuth} onDeleted={logout} onSignOut={() => { setToken(null); setUser(null); }} />
      );
  } else if (offline) {
    screen = <Offline start={offline.game} notify={notify} onExit={() => setOffline(null)} />;
  } else if (elsewhere && user) {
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
  } else if (unreached && !token) {
    screen = (
      <View style={s.elsewhere}>
        <Icon name="wifi-off" size={56} color={C.dim} />
        <Text style={[ui.h1, { textAlign: 'center' }]}>Cannot reach the server</Text>
        <Btn big label="Try again" style={{ alignSelf: 'stretch' }} onPress={() => setTries((n) => n + 1)} />
        <Btn big kind="ghost" label="Play offline" style={{ alignSelf: 'stretch' }} onPress={() => setOffline({})} />
      </View>
    );
  } else if (user && token && !verified) {
    screen = <Verify user={user} token={token} onDone={setUser} onLogout={logout} onDeleted={() => accountGone.current(token)} />;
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
        asked={asked}
        ads={ads}
        onRemoveAds={() => setPaywall(true)}
        onBlocked={dropInvite}
        notify={notify}
        refreshUser={refreshUser}
        onOffline={() => setOffline({})}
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
        onDeleted={() => accountGone.current(token)}
        ads={ads}
        onRemoveAds={() => setPaywall(true)}
        onBlocked={dropInvite}
        refreshUser={refreshUser}
        kept={homeFriends}
        openOnGames={fromGames}
        onOffline={(game) => {
          setFromGames(!!game);
          setOffline({ game });
        }}
      />
    );
  }

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      {screen}
      <Sheet waitsTurn visible={!!invite} onClose={() => setInvite(null)}>
        {invite && (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar name={invite.name} color={colorOf(invite.from)} size={64} />
              <Text style={[ui.h1, { textAlign: 'center' }]}>
                {invite.name} wants to play{invite.game ? ` ${invite.game}` : ''}
              </Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>
                {room ? 'Joining will take you out of this table.' : offline ? 'Joining closes offline play.' : 'Join their table to play and talk.'}
              </Text>
            </View>
            <Btn
              big
              label="Join them"
              disabled={!online}
              // Offline play closes once they are seated, not on the tap: the
              // table may have filled or gone.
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
      {user && token && !DELETE_PAGE && (
        <>
          <Paywall visible={paywall} token={token} onClose={() => setPaywall(false)} onBought={setUser} />
          {ads && <InterstitialHost onRemoveAds={() => setPaywall(true)} />}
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
