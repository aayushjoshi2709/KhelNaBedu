import AsyncStorage from '@react-native-async-storage/async-storage';
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold, useFonts } from '@expo-google-fonts/poppins';
import { disablePush } from './src/push';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StatusBar as RNStatusBar, StyleSheet, View } from 'react-native';
import { Text } from './src/text';
import { canShowAds, InterstitialHost, startAds } from './src/ads';
import { api, GONE } from './src/api';
import { Paywall } from './src/Paywall';
import { Auth } from './src/screens/Auth';
import { forgetGoogle } from './src/social';
import { DeletePage } from './src/screens/DeleteAccount';
import { Verify } from './src/screens/Verify';
import { Lobby } from './src/screens/Lobby';
import { Room } from './src/screens/Room';
import { Offline } from './src/offline/Offline';
import { Conn } from './src/socket';
import { announce } from './src/announce';
import { useTabTitle } from './src/tabTitle';
import { Icon } from './src/icons';
import { C, colorOf } from './src/theme';
import { Avatar, Btn, Sheet, ui, useCovered } from './src/ui';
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

// A friend asking, with when the ask came.
type Invite = { from: number; name: string; room: string; game?: string; answer?: boolean; at: number };
type Ring = { from: number; name: string; at: number };
// How long the server stands by each (InviteTTL and RingTTL). After that the
// pop-up only says what happened.
const INVITE_LASTS = 10 * 60_000;
const RING_LASTS = 60 * 60_000;

