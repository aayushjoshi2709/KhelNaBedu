import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { InstallButton } from '../InstallButton';
import { Text, TextInput } from '../text';
import { api, within } from '../api';
import { Banner } from '../ads';
import { gameIcon, SOCIAL } from '../games';
import { useLevel } from '../level';
import { hasLevels } from '../rules';
import { GameTile } from '../gameCards';
import { Icon, type IconName } from '../icons';
import { enablePush, onPushTap, pushHint, pushState, refreshPush, turnPushOff, type PushState } from '../push';
import type { Conn } from '../socket';
import { ART, ART_LINE, C, colorOf, FACE, MAX_W, ON_ART, ON_ART_DIM, SEAT } from '../theme';
import type { Friend, FriendList, GameInfo, RoomInfo, User, Mission, Settings, Shop } from '../types';
import { RAIL_W, useLayout } from '../layout';
import { DeleteAccount } from './DeleteAccount';
import { InviteSheet, invitable } from './InviteSheet';
import { homeLead } from '../lead';
import { LevelSheet } from './LevelSheet';
import { Avatar, BlockAsk, Btn, ConnBar, IconTile, Sheet, SheetClose, ToggleRow, ui, Tap, useAndroidBack, FavBadge } from '../ui';

type Props = {
  user: User;
  token: string;
  conn: Conn;
  notify: (msg: string) => void;
  online: boolean;
  games: GameInfo[];
  onLogout: () => void;
  onDeleted: () => void; // the account was deleted from Me
  ads: boolean; // switched on, and this account has not paid to remove them
  onRemoveAds: () => void;
  onBlocked: (id: number) => void;
  refreshUser: () => void;
  kept: MutableRefObject<{ uid: number; list: FriendList } | null>; // the friends list, over visits to a table
  rung: number[]; // friends rung a moment ago
  dealt: Record<number, number>; // friend -> when their ask was last dealt with here
  onNotNow: (id: number) => void; // turn their ask down
  onOffline: (game?: string) => void; // play on this device, no network needed
  openOnGames?: boolean; // coming back from a game started on the Games tab
};

type Tab = 'home' | 'games' | 'friends' | 'tables' | 'me';
// Outline icon when idle, filled when selected, so the selected tab is told
// by shape as well as colour.
const TABS: { id: Tab; icon: IconName; on: IconName; label: string }[] = [
  { id: 'home', icon: 'home-variant-outline', on: 'home-variant', label: 'Home' },
  { id: 'games', icon: 'gamepad-variant-outline', on: 'gamepad-variant', label: 'Games' },
  { id: 'friends', icon: 'account-group-outline', on: 'account-group', label: 'Friends' },
  { id: 'tables', icon: 'cards-playing-outline', on: 'cards-playing', label: 'Tables' },
  { id: 'me', icon: 'account-circle-outline', on: 'account-circle', label: 'Me' },
];

// Buttons that change under the player's eyes rest a moment, so that a tap meant
// for what was there does nothing. '' stands for nothing known yet.
function useRest(key: string): boolean {
  const [armed, setArmed] = useState(key);
  useEffect(() => {
    if (armed === key) return;
    const t = setTimeout(() => setArmed(key), armed ? 800 : 0);
    return () => clearTimeout(t);
  }, [key]);
  return armed !== key;
}

// The code in what was typed or pasted: friends send it inside a whole message.
// Codes never use I, O, 0 or 1.
const codeIn = (text: string) => {
  const up = text.toUpperCase();
  const said = /\bCODE\W+([A-HJ-NP-Z2-9]{5})\b/.exec(up);
  if (said) return said[1];
  const codes = (s: string) => s.split(/[^A-Za-z0-9]+/).filter((w) => /^[A-HJ-NP-Z2-9]{5}$/.test(w));
  // One already in capitals, as the app writes them, before an ordinary word.
  return codes(text).pop() ?? codes(up).pop() ?? up.replace(/[^A-Z0-9]/g, '').slice(0, 5);
};

// A code that did not work stays in the box. What is pasted into it, wherever
// the caret was, takes its place: a message that names its code needs no help.
const pastedInto = (old: string, v: string) => {
  if (old.length === 5 && v.length >= 10 && !/\bcode\W+[A-HJ-NP-Z2-9]{5}\b/i.test(v))
    for (let i = 5; i >= 0; i--) if (v.startsWith(old.slice(0, i)) && v.endsWith(old.slice(i))) return v.slice(i, v.length - 5 + i);
  return v;
};

const gamesTogether = (n: number) => (n === 1 ? '1 game together' : `${n} games together`);
// Whoever was played with most recently comes first.
const byLast = (a: Friend, b: Friend) => (b.lastPlay ?? '').localeCompare(a.lastPlay ?? '');