export default function App() {
  const [booting, setBooting] = useState(true);
  const [fontsLoaded, fontError] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold });
  // A font that fails, or takes longer than the web loader waits (12 s), must not
  // hold the app on its spinner: start in the system font. The browser still
  // swaps Poppins in when the file arrives.
  const fontsReady = fontsLoaded || !!fontError;
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  // What the sign-in screen starts from, kept on the device as 'login'. null:
  // nobody has logged in here. '': someone has, with no name to fill in (Google
  // or Apple). Otherwise the username.
  const [lastLogin, setLastLogin] = useState<string | null>(null);
  const [conn, setConn] = useState<Conn | null>(null);
  const [online, setOnline] = useState(false);
  const [room, setRoom] = useState<RoomT | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [games, setGames] = useState<GameInfo[]>([]);
  const [ice, setIce] = useState<IceServer[]>([]);
  const [toast, setToast] = useState('');
  const [invite, setInvite] = useState<Invite | null>(null);
  // A friend asking this player to come and play: no table yet.
  const [ring, setRing] = useState<Ring | null>(null);
  // When each friend's ask was last dealt with here: turned down with "Not now",
  // asked back, or met at a table. A friends list asked for before then may still
  // carry the ask, so Home does not read it from that one. A list asked for
  // afterwards says what is true, a newer ask included.
  const [dealt, setDealt] = useState<Record<number, number>>({});
  const deal = (ids: number[]) => {
    const now = Date.now();
    setDealt((d) => ({ ...d, ...Object.fromEntries(ids.map((id) => [id, now])) }));
  };
  // Home's friends list, kept while the player is at a table (Home is not drawn
  // there), so that it comes back with its card at once.
  const homeFriends = useRef<{ uid: number; list: FriendList } | null>(null);
  // Blocking someone drops an invite of theirs that has not been answered, and
  // takes them off the kept list.
  const dropInvite = (from: number) => {
    setInvite((i) => (i?.from === from ? null : i));
    setRing((r) => (r?.from === from ? null : r));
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
  // Friends rung a moment ago, who cannot be rung again yet (RingGap).
  const [rung, setRung] = useState<number[]>([]);
  const gap = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const notify = useCallback((msg: string) => {
    setToast(msg);
    announce(msg);
  }, []);
  // Under a pop-up it cannot be read, so its time starts once that is gone.
  const covered = useCovered();
  useEffect(() => {
    if (!toast || covered) return;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast, covered]);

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
        const login = await AsyncStorage.getItem('login');
        setLastLogin(login);
        if (saved) {
          setUser(await api<User>('/api/me', undefined, saved));
          setToken(saved);
          // Logged in since before this was kept: next time starts at Log in.
          if (login === null && !DELETE_PAGE) {
            await AsyncStorage.setItem('login', '');
            setLastLogin('');
          }
        }
      } catch (e: any) {
        // Throw away a login the server refuses (and this phone's push
        // registration with it), not one it merely could not be asked about.
        if (e?.status === 401) {
          await disablePush(null);
          await AsyncStorage.removeItem('token');
          if (e.message === GONE) {
            // Nothing to fill in for an account that is no more.
            await AsyncStorage.removeItem('login');
            setLastLogin(null);
          } else {
            // Someone did log in here: kept, so the next start knows it too.
            if ((await AsyncStorage.getItem('login')) === null) await AsyncStorage.setItem('login', '');
            setLastLogin((l) => l ?? '');
          }
        } else setUnreached(true);
      }
      setBooting(false);
    })();
    api<GameInfo[]>('/api/games').then(setGames).catch(() => notify('Could not connect. Check your internet.'));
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
            // A held seat is not the friend.
            deal(m.room.members.filter((x: { away: boolean }) => !x.away).map((x: { id: number }) => x.id));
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
            // One that waited for the app to open says how long ago it was made.
            setInvite({ from: m.from, name: m.name, room: m.room, game: m.game, answer: m.answer, at: Date.now() - (m.ago ?? 0) });
            // With a table to join, their ring has nothing left to ask.
            setRing((r) => (r?.from === m.from ? null : r));
            break;
          case 'ring':
            setRing({ from: m.from, name: m.name, at: Date.now() - (m.ago ?? 0) });
            break;
          case 'rang':
            deal([m.to]);
            setRung((a) => (a.includes(m.to) ? a : [...a, m.to]));
            clearTimeout(gap.current[m.to]);
            gap.current[m.to] = setTimeout(() => setRung((a) => a.filter((id) => id !== m.to)), 5 * 60 * 1000);
            notify('Ring sent. Stay in the app to hear back.');
            break;
          case 'kicked':
            setInvite(null);
            setRing(null);
            setElsewhere(true);
            break;
          case 'deleted':
            accountGone.current(token);
            break;
          case 'invited':
            // Asked from here, so their ring has nothing left to ask.
            deal([m.to]);
            setRing((r) => (r?.from === m.to ? null : r));
            setAsked((a) => (a.includes(m.to) ? a : [...a, m.to]));
            clearTimeout(lapse.current[m.to]);
            lapse.current[m.to] = setTimeout(() => setAsked((a) => a.filter((id) => id !== m.to)), 10 * 60 * 1000);
            notify(m.push ? 'Invite sent. Stay here; they may see it late.' : 'Invite sent');
            break;
          case 'missed': // invited while away, and the table is gone
            setInvite((i) => (i?.from === m.from ? null : i));
            notify(m.answer ? `${m.name} answered your ring, but has left that table` : `${m.name} invited you, but has left that table`);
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
      setRing(null);
      setDealt({});
      askedAt.current = '';
      setAsked([]);
      setRung([]);
    };
  }, [token, verified, attempt]);

  // Sitting down at a table ends offline play.
  useEffect(() => {
    if (!room) return;
    setOffline(null);
    setFromGames(false);
  }, [room?.id]);

  // An invite to the table this player has since sat down at is done with, and
  // so is a ring from someone who is at it.
  useEffect(() => {
    if (room && invite?.room === room.id) setInvite(null);
    if (ring && room?.members.some((x) => x.id === ring.from)) setRing(null);
  }, [room?.id, invite?.room, room?.members.length, ring?.from]);

  const onAuth = async (t: string, u: User, byPassword?: boolean) => {
    // The deletion page keeps no login: it may be a borrowed computer.
    if (!DELETE_PAGE) {
      const name = byPassword ? u.name : '';
      await AsyncStorage.setItem('token', t);
      await AsyncStorage.setItem('login', name);
      setLastLogin(name);
    }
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
    // Nothing to fill in for an account that is no more.
    AsyncStorage.removeItem('login').catch(() => {});
    setLastLogin(null);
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
        if (e.message === GONE) return accountGone.current(token);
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

  // What the pop-up shows (an invite has a table waiting, so it comes first),
  // and whether it has gone stale.
  const ask = invite ?? ring;
  const staleAt = invite ? invite.at + INVITE_LASTS : ring ? ring.at + RING_LASTS : 0;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!staleAt) return;
    const t = setTimeout(redraw, Math.max(0, staleAt - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [staleAt]);
  const stale = !!staleAt && Date.now() >= staleAt;
  // An invite nobody is waiting on any more gives way to a ring that is still
  // live, so that it neither covers the ring nor silences the tab's title.
  useEffect(() => {
    if (stale && invite && ring && Date.now() < ring.at + RING_LASTS) setInvite(null);
  }, [stale, invite, ring]);
  const dismissAsk = () => (invite ? setInvite(null) : setRing(null));
  // "Not now" is an answer: the friend is not named for this ask again, and a
  // pop-up of theirs waiting its turn does not come up. Closing one any other way
  // leaves the ask open.
  const notNow = (from: number) => {
    conn?.send({ t: 'later', to: from });
    deal([from]);
    setInvite((i) => (i?.from === from ? null : i));
    setRing((r) => (r?.from === from ? null : r));
  };
  const heading = !ask
    ? ''
    : stale
      ? invite?.answer
        ? `${ask.name} answered your ring earlier`
        : `${ask.name} asked you to play earlier`
      : !invite
        ? `${ask.name} rang you`
        : invite.answer
          ? `${invite.name} is up for a game`
          : `${invite.name} wants to play${invite.game ? ` ${invite.game}` : ''}`;
  // Getting up from a game this player is in ends it for the whole table.
  const playing = !!room?.game && !room.game.over;
  const stops = playing && !!user && !!room?.players?.includes(user.id);
  const stopping = room?.solo ? 'ends your game with the computer' : 'stops the game for everyone here';

  // Who sat down at this player's table while the browser tab was out of sight.
  const [arrived, setArrived] = useState(0);
  const sat = useRef<{ room: string; ids: number[] } | null>(null);
  useEffect(() => {
    const before = sat.current;
    sat.current = room ? { room: room.id, ids: room.members.map((m) => m.id) } : null;
    if (!room || room.auto || before?.room !== room.id || typeof document === 'undefined' || !document.hidden) return;
    const come = room.members.find((m) => !m.bot && m.id !== user?.id && !before.ids.includes(m.id));
    if (come) setArrived(come.id);
  }, [room?.id, room?.members]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const back = () => !document.hidden && setArrived(0);
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  const came = room?.members.find((m) => m.id === arrived);
  const myTurn = playing && !!user && room?.players?.[room.game.turn] === user.id;
  // A tab the account has moved on from has nothing to call the player back for.
  useTabTitle(elsewhere ? '' : ask && !stale ? heading : myTurn ? 'Your turn' : came && !playing ? `${came.name} is at your table` : '', DELETE_PAGE);

  let screen;
  if (DELETE_PAGE) {
    screen =
      booting || !fontsReady ? (
        <ActivityIndicator color={C.accent} style={{ flex: 1 }} />
      ) : (
        <DeletePage
          user={user}
          token={token}
          onAuth={onAuth}
          onDeleted={() => {
            // The app in this browser may have the name kept.
            AsyncStorage.getItem('login')
              .then((n) => (n && n.toLowerCase() === user?.name.toLowerCase() ? AsyncStorage.removeItem('login') : undefined))
              .catch(() => {});
            logout();
          }}
          onSignOut={() => { setToken(null); setUser(null); }}
        />
      );
  } else if (offline) {
    screen = <Offline start={offline.game} notify={notify} covered={!!invite || !!ring} onExit={() => setOffline(null)} />;
  } else if (elsewhere && user) {
    screen = (
      <View style={s.elsewhere}>
        <Icon name="cellphone-link" size={56} color={C.dim} />
        <Text style={[ui.h1, { textAlign: 'center' }]}>You are logged in on another device</Text>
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
        <Text style={[ui.h1, { textAlign: 'center' }]}>No connection</Text>
        <Btn big label="Try again" style={{ alignSelf: 'stretch' }} onPress={() => setTries((n) => n + 1)} />
        <Btn big kind="ghost" label="Play offline" style={{ alignSelf: 'stretch' }} onPress={() => setOffline({})} />
      </View>
    );
  } else if (user && token && !verified) {
    screen = <Verify user={user} token={token} onDone={setUser} onLogout={logout} onDeleted={() => accountGone.current(token)} />;
  } else if (!user || !token || !conn) {
    screen = <Auth onAuth={onAuth} last={lastLogin} />;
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
        rung={rung}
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
        rung={rung}
        dealt={dealt}
        onNotNow={notNow}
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
      {/* One pop-up for both, so that iOS never has to swap one for another: it
          drops the second. An invite has a table waiting, so it comes first. */}
      <Sheet
        waitsTurn
        visible={!!ask}
        restKey={ask ? `${invite ? 'invite' : 'ring'} ${ask.from} ${invite?.room ?? ''} ${stale} ${online}` : ''}
        onClose={dismissAsk}>
        {ask && stale ? (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar name={ask.name} color={colorOf(ask.from)} size={64} />
              <Text style={[ui.h1, { textAlign: 'center' }]}>{heading}</Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>They may not be waiting any more.</Text>
            </View>
            <Btn big kind="ghost" label="Close" onPress={dismissAsk} />
          </>
        ) : invite ? (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar name={invite.name} color={colorOf(invite.from)} size={64} />
              <Text style={[ui.h1, { textAlign: 'center' }]}>{heading}</Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>
                {stops ? `Joining ${stopping}.` : room ? 'Joining will take you out of this table.' : offline ? 'Joining closes offline play.' : 'Join their table to play and talk.'}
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
            {/* With the line down "Not now" cannot be told to anyone: the same button closes. */}
            <Btn kind="text" label={online ? 'Not now' : 'Close'} onPress={online ? () => notNow(invite.from) : dismissAsk} />
          </>
        ) : ring ? (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar name={ring.name} color={colorOf(ring.from)} size={64} />
              <Text style={[ui.h1, { textAlign: 'center' }]}>{heading}</Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>
                {/* As the server decides it (answer, in presence.go). */}
                {room
                  ? !room.auto && room.members.length < 8
                    ? 'They will be asked to join you at this table.'
                    : stops
                      ? `Playing together ${stopping}.`
                      : 'Playing together takes you out of this table.'
                  : offline
                    ? 'Playing closes offline play.'
                    : 'Play together: join their table, or open one for the two of you.'}
              </Text>
            </View>
            <Btn
              big
              label="Play together"
              disabled={!online}
              onPress={() => {
                conn?.send({ t: 'answer', to: ring.from });
                deal([ring.from]); // asked back: a list from before this would still say otherwise
                setRing(null);
              }}
            />
            {/* With the line down "Not now" cannot be told to anyone: the same button closes. */}
            <Btn kind="text" label={online ? 'Not now' : 'Close'} onPress={online ? () => notNow(ring.from) : dismissAsk} />
          </>
        ) : null}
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