// The lobby is four tabs, each with one job:
//   Home   - the one main thing: meet someone, or play with someone you know
//   Games  - pick a specific game
//   Friends - people you added, who is online, requests
//   Tables - join people who are already waiting
//   Me     - stats, leaderboard, remove ads, log out
export function Lobby({ user, token, conn, notify, online, games, onLogout, onDeleted, ads, onRemoveAds, onBlocked, refreshUser, kept, rung, dealt, onNotNow, onOffline, openOnGames }: Props) {
  const [tab, setTab] = useState<Tab>(openOnGames ? 'games' : 'home');
  useAndroidBack(tab === 'home' ? null : () => setTab('home')); // from Home, back leaves the app
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [roomsReady, setRoomsReady] = useState(false); // first fetch finished
  const keptList = kept.current?.uid === user.id ? kept.current.list : null;
  const [friendsReady, setFriendsReady] = useState(!!keptList);
  const [logoutAsk, setLogoutAsk] = useState(false);
  const [deleteAsk, setDeleteAsk] = useState(false);
  const deleting = useRef(false); // a request is in flight: the sheet stays
  // Shown once per account on this device, the first time Home opens.
  const [welcome, setWelcome] = useState(false);
  const welcomeKey = `welcomed:${user.id}`;
  useEffect(() => {
    AsyncStorage.getItem(welcomeKey).then((v) => setWelcome(!v)).catch(() => {});
  }, [welcomeKey]);
  const closeWelcome = () => {
    setWelcome(false);
    AsyncStorage.setItem(welcomeKey, '1').catch(() => {});
  };
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState({ cur: '', next: '', err: '', busy: false });
  const changePw = () => {
    setPw((p) => ({ ...p, busy: true, err: '' }));
    api('/api/password/change', { current: pw.cur, password: pw.next }, token)
      .then(() => {
        setPwOpen(false);
        notify('Password changed');
      })
      .catch((e) => setPw((p) => ({ ...p, busy: false, err: e.message })));
  };
  const [leaders, setLeaders] = useState<User[]>([]);
  const [shopOpen, setShopOpen] = useState(false);
  const [shop, setShop] = useState<Shop | null>(null);
  const openShop = () => {
    setShopOpen(true);
    api<Shop>('/api/shop', undefined, token).then(setShop).catch(() => notify('Could not load the shop. Try again.'));
  };
  const shopDo = (what: 'buy' | 'wear' | 'freeze', id: string) => {
    api<Shop>(`/api/shop/${what}`, { id }, token)
      .then((v) => {
        setShop(v);
        refreshUser();
      })
      .catch((e) => notify(e?.message || 'That did not work'));
  };
  const [week, setWeek] = useState<{ id: number; name: string; games: number; wins: number }[]>([]);
  const [code, setCode] = useState('');
  const [joinOpen, setJoinOpen] = useState(false);
  const [picked, setPicked] = useState<GameInfo | null>(null);
  // What is chosen in a second sheet, over the game's: it would crowd the first.
  const [second, setSecond] = useState<'' | 'invite' | 'level'>('');
  const lastLevel = useLevel(); // of the computer, as last chosen on this device
  const closePick = () => {
    setSecond('');
    setPicked(null);
  };
  const L = useLayout();
  const tight = L.width < 400; // no room for a whole name beside a worded button
  const [fl, setFlState] = useState<FriendList>(keptList ?? { friends: [], requests: [], sent: [] });
  // Every friends list goes through setFl, which remembers the one before.
  const flSeen = useRef<FriendList | null>(null);
  const fresh = useRef(false); // a list has arrived since Home was drawn
  const setFl = (l: FriendList, at: number) => {
    const list = { ...l, at };
    flSeen.current = list;
    fresh.current = true;
    kept.current = { uid: user.id, list };
    setFlState(list);
  };
  // Friends as the list has them, less any ask dealt with here since the list was
  // asked for: the server knows, but the next list is a few seconds away.
  const dealtWith = (id: number) => (dealt[id] ?? -1) >= (fl.at ?? 0);
  const friends = fl.friends.map((f) => (f.askedMe && dealtWith(f.id) ? { ...f, askedMe: undefined } : f));
  // Home's main card names one friend (see lead.ts). A name taken from the kept
  // list is chosen again once a new list is in.
  const named = useRef(0);
  // Someone whose ask was just dealt with is not held on to as the plain pick.
  const top = homeLead(friends, dealtWith(named.current) ? 0 : named.current);
  const lead = top?.f;
  named.current = fresh.current ? (lead?.id ?? 0) : 0;
  const heroId = lead?.id;
  // When the card changes under the player's eyes, its buttons rest a moment, so
  // a tap meant for what was there does not invite or match by mistake.
  const card = !friendsReady ? '' : `lead ${lead?.id ?? 0} ${top?.how ?? ''}`; // '': not known yet
  const resting = useRest(card) || !card; // nothing to tap on a blank card either
  // The list is read again every few seconds. Someone this player asked may
  // have accepted meanwhile: say so, and say what it earned only after the
  // server has confirmed that the "Add a friend" step is now paid.
  // `at` is now, at each call: a list says how things stood when it was asked for.
  const loadFriends = (at = Date.now()) =>
    api<FriendList>('/api/friends', undefined, token)
      .then((l) => {
        const was = flSeen.current;
        setFl(l, at);
        const pal = was && l.friends.find((f) => was.sent.some((x) => x.id === f.id));
        if (!pal) return;
        const open = missionsNow.current.find((m) => m.id === 'add' && !m.done);
        api<Mission[]>('/api/missions', undefined, token)
          .then((ms) => {
            setMissions(ms);
            const paid = !!open && !ms.some((m) => m.id === 'add' && !m.done);
            if (paid) refreshUser();
            notify(`${pal.name} accepted your friend request` + (paid ? ` · +${open.xp} XP` : ''));
          })
          .catch(() => notify(`${pal.name} accepted your friend request`));
      })
      .catch(() => {})
      .finally(() => setFriendsReady(true));
  useEffect(() => {
    loadFriends();
    const t = setInterval(() => loadFriends(), 6000);
    return () => clearInterval(t);
  }, []);
  // Accepting a friend request can finish a getting-started step; the server
  // then says how much XP it paid. Sending one pays nothing until it is accepted.
  const stepPaid = (l: FriendList, msg = '') => {
    if (l.xp) refreshUser();
    const text = [msg, l.xp ? `+${l.xp} XP` : ''].filter(Boolean).join(' · ');
    if (text) notify(text);
  };
  const friendAct = (path: 'add' | 'remove', id: number, at = Date.now()) =>
    api<FriendList>(`/api/friends/${path}`, { id }, token)
      .then((l) => {
        setFl(l, at);
        // Said from the answer: a request accepted here may have been taken
        // back meanwhile, which makes this a new request the other way.
        const said = l.friends.some((f) => f.id === id) ? 'You are now friends' : 'Friend request sent';
        stepPaid(l, path === 'add' ? said : '');
      })
      .catch((e) => notify(e.message));
  const [friend, setFriend] = useState<Friend | null>(null); // the friend whose menu is open
  const [removeAsk, setRemoveAsk] = useState(false);
  // The menu's friend as the latest list has them, not as they were when it
  // opened: it offers to invite one who is here and to ring one who is not.
  const mate = friend && (friends.find((f) => f.id === friend.id) ?? friend);
  // A button that changes under the finger rests a moment first.
  const menuResting = useRest(mate ? `${mate.id} ${mate.online} ${mate.reach} ${!!mate.room} ${!!mate.shut} ${!!mate.askedMe}` : '');
  const [addOpen, setAddOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  // Notifications: off until the player turns them on from Friends or Me.
  const [push, setPush] = useState<PushState>('unavailable');
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState(''); // how the last change went
  // The line on Friends that offers them goes for good once closed, or once the
  // switch has been turned off: asking again would be nagging.
  const promptKey = `pushPromptHidden:${user.id}`;
  const [promptHidden, setPromptHidden] = useState(true); // until read, so it does not flash
  useEffect(() => {
    AsyncStorage.getItem(promptKey).then((v) => setPromptHidden(!!v), () => setPromptHidden(false));
  }, [promptKey]);
  const hidePrompt = () => {
    setPromptHidden(true);
    AsyncStorage.setItem(promptKey, '1').catch(() => {});
  };
  useEffect(() => {
    pushState(token).then(setPush);
    // Said to the server again, then read back: a browser may have dropped it.
    refreshPush(token).catch(() => {}).then(() => pushState(token)).then(setPush);
    return onPushTap(() => setTab('friends'));
  }, []);
  const togglePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    let said = 'Notifications are off';
    if (push !== 'on') said = await enablePush(token);
    else if (await turnPushOff(token)) hidePrompt();
    else said = 'Could not turn notifications off. Try again.';
    setPushNote(said); // the pop-up covers the toast
    notify(said);
    setPush(await pushState(token));
    setPushBusy(false);
  };
  // What the player chose about being seen online and being told things.
  const [prefs, setPrefs] = useState<Settings | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsErr, setPrefsErr] = useState('');
  // Reads and saves go one at a time, and only the newest answer is shown, so
  // quick taps cannot leave a switch saying something the server does not have.
  // When the newest one fails, the switches show what the server last said.
  const prefsJobs = useRef<{ last: Promise<void>; count: number; saved: Settings | null }>({ last: Promise.resolve(), count: 0, saved: null });
  const askPrefs = (body?: object, chosen?: boolean) => {
    const q = prefsJobs.current;
    const mine = ++q.count;
    q.last = q.last.then(() =>
      within(api<Settings>('/api/settings', body, token)).then(
        (p) => {
          q.saved = p;
          if (mine === q.count) setPrefs(p);
        },
        (e) => {
          setPrefsErr(e.message);
          if (mine === q.count) setPrefs(q.saved);
          if (!chosen) return;
          notify(e.message); // the pop-up may be closed by now
          askPrefs(); // it may have been saved all the same
        },
      ),
    );
  };
  // Read when the Lobby opens and whenever the connection comes back. A device
  // that gets pushes also sends its clock, which quiet hours go by and which
  // moves with travel and summer time.
  useEffect(() => {
    if (online) askPrefs(push === 'on' ? { tz: -new Date().getTimezoneOffset() } : undefined);
  }, [token, online, push]);
  const openPrefs = () => {
    setPushNote('');
    setPrefsErr('');
    setPrefsOpen(true);
    askPrefs();
  };
  // The switch moves at once.
  const choose = (change: Partial<Settings>) => {
    setPrefs((p) => p && { ...p, ...change });
    setPrefsErr('');
    const tz = change.quiet ? { tz: -new Date().getTimezoneOffset() } : {};
    askPrefs({ ...change, ...tz }, true);
  };
  const [blocked, setBlocked] = useState<Friend[] | null>(null); // null until it has loaded
  const [blockedErr, setBlockedErr] = useState(false);
  const openBlocked = () => {
    setBlockedOpen(true);
    setBlockedErr(false);
    api<Friend[]>('/api/blocks', undefined, token).then(setBlocked).catch(() => setBlockedErr(true));
  };
  const unblock = (id: number) => api<Friend[]>('/api/unblock', { id }, token).then(setBlocked).catch((e) => notify(e.message));
  const create = (game?: string) => conn.send({ t: 'create', name: `${user.name}'s table`, game });
  const [missions, setMissions] = useState<Mission[]>([]);
  const missionsNow = useRef<Mission[]>([]); // for the timers above, which outlive a render
  missionsNow.current = missions;
  const [missionsReady, setMissionsReady] = useState(false);
  // Set when what is on screen may be out of date: the connection dropped, or
  // the missions could not be read. Coming (back) online reads them again.
  const stale = useRef(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  // Asking for the missions can itself pay a step that was finished while the
  // app was closed, after the XP on this screen was read. So the first answer
  // is followed by one fresh read of the player.
  const settled = useRef(false);
  useEffect(() => {
    api<Mission[]>('/api/missions', undefined, token)
      .then((ms) => {
        setMissions(ms);
        if (!settled.current) {
          settled.current = true;
          refreshUser();
        }
      })
      .catch(() => {
        stale.current = true;
      })
      .finally(() => setMissionsReady(true));
  }, [token, user.xp, fl.friends.length]);
  // A screen left open overnight still shows yesterday's streak and missions:
  // both are read again when the app or tab is looked at again, and after a
  // reconnect.
  const reread = useRef(() => {});
  reread.current = () => {
    // Notifications may have been allowed or blocked in the settings meanwhile.
    if (!pushBusy) {
      setPushNote('');
      pushState(token).then(setPush);
    }
    // Friends first: a request accepted meanwhile is then announced with the XP
    // its getting-started step paid.
    loadFriends()
      .then(() => api<Mission[]>('/api/missions', undefined, token))
      .then(setMissions)
      .catch(() => {})
      .finally(refreshUser);
  };
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && reread.current());
    return () => sub.remove();
  }, []);
  const wasOnline = useRef(online);
  useEffect(() => {
    if (wasOnline.current && !online) stale.current = true;
    wasOnline.current = online;
    if (online && stale.current) {
      stale.current = false;
      reread.current();
    }
  }, [online]);
  const missionsDone = missions.filter((m) => m.done).length;
  // A new player gets four one-time steps here in place of daily missions.
  const starting = missions.some((m) => m.start);
  const nextStep = missions.find((m) => !m.done);
  const [rec, setRec] = useState<Friend | null>(null); // a recent player who is not a friend yet
  const [asker, setAsker] = useState<Friend | null>(null); // whose friend request is open
  const [blocking, setBlocking] = useState(false); // the pop-up is asking whether to block
  // The one button on the getting-started sheet does whatever the next step
  // needs. "Add a friend" is done when someone has accepted, so while a
  // request waits the button offers the next most useful thing instead.
  const asked = fl.requests[0];
  // People from recent games who are neither friends nor waiting either way.
  const addable = fl.recent?.filter((f) => !f.tie && !f.declined) ?? [];
  const toAdd = addable[0];
  // Only the last eight are kept, so their absence proves nothing.
  const playedWith = (id: number) => !!fl.recent?.some((f) => f.id === id);
  // The friend on Home's card, so the two never name different people.
  const pal = (lead?.online ? lead : undefined) ?? [...fl.friends].filter((f) => f.online && !f.shut).sort((a, b) => Number(!!b.fav) - Number(!!a.fav))[0];
  const needFriend = nextStep?.id === 'add' || (nextStep?.id === 'together' && fl.friends.length === 0);
  // A request already received or sent says more than "Add a friend".
  const friendNews = !needFriend ? '' : asked ? `${asked.name} wants to be friends` : fl.sent[0] ? `Waiting for ${fl.sent[0].name} to accept` : '';
  const startLine = friendNews || `Next: ${nextStep?.text ?? ''}`;
  // The first-3-friends card says the same, beside its count.
  const circleNews = asked
    ? `${asked.name} wants to be friends`
    : fl.sent[0] ? `${fl.friends.length ? 'waiting' : 'Waiting'} for ${fl.sent[0].name} to accept` : '';
  const circleLine = circleNews
    ? `${fl.friends.length ? `${fl.friends.length} of 3 · ` : ''}${circleNews}`
    : fl.friends.length === 0 ? 'Games are better with people you know. Add one.' : `${fl.friends.length} of 3. Add someone you played with.`;
  const stepKind =
    nextStep?.id === 'first'
      ? 'pick'
      : nextStep?.id === 'meet'
        ? 'match'
        : needFriend
          ? asked
            ? 'accept'
            : toAdd
              ? 'recent'
              : fl.sent.length > 0
                ? 'meanwhile'
                : 'name'
          : pal
            ? 'pal'
            : 'table';
  const stepLabel = {
    pick: 'Pick a game',
    match: 'Find someone to play with',
    accept: 'Accept friend request',
    recent: `Add ${toAdd?.name ?? ''}`,
    meanwhile: 'Play with someone new',
    name: 'Add a friend',
    pal: `Play with ${pal?.name ?? ''}`,
    table: 'Open a table for a friend',
  }[stepKind];
  const stepNeedsNet = stepKind === 'match' || stepKind === 'meanwhile' || stepKind === 'table';
  // Accepting finishes "Add a friend", but not "Play with a friend".
  const onAccept = nextStep?.id === 'add' ? 'This step is done when they accept.' : 'When they accept, play a game together.';
  const stepHint = {
    pick: '',
    match: 'A game against the computer does not count for this one.',
    accept: `${asked?.name ?? ''} wants to be friends.`,
    recent: fl.sent[0]
      ? `Waiting for ${fl.sent[0].name} to accept. You could also add ${toAdd?.name ?? ''}, who you played with.`
      : `You played with ${toAdd?.name ?? ''}. ${onAccept}`,
    meanwhile: `Waiting for ${fl.sent[0]?.name ?? 'them'} to accept your request.`,
    name: `Add someone by their username. ${onAccept}`,
    pal: `${pal?.name ?? ''} is online.`,
    table: 'No friend is free right now. Open a table and share its code.',
  }[stepKind];
  const stepGo = () => {
    setMissionsOpen(false);
    if (stepKind === 'pick') return setTab('games');
    if (stepKind === 'match' || stepKind === 'meanwhile') return conn.send({ t: 'match', game: 'vibe' });
    if (stepKind === 'accept' && asked) return void friendAct('add', asked.id);
    if (stepKind === 'recent' && toAdd) return setRec(toAdd);
    if (stepKind === 'pal' && pal) return setFriend(pal);
    if (stepKind === 'table') return create('vibe');
    setTab('friends');
    setAddOpen(true);
  };
  const addRecent = (f: Friend, at = Date.now()) =>
    api<FriendList>('/api/friends/add', { name: f.name }, token)
      .then((l) => {
        setFl(l, at);
        stepPaid(l, l.friends.some((x) => x.id === f.id) ? 'You are now friends' : 'Friend request sent');
      })
      .catch((e) => notify(e.message));
  const [addName, setAddName] = useState('');
  const [addErr, setAddErr] = useState('');
  const closeFriend = () => {
    setFriend(null);
    setRemoveAsk(false);
    setBlocking(false);
  };
  const closeRec = () => {
    setRec(null);
    setBlocking(false);
  };
  const closeAsker = () => {
    setAsker(null);
    setBlocking(false);
  };
  const block = (who: Friend, reason: string) => {
    onBlocked(who.id); // at once: an invite of theirs may be waiting behind this pop-up
    return api('/api/block', { id: who.id, reason }, token)
      .then(() => {
        notify(reason ? `${who.name} blocked and reported` : `${who.name} blocked`);
        loadFriends();
      })
      .catch((e) => notify(e.message));
  };
  const addByName = () => {
    const at = Date.now();
    return api<FriendList>('/api/friends/add', { name: addName.trim() }, token)
      .then((l) => {
        const now = l.friends.some((f) => f.name.toLowerCase() === addName.trim().toLowerCase());
        setFl(l, at);
        setAddOpen(false);
        setAddName('');
        stepPaid(l, now ? 'You are now friends' : 'Friend request sent');
      })
      .catch((e) => setAddErr(e.message));
  };

  const loadBoards = () =>
    Promise.all([
      api<User[]>('/api/leaderboard').then(setLeaders),
      api<typeof week>('/api/week', undefined, token).then(setWeek),
    ]);
  const loadRooms = () => api<RoomInfo[]>('/api/rooms').then(setRooms).finally(() => setRoomsReady(true));
  // Your own row is on the weekly board wherever you stand, under the player
  // just ahead of you. Each row is [player, place].
  const myPlace = week.findIndex((u) => u.id === user.id);
  const weekRows = (myPlace < 5 ? [0, 1, 2, 3, 4] : [0, 1, 2, myPlace - 1, myPlace]).filter((i) => i < week.length).map((i) => [week[i], i + 1] as const);
  useEffect(() => {
    refreshUser();
    loadBoards().catch(() => {});
    loadRooms().catch(() => {});
    const t = setInterval(() => loadRooms().catch(() => {}), 4000);
    return () => clearInterval(t);
  }, []);
  // The boards are on Me and are not polled: they are read again on opening it.
  useEffect(() => {
    if (tab === 'me') loadBoards().catch(() => {});
  }, [tab]);
  // Pulling down reads again what the tabs show. Phones only: in a browser the
  // lists refresh themselves and reloading the page is its pull.
  const [pulling, setPulling] = useState(false);
  const pull = () => {
    setPulling(true);
    refreshUser();
    const missionsAgain = api<Mission[]>('/api/missions', undefined, token).then(setMissions);
    within(Promise.all([loadFriends(), loadRooms(), loadBoards(), missionsAgain]))
      .catch(() => notify('Could not refresh. Check your connection.'))
      .finally(() => setPulling(false));
  };

  const gameOf = (id: string) => games.find((g) => g.id === id);
  const tintOf = (id: string) => SEAT[Math.max(0, games.findIndex((g) => g.id === id)) % SEAT.length];
  const artOf = (id: string) => ART[Math.max(0, games.findIndex((g) => g.id === id)) % ART.length];
  // The code stays in the box after a try that failed, so that one letter can be
  // put right; a table that opens takes the lobby away.
  const join = () => {
    conn.send({ t: 'join', room: code });
    setJoinOpen(false);
  };
  // Listed tables are online ones, which seat as many as their game does.
  const seatsOf = (r: RoomInfo) => gameOf(r.game)?.max ?? r.max;
  const joinable = rooms.filter((r) => r.members < seatsOf(r) && !(r.auto && r.playing));

  const players = (g: GameInfo) => (g.min === g.max ? `${g.min} players` : `${g.min}–${g.max} players`);

  // Conversation games: wide cards with the description, one per row.
  const featureCard = (g: GameInfo) => (
    <Tap
      key={g.id}
      disabled={!online}
      onPress={() => setPicked(g)}
      style={({ pressed }) => [s.feature, { backgroundColor: artOf(g.id), width: L.wide ? Math.floor((L.pageW - 32 - 2 * L.gap) / 3) : '100%' }, pressed && { opacity: 0.8 }]}>
      <View style={s.artMark} pointerEvents="none">
        <Icon name={gameIcon(g.id)} size={120} color="rgba(255,255,255,0.10)" />
      </View>
      <IconTile solid icon={gameIcon(g.id)} tint={artOf(g.id)} size={56} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[ui.h2, { color: ON_ART }]}>{g.name}</Text>
        <Text style={[ui.dim, { color: ON_ART_DIM }]}>{g.desc}</Text>
        <Text style={[s.count, { color: ON_ART_DIM }]}>{players(g)}</Text>
      </View>
    </Tap>
  );

  // Everything else: a two-column grid, icon first. With no connection these
  // still open, for playing offline.
  const gridCard = (g: GameInfo) => (
    <GameTile key={g.id} id={g.id} name={g.name} meta={players(g)} tint={artOf(g.id)} width={L.cardW} onPress={() => setPicked(g)} />
  );

  // A label stands in for everything a row or a tile shows, so it has to say it.
  const where = (f: Friend) => (f.room ? 'At a table' : f.online ? 'Online' : 'Offline');
  const due = (f: Friend) => !!f.streak && !f.today;
  const rowSays = (f: Friend) =>
    `${[f.name, f.fav ? 'favourite' : '', f.askedMe ? 'asked you to play' : '', where(f), f.streak ? `${f.streak} day streak together` : '', due(f) ? 'play today' : ''].filter(Boolean).join(', ')}. Open friend menu`;
  const tileSays = (f: Friend) =>
    [f.name, 'Played recently', f.online ? 'Online' : '', f.tie === 'friend' ? (f.room ? 'At a table' : '') : f.tie === 'sent' ? 'Request sent' : f.tie === 'asked' ? 'Wants to be friends' : 'Add friend'].filter(Boolean).join(', ');

  // A tab carries a dot only for what waits for your answer, and says so aloud.
  const waiting = fl.requests.length;
  const dotted = (t: Tab) => t === 'friends' && waiting > 0;
  const tabName = (t: (typeof TABS)[number]) => (dotted(t.id) ? `${t.label}, ${waiting} friend request${waiting === 1 ? '' : 's'}` : t.label);

  const tabsEl = L.wide ? (
    <View style={s.rail}>
      <Text style={s.brand}>KhelNaBedu</Text>
      {TABS.map((t) => {
        const on = tab === t.id;
        return (
          <Tap key={t.id} style={({ pressed }) => [s.railItem, on && { backgroundColor: ART[0] }, pressed && { opacity: 0.85 }]} onPress={() => setTab(t.id)} accessibilityRole="tab" accessibilityLabel={tabName(t)} accessibilityState={{ selected: on }}>
            <Icon name={on ? t.on : t.icon} size={24} color={on ? ON_ART : C.dim} />
            <Text style={[s.railLabel, on && { color: ON_ART }]}>{t.label}</Text>
            {dotted(t.id) && <View style={s.railDot} />}
          </Tap>
        );
      })}
    </View>
  ) : (
    <View style={[s.tabs, { maxWidth: L.readW }]}>
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <Tap key={t.id} style={s.tab} onPress={() => setTab(t.id)} accessibilityRole="tab" accessibilityLabel={tabName(t)} accessibilityState={{ selected: on }}>
              {/* Drawn anew when picked: updated in place, the pill lost its round corners on Android. */}
              <View key={String(on)} style={[s.tabIcon, on && { backgroundColor: ART[0] }]}>
                <Icon name={on ? t.on : t.icon} size={24} color={on ? ON_ART : C.dim} />
                {dotted(t.id) && <View style={s.badge} />}
              </View>
              <Text style={[s.tabLabel, on && { color: C.text }]}>{t.label}</Text>
            </Tap>
          );
        })}
      </View>
  );

  const pageMax = tab === 'games' ? L.pageW : L.readW;
  const someoneNew = (
    <Tap
      disabled={!online || resting}
      onPress={() => conn.send({ t: 'match', game: 'vibe' })}
      accessibilityRole="button"
      style={({ pressed }) => [s.heroQuiet, pressed && s.heroQuietDown, (!online || resting) && { opacity: 0.45 }]}>
      <Text style={s.heroQuietText}>Play with someone new</Text>
    </Tap>
  );
  return (
    <View style={{ flex: 1, flexDirection: L.wide ? 'row' : 'column' }}>
      {L.wide && tabsEl}
      <View style={{ flex: 1 }}>
      <ConnBar online={online} onOffline={() => onOffline()} />

      <ScrollView
        contentContainerStyle={[s.page, { maxWidth: pageMax }]}
        refreshControl={
          Platform.OS === 'web' ? undefined : (
            <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={C.violet} colors={[C.violet]} progressBackgroundColor={C.cardHi} />
          )
        }>
        <TabFade key={tab}>
        {tab === 'home' && (
          <>
            <View style={s.helloRow}>
              <Text style={[s.hello, { flex: 1 }]} numberOfLines={1}>Hi {user.name}</Text>
              <InstallButton style={s.install} />
            </View>
            <View style={s.hero}>
              <View style={s.artMark} pointerEvents="none">
                <Icon name="hand-wave" size={150} color="rgba(255,255,255,0.10)" />
              </View>
              {/* Blank until the friends list is in, so the card never shows one offer and then another. */}
              {!friendsReady && <ActivityIndicator color={ON_ART} style={StyleSheet.absoluteFill} />}
              <View style={!friendsReady && { opacity: 0 }}>
                {lead ? (
                  <>
                    <Tap
                      onPress={() => setFriend(lead)}
                      accessibilityRole="button"
                      accessibilityLabel={`${lead.name}. Open friend menu`}
                      style={({ pressed }) => pressed && { opacity: 0.7 }}>
                      <View style={s.heroFace}>
                        <Avatar name={lead.name} color={colorOf(lead.id)} size={52} />
                        {lead.online && <View style={[s.onDot, s.heroDot]} />}
                      </View>
                      <Text style={[ui.h1, { color: ON_ART }]} numberOfLines={2}>
                        Play with {lead.name}
                      </Text>
                    </Tap>
                    <Text style={[ui.dim, { marginBottom: 16, color: ON_ART_DIM }]}>
                      {!online
                        ? ' '
                        : lead.askedMe
                          ? `Asked you to play · ${lead.room ? 'At a table' : lead.online ? 'Online now' : 'Away'}`
                          : (lead.streak ?? 0) > 1
                            ? `Online now · ${lead.streak} days in a row together${lead.today ? '' : ' · play today'}`
                            : (lead.games ?? 0) > 1
                              ? `Online now · ${lead.games} games together`
                              : 'Online now'}
                    </Text>
                    {/* Keyed by person: a press that began on someone else is dropped with
                        their button. */}
                    {top!.how === 'invite' ? (
                      <Btn
                        key={`invite ${lead.id}`}
                        big
                        label="Invite to play"
                        say={`Invite to play with ${lead.name}`}
                        disabled={!online || resting}
                        onPress={() => conn.send({ t: 'invite', to: lead.id })}
                      />
                    ) : top!.how === 'join' ? (
                      <Btn
                        key={`join ${lead.id}`}
                        big
                        label="Join them"
                        say={`Join them at ${lead.name}'s table`}
                        disabled={!online || resting}
                        onPress={() => conn.send({ t: 'join', room: lead.room })}
                      />
                    ) : (
                      <Btn
                        key={`ring ${lead.id}`}
                        big
                        label={rung.includes(lead.id) ? 'Rang them' : 'Ring them'}
                        say={rung.includes(lead.id) ? `Rang them, ${lead.name}` : `Ring them, ${lead.name}`}
                        disabled={!online || resting || rung.includes(lead.id)}
                        onPress={() => conn.send({ t: 'ring', to: lead.id })}
                      />
                    )}
                    {someoneNew}
                  </>
                ) : (
                  <>
                    <View style={s.heroIcon}>
                      <Icon name="hand-wave" size={30} color={ON_ART} />
                    </View>
                    <Text style={[ui.h1, { color: ON_ART }]}>Make a new friend</Text>
                    <Text style={[ui.dim, { marginBottom: 16, color: ON_ART_DIM }]}>
                      Play a quick game with someone new. It helps you start talking, with voice if you both want.
                    </Text>
                    <Btn big label="Find someone to play with" onPress={() => conn.send({ t: 'match', game: 'vibe' })} disabled={!online || resting} />
                  </>
                )}
              </View>
            </View>
            <View style={s.progressRow}>
              <IconTile fill={!user.streak} icon="fire" tint={user.streak ? C.accent : C.hi} size={44} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ui.h2}>{user.streak ? `${user.streak} day streak` : 'No streak yet'}</Text>
                <Text style={ui.dim}>
                  {user.today ? 'Played today' : user.streak ? 'Play today to keep it going' : 'Play one game to start it'}
                </Text>
              </View>
              <View style={s.levelBox}>
                <Text style={s.levelText}>Level {user.level ?? 1}</Text>
                <View style={s.bar}>
                  <View style={[s.barFill, { width: `${levelPct(user)}%` }]} />
                </View>
              </View>
            </View>

            {fl.friends.some((f) => f.online && f.id !== heroId) && (
              <>
                <Text style={[ui.caption, s.section]}>{lead?.online ? 'Also online' : 'Friends online'}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingTop: 4 }}>
                  {fl.friends
                    .filter((f) => f.online && f.id !== heroId)
                    .sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || byLast(a, b))
                    .map((f) => (
                      <Tap key={f.id} onPress={() => setFriend(f)} style={({ pressed }) => [s.onFriend, pressed && s.pressed]}>
                        <View>
                          <Avatar name={f.name} color={colorOf(f.id)} size={56} />
                          <View style={s.onDot} />
                          {f.fav && <FavBadge />}
                        </View>
                        <Text style={s.onName} numberOfLines={1}>
                          {f.name}
                        </Text>
                        <Text style={s.onState}>{f.room ? 'At a table' : 'Online'}</Text>
                      </Tap>
                    ))}
                </ScrollView>
              </>
            )}

            {missions.length > 0 && (
              <Tap
                onPress={() => setMissionsOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={
                  starting
                    ? `Getting started. ${missionsDone} of ${missions.length} done. ${startLine}`
                    : `Today's missions. ${missionsDone} of ${missions.length} done`
                }
                style={({ pressed }) => [s.progressRow, pressed && s.pressed]}>
                <IconTile fill icon={starting ? 'stairs-up' : 'target'} tint={ART[0]} size={44} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={ui.h2}>{starting ? 'Getting started' : "Today's missions"}</Text>
                  <Text style={ui.dim}>
                    {starting
                      ? startLine
                      : missionsDone === missions.length
                        ? 'All done. New ones tomorrow.'
                        : `${missionsDone} of ${missions.length} done`}
                  </Text>
                </View>
                {starting ? (
                  <View style={s.stepPill}>
                    <Text style={s.stepPillText}>
                      {missionsDone} of {missions.length}
                    </Text>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {missions.map((m) => (
                      <View key={m.id} style={[s.mDot, m.done && { backgroundColor: C.accent, borderColor: C.accent }]}>
                        {m.done && <Icon name="check" size={12} color={C.onAccent} />}
                      </View>
                    ))}
                  </View>
                )}
              </Tap>
            )}

            {friendsReady && missionsReady && !starting && fl.friends.length < 3 && (
              <Tap
                onPress={() => {
                  setTab('friends');
                  // A request waiting there is answered first.
                  if (!asked) setAddOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Your first three friends. ${fl.friends.length} of 3. ${circleNews}`}
                style={({ pressed }) => [s.progressRow, pressed && s.pressed]}>
                <IconTile fill icon="account-multiple-plus" tint={ART[3]} size={44} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={ui.h2}>Your first 3 friends</Text>
                  <Text style={ui.dim}>{circleLine}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={[s.mDot, i < fl.friends.length && { backgroundColor: C.accent, borderColor: C.accent }]}>
                      {i < fl.friends.length && <Icon name="check" size={12} color={C.onAccent} />}
                    </View>
                  ))}
                </View>
              </Tap>
            )}

            {!!fl.recent?.some((f) => f.id !== lead?.id) && (
              <>
                <Text style={[ui.caption, s.section]}>Play again</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingTop: 4 }}>
                  {fl.recent.filter((f) => f.id !== lead?.id).map((f) => (
                    <Tap
                      key={f.id}
                      accessibilityRole="button"
                      accessibilityLabel={tileSays(f)}
                      onPress={() => (f.tie === 'friend' ? setFriend(f) : setRec(f))}
                      style={({ pressed }) => [s.onFriend, pressed && s.pressed]}>
                      <View>
                        <Avatar name={f.name} color={colorOf(f.id)} size={56} />
                        {f.online && <View style={s.onDot} />}
                        {f.fav && <FavBadge />}
                      </View>
                      <Text style={s.onName} numberOfLines={1}>
                        {f.name}
                      </Text>
                      <Text style={s.onState}>
                        {f.tie === 'friend' ? (f.room ? 'At a table' : f.online ? 'Invite' : f.reach ? 'Ring' : 'Friend') : f.tie === 'sent' ? 'Request sent' : f.tie === 'asked' ? 'Wants to be friends' : 'Add friend'}
                      </Text>
                    </Tap>
                  ))}
                </ScrollView>
              </>
            )}

            {!lead && <Text style={[ui.caption, s.section]}>Already friends?</Text>}
            <Tap disabled={!online} onPress={() => create('vibe')} style={({ pressed }) => [s.listRow, !!lead && s.section, pressed && s.pressed]}>
              <IconTile fill icon="handshake" tint={ART[1]} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h2}>{lead ? 'Open a private table' : 'Play with a friend'}</Text>
                <Text style={ui.dim}>{lead ? 'Share its code with anyone you like' : 'Open a private table and share its code'}</Text>
              </View>
              <Icon name="chevron-right" size={22} color={C.mute} />
            </Tap>
            <Tap disabled={!online} onPress={() => setJoinOpen(true)} style={({ pressed }) => [s.listRow, pressed && s.pressed]}>
              <IconTile fill icon="key-variant" tint={ART[2]} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h2}>I have a code</Text>
                <Text style={ui.dim}>Join the table someone shared with you</Text>
              </View>
              <Icon name="chevron-right" size={22} color={C.mute} />
            </Tap>

            {joinable.length > 0 && (
              <Tap onPress={() => setTab('tables')} style={s.nudge}>
                <View style={s.liveDot} />
                <Text style={s.nudgeText}>
                  {joinable.length} {joinable.length === 1 ? 'table is' : 'tables are'} waiting for players
                </Text>
                <Icon name="chevron-right" size={22} color={C.mute} />
              </Tap>
            )}
          </>
        )}

        {tab === 'games' && (
          <>
            <Text style={ui.h1}>Games</Text>
            <Text style={ui.dim}>Pick one, then choose who to play it with.</Text>
            <Text style={[ui.caption, s.section]}>Get to know each other</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: L.gap }}>{games.filter((g) => SOCIAL.includes(g.id)).map(featureCard)}</View>
            <Text style={[ui.caption, s.section]}>Play together</Text>
            <View style={[s.grid, { gap: L.gap }]}>{games.filter((g) => !SOCIAL.includes(g.id)).map(gridCard)}</View>
          </>
        )}

        {tab === 'friends' && (
          <>
            <Text style={ui.h1}>Friends</Text>
            {push === 'off' && !promptHidden && fl.friends.length > 0 && (
              <View style={s.promptRow}>
                <Tap onPress={togglePush} style={[s.nudge, { flex: 1 }]}>
                  <Icon name="bell-outline" size={20} color={C.dim} />
                  <Text style={s.nudgeText}>Know when a friend wants to play</Text>
                  <Text style={s.nudgeAct}>Turn on</Text>
                </Tap>
                <Tap onPress={hidePrompt} accessibilityRole="button" accessibilityLabel="Hide this suggestion" style={s.promptClose}>
                  <Icon name="close" size={18} color={C.dim} />
                </Tap>
              </View>
            )}
            {fl.requests.length > 0 && <Text style={[ui.caption, s.section]}>Wants to be friends</Text>}
            {fl.requests.map((f) => (
              <View key={f.id} style={s.listRow}>
                <Avatar name={f.name} color={colorOf(f.id)} size={44} />
                {/* Who is asking must be readable in full: two lines if need be. */}
                {/* In a View of its own: on the web a long name would not shrink otherwise. */}
                <View style={{ flex: 1 }}>
                  <Text style={ui.h2} numberOfLines={2}>
                    {f.name}
                  </Text>
                  {playedWith(f.id) && <Text style={ui.dim}>You played together</Text>}
                </View>
                <Btn small label="Accept" icon={tight ? 'check-bold' : undefined} style={tight && s.iconBtn} onPress={() => friendAct('add', f.id)} />
                <Tap onPress={() => setAsker(f)} hitSlop={8} style={s.rowMenu} accessibilityRole="button" accessibilityLabel={`${f.name}: decline or block`}>
                  <Icon name="dots-vertical" size={22} color={C.mute} />
                </Tap>
              </View>
            ))}
            {fl.sent.length > 0 && <Text style={[ui.caption, s.section]}>Waiting for them to accept</Text>}
            {fl.sent.map((f) => (
              <View key={f.id} style={s.listRow}>
                <Avatar name={f.name} color={colorOf(f.id)} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={ui.h2} numberOfLines={2}>
                    {f.name}
                  </Text>
                  <Text style={ui.dim}>Request sent</Text>
                </View>
                <Btn small kind="ghost" label="Cancel" onPress={() => friendAct('remove', f.id)} />
              </View>
            ))}
            {!friendsReady && <ActivityIndicator color={C.violet} style={{ marginTop: 32 }} />}
            {friendsReady && fl.friends.length === 0 && fl.requests.length === 0 && fl.sent.length === 0 && (
              <View style={s.empty}>
                <Icon name="account-group" size={40} color={C.mute} />
                <Text style={[ui.dim, { textAlign: 'center', paddingHorizontal: 24 }]}>
                  No friends yet. Play a game, then tap someone's picture at the table to add them.
                </Text>
                <Btn small kind="ghost" label="Find someone to play with" disabled={!online} onPress={() => conn.send({ t: 'match', game: 'vibe' })} />
              </View>
            )}
            {fl.friends.length > 0 && <Text style={[ui.caption, s.section]}>Your friends</Text>}
            {[...friends]
              .sort((a, b) => (b.askedMe ?? 0) - (a.askedMe ?? 0) || Number(!!b.fav) - Number(!!a.fav) || Number(b.online) - Number(a.online) || byLast(a, b))
              .map((f) => (
                // The row is not itself a button: it holds buttons of its own.
                <View key={f.id} style={s.listRow}>
                  <Tap onPress={() => setFriend(f)} accessibilityRole="button" accessibilityLabel={rowSays(f)} style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.7 }]}>
                    <View>
                      <Avatar name={f.name} color={colorOf(f.id)} size={44} />
                      {f.online && <View style={s.onDot} />}
                      {f.fav && <FavBadge />}
                    </View>
                    {/* The name has a line to itself: beside the row's buttons a narrow phone has little else to give it. A long one takes two. */}
                    <View style={{ flex: 1 }}>
                      <Text style={ui.h2} numberOfLines={2}>
                        {f.name}
                      </Text>
                      <View style={s.statusLine}>
                        {!!f.streak && (
                          <View style={s.fstreak} accessibilityLabel={`${f.streak} day streak together`}>
                            <Icon name="fire" size={13} color={C.onAccent} />
                            <Text style={s.fstreakText}>{f.streak}</Text>
                          </View>
                        )}
                        <Text style={[ui.dim, { flexShrink: 1 }, f.online && { color: C.good }]}>
                          {f.askedMe ? 'Asked you to play' : where(f)}
                          {due(f) && !f.askedMe ? ' · play today' : ''}
                        </Text>
                      </View>
                    </View>
                  </Tap>
                  {/* "Busy", as on the Tables tab: a game of strangers under way, or no seat left. */}
                  {!!f.room && <Btn small kind="ghost" label={f.shut ? 'Busy' : 'Join'} say={f.shut ? `Busy: ${f.name}'s table has no place just now` : `Join ${f.name}'s table`} icon={tight && !f.shut ? 'login' : undefined} style={tight && (f.shut ? s.busyBtn : s.iconBtn)} disabled={!online || f.shut} onPress={() => conn.send({ t: 'join', room: f.room })} />}
                  {f.online && !f.room && <Btn small kind="ghost" label="Invite" say={`Invite ${f.name}`} icon={tight ? 'send' : undefined} style={tight && s.iconBtn} disabled={!online} onPress={() => conn.send({ t: 'invite', to: f.id })} />}
                  {/* Someone away with notifications on can be rung. */}
                  {!f.online && f.reach && !f.room && (
                    <Btn small kind="ghost" label={rung.includes(f.id) ? 'Rang' : 'Ring'} say={rung.includes(f.id) ? `Rang ${f.name}` : `Ring ${f.name}`} icon={tight ? (rung.includes(f.id) ? 'bell-check-outline' : 'bell-ring-outline') : undefined} style={tight && s.iconBtn} disabled={!online || rung.includes(f.id)} onPress={() => conn.send({ t: 'ring', to: f.id })} />
                  )}
                  <Tap onPress={() => setFriend(f)} hitSlop={8} style={s.rowMenu} accessibilityRole="button" accessibilityLabel={`${f.name}: more options`}>
                    <Icon name="dots-vertical" size={22} color={C.mute} />
                  </Tap>
                </View>
              ))}
          </>
        )}

        {tab === 'tables' && (
          <>
            <Text style={ui.h1}>Open tables</Text>
            <Text style={ui.dim}>People who are waiting or playing right now.</Text>
            <View style={{ height: 4 }} />
            {!roomsReady && <ActivityIndicator color={C.violet} style={{ marginTop: 32 }} />}
            {roomsReady && rooms.length === 0 && (
              <View style={s.empty}>
                <Icon name="cards-playing-outline" size={40} color={C.mute} />
                <Text style={[ui.dim, { textAlign: 'center', paddingHorizontal: 24 }]}>
                  No open tables right now. A table shows up here when someone is waiting for players.
                </Text>
                <Btn small kind="ghost" label="Find someone to play with" disabled={!online} onPress={() => conn.send({ t: 'match', game: 'vibe' })} />
              </View>
            )}
            {rooms.map((r) => {
              const full = r.members >= seatsOf(r);
              const closed = full || (r.auto && r.playing);
              return (
                <Tap
                  key={r.id}
                  disabled={!online || closed}
                  onPress={() => conn.send({ t: 'join', room: r.id })}
                  style={({ pressed }) => [s.listRow, pressed && s.pressed]}>
                  <IconTile fill icon={gameIcon(r.game)} tint={artOf(r.game)} size={44} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={ui.h2} numberOfLines={1}>
                      {r.auto ? gameOf(r.game)?.name ?? r.name : r.name}
                    </Text>
                    <View style={s.roomMeta}>
                      {!r.auto && (
                        <Text style={ui.dim} numberOfLines={1}>
                          {gameOf(r.game)?.name ?? r.game}
                        </Text>
                      )}
                      {r.auto && (
                        <View style={[ui.pill, { backgroundColor: C.violetTint, paddingVertical: 1 }]}>
                          <Text style={[ui.pillText, { color: C.violet }]}>ONLINE</Text>
                        </View>
                      )}
                      {r.playing && (
                        <View style={[ui.pill, { backgroundColor: C.goodTint, paddingVertical: 1 }]}>
                          <Text style={[ui.pillText, { color: C.good }]}>PLAYING</Text>
                        </View>
                      )}
                      <Text style={s.seatText}>
                        {r.members}/{seatsOf(r)}
                      </Text>
                    </View>
                  </View>
                  <View style={[s.joinPill, closed && { backgroundColor: C.cardHi, borderBottomWidth: 0 }]}>
                    <Text style={[s.joinText, closed && { color: C.mute }]}>{full ? 'Full' : closed ? 'Busy' : 'Join'}</Text>
                  </View>
                </Tap>
              );
            })}
          </>
        )}

        {tab === 'me' && (
          <>
            <View style={s.profile}>
              <View style={s.artMark} pointerEvents="none">
                <Icon name="controller-classic" size={150} color="rgba(255,255,255,0.10)" />
              </View>
              <View style={s.ring}>
                <Avatar name={user.name} color={colorOf(user.id)} size={72} frame={user.frame} />
              </View>
              <Text style={[ui.h1, { color: ON_ART }]}>{user.name}</Text>
              <Text style={{ color: ON_ART_DIM, fontSize: 14, fontWeight: '800' }}>
                Level {user.level ?? 1} · {(user.nextAt ?? 50) - (user.xp ?? 0)} XP to level {(user.level ?? 1) + 1}
              </Text>
              <View style={[s.bar, { width: '60%', alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.25)' }]}>
                <View style={[s.barFill, { width: `${levelPct(user)}%` }]} />
              </View>
              {user.adFree && (
                <View style={[ui.pill, { backgroundColor: 'rgba(255,255,255,0.22)', alignSelf: 'center' }]}>
                  <Text style={[ui.pillText, { color: ON_ART }]}>AD-FREE</Text>
                </View>
              )}
            </View>
            <View style={s.stats}>
              <View style={[s.stat, { backgroundColor: ART[1] }]}>
                <Text style={s.statNum}>{user.played}</Text>
                <Text style={[ui.caption, { color: ON_ART_DIM }]}>Games with people</Text>
              </View>
              <View style={[s.stat, { backgroundColor: ART[4] }]}>
                <Text style={s.statNum}>{user.wins}</Text>
                <Text style={[ui.caption, { color: ON_ART_DIM }]}>Wins</Text>
              </View>
              <View style={[s.stat, { backgroundColor: ART[2] }]}>
                <Text style={s.statNum}>{user.streak ?? 0}</Text>
                <Text style={[ui.caption, { color: ON_ART_DIM }]}>Day streak</Text>
              </View>
            </View>

            <Tap style={({ pressed }) => [s.listRow, pressed && s.pressed]} onPress={openShop} accessibilityRole="button" accessibilityLabel="Open the shop">
              <IconTile icon="circle-multiple" tint={C.accent} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h2}>{user.coins ?? 0} coins</Text>
                <Text style={ui.dim}>Every game earns coins. Spend them on frames and streak freezes.</Text>
              </View>
              <Icon name="chevron-right" size={22} color={C.mute} />
            </Tap>

            {week.length > 1 && (
              <>
                <Text style={[ui.caption, s.section]}>This week with friends</Text>
                <Tap style={[ui.card, { paddingVertical: 6 }]} onPress={() => setTab('friends')}>
                  {weekRows.map(([u, place]) => (
                    <View key={u.id} style={[s.leader, u.id === user.id && s.leaderMe]}>
                      <Text style={[s.rank, s.rankNum]}>{place}</Text>
                      <Avatar name={u.name} color={colorOf(u.id)} size={28} />
                      <Text style={s.leaderName} numberOfLines={1}>
                        {u.id === user.id ? 'You' : u.name}
                      </Text>
                      <Text style={s.wins}>{u.games} {u.games === 1 ? 'game' : 'games'}</Text>
                    </View>
                  ))}
                  <Text style={[ui.dim, { paddingVertical: 8, textAlign: 'center' }]}>Counts every game you play. Starts again on Monday.</Text>
                </Tap>
              </>
            )}

            <Text style={[ui.caption, s.section]}>Top players</Text>
            <View style={[ui.card, { paddingVertical: 6 }]}>
              {leaders.length === 0 && <Text style={[ui.dim, { paddingVertical: 8 }]}>Win a game to get on this list.</Text>}
              {leaders.slice(0, 5).map((u, i) => (
                <View key={u.id} style={[s.leader, u.id === user.id && s.leaderMe]}>
                  {i < 3 ? (
                    <View style={s.rank}>
                      <Icon name="medal" size={22} color={i === 0 ? C.accent : C.dim} />
                    </View>
                  ) : (
                    <Text style={[s.rank, s.rankNum]}>{i + 1}</Text>
                  )}
                  <Avatar name={u.name} color={colorOf(u.id)} size={28} />
                  <Text style={s.leaderName} numberOfLines={1}>
                    {u.id === user.id ? 'You' : u.name}
                  </Text>
                  <Text style={s.wins}>{u.wins} {u.wins === 1 ? 'win' : 'wins'}</Text>
                </View>
              ))}
            </View>

            <Text style={[ui.caption, s.section]}>Account</Text>
            {ads && (
              <Tap style={({ pressed }) => [s.listRow, pressed && s.pressed]} onPress={onRemoveAds}>
                <IconTile fill icon="advertisements-off" tint={ART[2]} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={ui.h2}>Remove ads</Text>
                  <Text style={ui.dim}>₹99 once, for all your devices</Text>
                </View>
                <Icon name="chevron-right" size={22} color={C.mute} />
              </Tap>
            )}
            <Tap style={({ pressed }) => [s.listRow, pressed && s.pressed]} onPress={openPrefs}>
              <IconTile fill icon={prefs?.hidden ? 'eye-off' : 'bell'} tint={ART[1]} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h2}>Notifications & privacy</Text>
                <Text style={ui.dim}>
                  {prefs?.hidden ? 'You appear offline to friends' : push === 'off' || push === 'blocked' ? 'Notifications are off' : 'Who can see and reach you'}
                </Text>
              </View>
              <Icon name="chevron-right" size={22} color={C.mute} />
            </Tap>
            <Tap style={({ pressed }) => [s.listRow, pressed && s.pressed]} onPress={openBlocked}>
              <IconTile fill icon="account-cancel" tint={ART[0]} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h2}>Blocked players</Text>
                <Text style={ui.dim}>People you will not play with</Text>
              </View>
              <Icon name="chevron-right" size={22} color={C.mute} />
            </Tap>
            <Tap style={({ pressed }) => [s.listRow, pressed && s.pressed]} onPress={() => (setPw({ cur: '', next: '', err: '', busy: false }), setPwOpen(true))}>
              <IconTile fill icon="lock-reset" tint={ART[2]} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h2}>Change password</Text>
                <Text style={ui.dim}>Pick a new one</Text>
              </View>
              <Icon name="chevron-right" size={22} color={C.mute} />
            </Tap>
            <Btn kind="danger" label="Log out" onPress={() => setLogoutAsk(true)} />
            <Btn kind="text" label="Delete account" onPress={() => setDeleteAsk(true)} />
          </>
        )}
        </TabFade>
      </ScrollView>

      {tab === 'friends' && (
        <View style={[s.sticky, { maxWidth: L.readW }]}>
          <Btn label="Add a friend" kind={fl.requests.length > 0 ? 'ghost' : 'primary'} onPress={() => setAddOpen(true)} />
        </View>
      )}
      {ads && <Banner onRemoveAds={onRemoveAds} />}

      </View>
      {!L.wide && tabsEl}

      <Sheet
        visible={missionsOpen}
        onClose={() => setMissionsOpen(false)}
        footer={
          <>
            {starting && !!nextStep && <Btn big label={stepLabel} onPress={stepGo} disabled={stepNeedsNet && !online} />}
            <SheetClose onPress={() => setMissionsOpen(false)} />
          </>
        }>
        <Text style={ui.h1}>{starting ? 'Getting started' : "Today's missions"}</Text>
        <Text style={ui.dim}>
          {starting ? 'Four steps to your first friend. Each pays XP once. No time limit.' : 'Each one pays XP once. New missions every day.'}
        </Text>
        {missions.map((m) => (
          <View key={m.id} style={[s.mRow, starting && m === nextStep && s.mRowNext]}>
            <Icon name={m.done ? 'check-circle' : 'circle-outline'} size={26} color={m.done ? C.accent : C.mute} />
            <View style={{ flex: 1 }}>
              <Text style={[ui.h2, m.done && { color: C.dim }]}>{m.text}</Text>
              {m.goal > 1 && (
                <Text style={ui.dim}>
                  {m.have} of {m.goal}
                </Text>
              )}
              {starting && m === nextStep && !!stepHint && <Text style={ui.dim}>{stepHint}</Text>}
            </View>
            {m.done ? (
              <Text style={s.mEarned}>Earned</Text>
            ) : (
              <View style={s.mXp}>
                <Text style={s.mXpText}>+{m.xp} XP</Text>
              </View>
            )}
          </View>
        ))}
      </Sheet>
      <Sheet visible={!!asker} onClose={closeAsker}>
        {asker && !blocking && (
          <>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Avatar name={asker.name} color={colorOf(asker.id)} size={64} />
              <Text style={ui.h1}>{asker.name}</Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>{playedWith(asker.id) ? 'You played together · Wants to be friends' : 'Wants to be friends'}</Text>
            </View>
            <Btn
              big
              label="Accept friend request"
              onPress={() => {
                friendAct('add', asker.id);
                closeAsker();
              }}
            />
            <Btn
              kind="ghost"
              label="Decline"
              onPress={() => {
                friendAct('remove', asker.id);
                closeAsker();
              }}
            />
            <Btn kind="text" label="Block or report" onPress={() => setBlocking(true)} />
            <SheetClose onPress={closeAsker} />
          </>
        )}
        {asker && blocking && (
          <BlockAsk
            name={asker.name}
            note="You will not play with them again, and they cannot send you friend requests."
            onBlock={(reason) => {
              block(asker, reason);
              closeAsker();
            }}
            onCancel={() => setBlocking(false)}
          />
        )}
      </Sheet>
      <Sheet visible={!!rec} onClose={closeRec}>
        {rec && !blocking && (
          <>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Avatar name={rec.name} color={colorOf(rec.id)} size={64} />
              <Text style={ui.h1}>{rec.name}</Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>
                {rec.tie === 'sent'
                  ? 'You played together. Your friend request is waiting for them.'
                  : 'You played together. Friends can invite each other to a table any time.'}
              </Text>
            </View>
            {rec.tie !== 'sent' && <Btn big label={rec.tie === 'asked' ? 'Accept friend request' : 'Add as a friend'} onPress={() => { addRecent(rec); closeRec(); }} />}
            <Btn kind="text" label="Block or report" onPress={() => setBlocking(true)} />
            <SheetClose onPress={closeRec} />
          </>
        )}
        {rec && blocking && (
          <BlockAsk
            name={rec.name}
            note="You will not play with them again, and they cannot send you friend requests."
            onBlock={(reason) => {
              block(rec, reason);
              closeRec();
            }}
            onCancel={() => setBlocking(false)}
          />
        )}
      </Sheet>
      <Sheet visible={!!friend} onClose={closeFriend}>
        {friend && mate && !removeAsk && !blocking && (
          <>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Avatar name={friend.name} color={colorOf(friend.id)} size={64} />
              <Text style={ui.h1}>{friend.name}</Text>
              <Text style={[ui.dim, mate.online && { color: C.good }]}>
                {mate.askedMe ? 'Asked you to play · ' : ''}
                {mate.room ? 'At a table' : mate.online ? 'Online' : 'Offline'}
              </Text>
              <View style={s.fstreakBox}>
                <Icon name={mate.streak ? 'fire' : 'account-multiple'} size={20} color={mate.streak || mate.games ? C.accent : C.mute} />
                <View style={{ flex: 1 }}>
                  {/* Kept for good: a missed day takes nothing from it. */}
                  {!!mate.games && <Text style={ui.h2}>{gamesTogether(mate.games)}</Text>}
                  <Text style={ui.dim}>
                    {mate.streak
                      ? `${mate.streak} day streak. ${mate.today ? 'Played today.' : 'Play a game today to keep it.'}`
                      : 'Play a game together to start a streak.'}
                  </Text>
                </View>
              </View>
            </View>
            {mate.room && mate.shut ? (
              <Text style={[ui.dim, { textAlign: 'center' }]}>Their table has no place for you just now.</Text>
            ) : mate.room ? (
              <Btn
                big
                label="Join their table"
                disabled={!online || menuResting}
                onPress={() => {
                  conn.send({ t: 'join', room: mate.room });
                  closeFriend();
                }}
              />
            ) : mate.online ? (
              <Btn
                big
                label="Invite to play"
                disabled={!online || menuResting}
                onPress={() => {
                  conn.send({ t: 'invite', to: mate.id });
                  closeFriend();
                }}
              />
            ) : mate.reach ? (
              <Btn
                big
                label={rung.includes(mate.id) ? 'Rang them' : 'Ring them'}
                disabled={!online || menuResting || rung.includes(mate.id)}
                onPress={() => {
                  conn.send({ t: 'ring', to: mate.id });
                  closeFriend();
                }}
              />
            ) : (
              <Text style={[ui.dim, { textAlign: 'center' }]}>You cannot reach them just now. Invite them when they are online.</Text>
            )}
            {!!mate.askedMe && (
              <Btn
                kind="text"
                label="Not now"
                say={`Not now: stop showing that ${mate.name} asked you to play`}
                disabled={!online || menuResting}
                onPress={() => {
                  onNotNow(mate.id);
                  closeFriend();
                }}
              />
            )}
            <Btn
              kind="ghost"
              label={friend.fav ? 'Remove from favourites' : 'Add to favourites'}
              onPress={() => {
                const at = Date.now();
                api<FriendList>('/api/friends/fav', { id: friend.id, on: !friend.fav }, token)
                  .then((l) => {
                    setFl(l, at);
                    // Refresh whoever is open now. A slow reply must not put another
                    // person under a Block question, or reopen a closed menu.
                    setFriend((cur) => cur && (l.friends.find((f) => f.id === cur.id) ?? cur));
                  })
                  .catch((e) => notify(e.message));
              }}
            />
            <Btn kind="danger" label="Remove friend" onPress={() => setRemoveAsk(true)} />
            <Btn kind="text" label="Block or report" onPress={() => setBlocking(true)} />
            <SheetClose onPress={closeFriend} />
          </>
        )}
        {friend && blocking && (
          <BlockAsk
            name={friend.name}
            note="You will stop being friends and will not play together again. They cannot send you friend requests."
            onBlock={(reason) => {
              block(friend, reason);
              closeFriend();
            }}
            onCancel={() => setBlocking(false)}
          />
        )}
        {friend && removeAsk && (
          <>
            <Text style={ui.h1}>Remove {friend.name}?</Text>
            <Text style={ui.dim}>They will leave your friends list and you will leave theirs.</Text>
            <Btn
              big
              kind="danger"
              label="Remove friend"
              onPress={() => {
                friendAct('remove', friend.id);
                closeFriend();
              }}
            />
            <Btn kind="text" label="Keep" onPress={() => setRemoveAsk(false)} />
          </>
        )}
      </Sheet>

      <Sheet visible={welcome} onClose={closeWelcome}>
        <Text style={ui.h1}>Welcome, {user.name}</Text>
        <Text style={ui.dim}>This is a place to make friends by playing together. Here is how it goes.</Text>
        {WELCOME.map((w, i) => (
          <View key={w.title} style={s.step}>
            <IconTile fill icon={w.icon} tint={ART[(i + 1) % ART.length]} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={ui.h2}>{w.title}</Text>
              <Text style={ui.dim}>{w.text}</Text>
            </View>
          </View>
        ))}
        <Btn big label="Got it" onPress={closeWelcome} />
      </Sheet>

      <Sheet visible={shopOpen} onClose={() => setShopOpen(false)}>
        <Text style={ui.h1}>Shop</Text>
        <Text style={ui.dim}>You have {shop?.coins ?? user.coins ?? 0} coins. Every game earns more.</Text>
        {shop && (
          <View style={s.listRow}>
            <IconTile icon="snowflake" tint={FACE[1]} />
            <View style={{ flex: 1 }}>
              <Text style={ui.h2}>Streak freeze</Text>
              <Text style={ui.dim}>
                Keeps your streak if you miss one day. You hold {shop.freezes} of {shop.freezeMax}.
              </Text>
            </View>
            <Btn
              small
              label={shop.freezes >= shop.freezeMax ? 'Full' : `${shop.freezePrice} coins`}
              disabled={shop.freezes >= shop.freezeMax || shop.coins < shop.freezePrice}
              onPress={() => shopDo('freeze', '')}
            />
          </View>
        )}
        <Text style={[ui.caption, { marginTop: 4 }]}>Frames · friends see yours at the table</Text>
        <View style={s.shopGrid}>
          {(shop?.items ?? []).map((it) => {
            const wearing = shop?.frame === it.id;
            const short = it.price - (shop?.coins ?? 0);
            return (
              <Tap
                key={it.id}
                disabled={!it.owned && short > 0}
                onPress={() => shopDo(it.owned ? 'wear' : 'buy', wearing ? '' : it.id)}
                accessibilityRole="button"
                accessibilityLabel={`${it.name}, ${it.owned ? (wearing ? 'wearing, tap to take off' : 'tap to wear') : `${it.price} coins`}`}
                style={({ pressed }) => [s.shopItem, wearing && { borderColor: C.violet, backgroundColor: C.violetTint }, pressed && { opacity: 0.8 }]}>
                <Avatar name={user.name} color={colorOf(user.id)} size={56} frame={it.id} />
                <Text style={s.shopName} numberOfLines={1}>{it.name}</Text>
                <Text style={[s.shopPrice, wearing && { color: C.violet }, !it.owned && short > 0 && { color: C.mute }]}>
                  {wearing ? 'Wearing' : it.owned ? 'Wear' : short > 0 ? `${short} more coins` : `${it.price} coins`}
                </Text>
              </Tap>
            );
          })}
        </View>
      </Sheet>
      <Sheet visible={logoutAsk} onClose={() => setLogoutAsk(false)}>
        <Text style={ui.h1}>Log out?</Text>
        <Text style={ui.dim}>You will need to log in again to come back.</Text>
        <Btn big kind="danger" label="Log out" onPress={onLogout} />
        <Btn kind="text" label="Stay" onPress={() => setLogoutAsk(false)} />
      </Sheet>

      <Sheet visible={deleteAsk} onClose={() => !deleting.current && setDeleteAsk(false)}>
        {deleteAsk && <DeleteAccount user={user} token={token} onDeleted={onDeleted} onCancel={() => setDeleteAsk(false)} onBusy={(b) => (deleting.current = b)} />}
      </Sheet>

      <Sheet visible={pwOpen} onClose={() => setPwOpen(false)}>
        <Text style={ui.h1}>Change password</Text>
        <Text style={ui.dim}>Leave the first box empty if you signed up with Google or Apple and never set one.</Text>
        <TextInput
          style={[ui.input, /current/i.test(pw.err) && { borderColor: C.bad }]}
          placeholder="Current password"
          placeholderTextColor={C.mute}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          value={pw.cur}
          onChangeText={(v) => setPw((p) => ({ ...p, cur: v, err: '' }))}
          accessibilityLabel="Current password"
        />
        <TextInput
          style={[ui.input, /new password/i.test(pw.err) && { borderColor: C.bad }]}
          placeholder="New password, at least 6 characters"
          placeholderTextColor={C.mute}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          maxLength={72}
          value={pw.next}
          onChangeText={(v) => setPw((p) => ({ ...p, next: v, err: '' }))}
          accessibilityLabel="New password"
        />
        {!!pw.err && <Text style={{ color: C.bad, fontSize: 14, fontWeight: '600', marginLeft: 4 }}>{pw.err}</Text>}
        <Btn big label="Save new password" busy={pw.busy} disabled={pw.next.length < 6} onPress={changePw} />
        <Btn kind="text" label="Cancel" onPress={() => setPwOpen(false)} />
      </Sheet>

      <Sheet visible={prefsOpen} onClose={() => setPrefsOpen(false)}>
        <Text style={ui.h1}>Notifications & privacy</Text>
        {!!prefsErr && <Text style={{ color: C.bad, fontSize: 14, fontWeight: '600', marginLeft: 4 }}>{prefsErr}</Text>}
        {!prefs && !prefsErr && <Text style={ui.dim}>Loading…</Text>}
        {prefs && (
          <ToggleRow title="Appear offline" note="Friends see you as offline. Your games still count in “This week with friends”." on={prefs.hidden} onPress={() => choose({ hidden: !prefs.hidden })} />
        )}
        {push === 'unavailable' ? (
          <Text style={ui.dim}>{pushHint()}</Text>
        ) : (
          <ToggleRow
            title="Notifications"
            note={pushNote || (push === 'blocked' ? (Platform.OS === 'web' ? 'Blocked in your browser settings' : 'Turned off in your phone settings') : Platform.OS === 'web' ? 'In this browser' : 'On this phone')}
            on={push === 'on'}
            disabled={pushBusy}
            onPress={togglePush}
          />
        )}
        {push === 'on' && prefs && (
          <>
            <ToggleRow title="Invites to play" note="A friend rings you or asks you to join" on={prefs.invites} onPress={() => choose({ invites: !prefs.invites })} />
            <ToggleRow title="Friend requests" note="New ones, and when yours is accepted" on={prefs.friends} onPress={() => choose({ friends: !prefs.friends })} />
            <ToggleRow title="Quiet at night" note="Nothing from 11 pm to 8 am" on={prefs.quiet} onPress={() => choose({ quiet: !prefs.quiet })} />
          </>
        )}
        <SheetClose onPress={() => setPrefsOpen(false)} />
      </Sheet>
      <Sheet visible={blockedOpen} onClose={() => setBlockedOpen(false)}>
        <Text style={ui.h1}>Blocked players</Text>
        {!blocked && <Text style={ui.dim}>{blockedErr ? 'Could not load this list. Close and try again.' : 'Loading…'}</Text>}
        {blocked?.length === 0 && (
          <Text style={ui.dim}>You have not blocked anyone. To block a player, tap their picture at a table.</Text>
        )}
        {blocked?.map((f) => (
          <View key={f.id} style={s.listRow}>
            <Avatar name={f.name} color={colorOf(f.id)} size={44} />
            <Text style={[ui.h2, { flex: 1 }]} numberOfLines={1}>
              {f.name}
            </Text>
            <Btn small kind="ghost" label="Unblock" onPress={() => unblock(f.id)} />
          </View>
        ))}
        <SheetClose onPress={() => setBlockedOpen(false)} />
      </Sheet>

      {/* The field and its button stay under what scrolls, so the keyboard never covers them. */}
      <Sheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        footer={
          <>
            <TextInput
              style={[ui.input, !!addErr && { borderColor: C.bad }]}
              placeholder="Their username"
              placeholderTextColor={C.mute}
              autoCapitalize="none"
              autoCorrect={false}
              // With people to pick from, the keyboard would only hide them.
              autoFocus={addable.length === 0}
              maxLength={16}
              value={addName}
              onChangeText={(v) => (setAddName(v), setAddErr(''))}
              onSubmitEditing={() => addName.trim().length > 0 && addByName()}
              returnKeyType="send"
              accessibilityLabel="Friend's username"
            />
            {!!addErr && <Text style={{ color: C.bad, fontSize: 14, fontWeight: '600', marginLeft: 4 }}>{addErr}</Text>}
            <Btn big label="Send request" disabled={addName.trim().length === 0} onPress={addByName} />
          </>
        }>
        <Text style={ui.h1}>Add a friend</Text>
        <Text style={ui.dim}>
          {addable.length ? 'Add someone you played with, or type a username.' : 'Type their username.'} They become a friend once they accept.
        </Text>
        {addable.slice(0, 3).map((f) => (
          <View key={f.id} style={s.listRow}>
            <Avatar name={f.name} color={colorOf(f.id)} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={ui.h2} numberOfLines={2}>
                {f.name}
              </Text>
            </View>
            <Btn
              small
              kind="ghost"
              label="Add"
              say={`Add ${f.name}`}
              // The sheet goes, so that what happened can be read.
              onPress={() => {
                addRecent(f);
                setAddOpen(false);
                setAddName('');
                setAddErr('');
              }}
            />
          </View>
        ))}
      </Sheet>

      <Sheet visible={joinOpen} onClose={() => (setJoinOpen(false), setCode(''))}>
        <Text style={ui.h1}>Join with code</Text>
        <Text style={ui.dim}>Type the code, or paste the message your friend sent.</Text>
        <TextInput
          style={ui.codeInput}
          placeholder="CODE"
          placeholderTextColor={C.mute}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          value={code}
          onChangeText={(v) => setCode(codeIn(pastedInto(code, v)))}
          onSubmitEditing={() => code.length === 5 && join()}
          returnKeyType="go"
          accessibilityLabel="Table code"
        />
        <Btn big label="Join table" disabled={!online || code.length < 5} onPress={join} />
      </Sheet>

      <Sheet
        visible={!!picked}
        onClose={closePick}
        over={
          picked && (
            <>
              <InviteSheet
                visible={second === 'invite'}
                title="Invite a friend"
                note={`To play ${picked.name} with you.`}
                friends={invitable(friends, []).filter((f) => f.online)}
                online={online}
                onInvite={(id) => {
                  conn.send({ t: 'invite', to: id, game: picked.id });
                  closePick();
                }}
                onClose={() => setSecond('')}
              />
              <LevelSheet
                visible={second === 'level'}
                disabled={!online}
                onClose={() => setSecond('')}
                onPick={(level) => {
                  conn.send({ t: 'solo', game: picked.id, level });
                  closePick();
                }}
              />
            </>
          )
        }>
        {picked && (
          <>
            <View style={s.pickHead}>
              <IconTile fill icon={gameIcon(picked.id)} tint={artOf(picked.id)} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h1}>{picked.name}</Text>
                <Text style={ui.dim}>{picked.desc}</Text>
              </View>
            </View>
            {!online && !SOCIAL.includes(picked.id) ? (
              <Btn
                big
                label="Play offline"
                onPress={() => {
                  onOffline(picked.id);
                  setPicked(null);
                }}
              />
            ) : (
              <Btn
                big
                label="Find someone online"
                disabled={!online}
                onPress={() => {
                  conn.send({ t: 'match', game: picked.id });
                  setPicked(null);
                }}
              />
            )}
            {!online && !SOCIAL.includes(picked.id) && <Text style={[ui.dim, { textAlign: 'center' }]}>No connection, so online play has to wait.</Text>}
            {online && invitable(fl.friends, []).some((f) => f.online) && (
              <Btn kind="ghost" label="Invite a friend" onPress={() => setSecond('invite')} />
            )}
            {online && !SOCIAL.includes(picked.id) && (
              <Btn
                kind="ghost"
                label="Play with computer"
                onPress={() => {
                  if (hasLevels(picked.id)) return setSecond('level');
                  // Also where it changes nothing: "Try a different game" at
                  // that table goes on at the level it was opened with.
                  conn.send({ t: 'solo', game: picked.id, level: lastLevel });
                  closePick();
                }}
              />
            )}
            {(online || SOCIAL.includes(picked.id)) && (
              <Btn
                kind="ghost"
                label="Play with someone I know"
                disabled={!online}
                onPress={() => {
                  create(picked.id);
                  setPicked(null);
                }}
              />
            )}
            {online && !SOCIAL.includes(picked.id) && (
              <Btn
                kind="text"
                small
                label="Play offline"
                onPress={() => {
                  onOffline(picked.id);
                  setPicked(null);
                }}
              />
            )}
          </>
        )}
      </Sheet>
    </View>
  );
}

// A tab's content fades in and rises a little, so a tab change reads as a
// change of place instead of a hard cut. 180ms sits in the 150-300ms range.
function TabFade({ children }: { children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  return (
    <Animated.View style={{ gap: 12, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

// How far through the current level, 0-100. Never quite empty, so the bar
// always shows there is something to fill.
const levelPct = (u: User) => {
  const at = u.levelAt ?? 0;
  const next = u.nextAt ?? 50;
  return Math.max(4, Math.min(100, Math.round((((u.xp ?? 0) - at) / Math.max(1, next - at)) * 100)));
};

const WELCOME: { icon: IconName; title: string; text: string }[] = [
  { icon: 'gamepad-variant', title: 'Pick a game', text: 'Find someone new to play with, or open a table for people you know.' },
  { icon: 'microphone', title: 'Talk while you play', text: 'Turn on voice or type a message. The game gives you something to talk about.' },
  { icon: 'account-plus', title: 'Make friends', text: 'Tap a player at the table to add them as a friend and play again later.' },
];

const s = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  page: { padding: 16, paddingTop: 16, gap: 12, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  offline: { backgroundColor: C.badTint, paddingVertical: 4, alignItems: 'center' },
  offlineText: { color: C.bad, fontSize: 14, fontWeight: '800' },
  hello: { color: C.dim, fontSize: 16, fontWeight: '700' },
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // Taller than the line it sits on, without pushing the page down when it appears.
  install: { marginVertical: -6 },
  progressRow: ui.row,
  levelBox: { width: 84, gap: 6, alignItems: 'flex-end' },
  levelText: { color: C.text, fontSize: 14, fontWeight: '800' },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.hi, overflow: 'hidden', alignSelf: 'stretch' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: C.accent },
  hero: { backgroundColor: '#5B3FE0', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: ART_LINE, overflow: 'hidden' },
  artMark: { position: 'absolute', right: -24, bottom: -28 },
  heroIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  section: { marginTop: 16 },
  heroFace: { width: 52, marginBottom: 12 },
  heroDot: { borderColor: '#5B3FE0' },
  heroQuiet: { minHeight: 48, marginTop: 4, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  heroQuietDown: { backgroundColor: 'rgba(255,255,255,0.14)' },
  heroQuietText: { color: ON_ART, fontSize: 16, fontWeight: '800' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowMenu: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  listRow: ui.row,
  pressed: { backgroundColor: C.hi, transform: [{ scale: 0.98 }] },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: ART_LINE, overflow: 'hidden' },
  featureIcon: { fontSize: 40 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  chev: { color: C.mute, fontSize: 24, fontWeight: '800' },
  count: { color: C.mute, fontSize: 14, fontWeight: '700' },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 4, marginTop: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.good },
  nudgeAct: { color: C.violet, fontSize: 14, fontWeight: '700' },
  promptRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  promptClose: { width: 44, height: 44, marginTop: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  nudgeText: { color: C.dim, fontSize: 16, fontWeight: '600', flex: 1 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 24, borderRadius: 16, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed' },
  roomMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  seatText: { color: C.mute, fontSize: 14, fontWeight: '700' },
  joinPill: {
    backgroundColor: C.accent, borderRadius: 10, height: 40, paddingHorizontal: 16, justifyContent: 'center',
    borderBottomWidth: 3, borderBottomColor: C.accentEdge,
  },
  joinText: { color: C.onAccent, fontWeight: '800', fontSize: 14 },
  profile: { alignItems: 'center', gap: 8, paddingVertical: 20, borderRadius: 20, backgroundColor: '#5B3FE0', borderWidth: 1, borderColor: ART_LINE, overflow: 'hidden' },
  ring: { padding: 4, borderRadius: 44, backgroundColor: 'rgba(255,255,255,0.9)' },
  stats: { flexDirection: 'row', gap: 12 },
  shopGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginTop: 8 },
  shopItem: { width: '31.5%', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  shopName: { color: C.text, fontSize: 14, fontWeight: '700' },
  shopPrice: { color: C.accent, fontSize: 12, fontWeight: '800' },
  stat: { flex: 1, backgroundColor: C.card, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 4, alignItems: 'center', gap: 2, borderWidth: 1, borderColor: ART_LINE },
  statNum: { color: ON_ART, fontSize: 32, fontWeight: '900' },
  leader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 10 },
  leaderMe: { backgroundColor: C.violetTint },
  rank: { width: 24, alignItems: 'center' },
  rankNum: { color: C.mute, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  leaderName: { color: C.text, flex: 1, fontWeight: '600', fontSize: 16 },
  wins: { color: C.dim, fontSize: 14, fontWeight: '700' },
  // As far from what is under it (tabs, a banner, the window's edge) as from the sides.
  sticky: { width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  tabs: {
    flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingTop: 6, paddingBottom: 6,
    width: '100%', maxWidth: MAX_W, alignSelf: 'center',
  },
  rail: { width: RAIL_W, backgroundColor: C.card, borderRightWidth: 1, borderColor: C.line, padding: 12, gap: 4 },
  brand: { color: C.text, fontSize: 18, fontWeight: '900', paddingHorizontal: 12, paddingVertical: 16 },
  railItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, minHeight: 48, borderRadius: 14 },
  railLabel: { flex: 1, color: C.dim, fontSize: 16, fontWeight: '700' },
  railDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 52 },
  onFriend: { width: 96, alignItems: 'center', gap: 2 },
  onName: { color: C.text, fontSize: 14, fontWeight: '700', maxWidth: 96, marginTop: 4 },
  mDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.lineHi, alignItems: 'center', justifyContent: 'center' },
  mRow: ui.row,
  mRowNext: { borderColor: C.violet },
  stepPill: { backgroundColor: C.hi, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  stepPillText: { color: C.text, fontSize: 12, fontWeight: '900' },
  // Yellow is kept for what has been earned; an offer stays neutral.
  mXp: { backgroundColor: C.hi, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  mXpText: { color: C.text, fontSize: 12, fontWeight: '900' },
  mEarned: { color: C.accent, fontSize: 12, fontWeight: '900', paddingHorizontal: 4 },
  fstreak: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: C.accent, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  fstreakText: { color: C.onAccent, fontSize: 12, fontWeight: '900' },
  iconBtn: { width: 40, paddingHorizontal: 0 },
  busyBtn: { paddingHorizontal: 8 }, // keeps its word, and leaves the name its room
  statusLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6 },
  fstreakBox: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', backgroundColor: C.cardHi, borderRadius: 12, padding: 12, marginTop: 8 },
  onState: { color: C.good, fontSize: 12, fontWeight: '600' },
  onDot: { position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: C.good, borderWidth: 2, borderColor: C.card },
  tabIcon: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { color: C.mute, fontSize: 12, fontWeight: '700' },
  badge: { position: 'absolute', top: 3, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  pickHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
});
