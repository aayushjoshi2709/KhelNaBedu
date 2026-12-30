import { useEffect, useRef, useState, type ComponentRef, type MutableRefObject } from 'react';
import { ActivityIndicator, Animated, Easing, Keyboard, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, TextInput, type InputRef } from '../text';
import { Banner, showInterstitial, showLongAd } from '../ads';

// Every third finished game shows the long full-screen ad instead of the
// short one. Counted per app session.
const LONG_AD_EVERY = 3;
let gamesEnded = 0;
import { BOARD_GAMES, GAME_VIEWS, SOCIAL, gameIcon, statusLine } from '../games';
import { DICE_GAMES, DiceBar } from '../games/dice';
import { Confetti } from '../fx/confetti';
import { SoundToggle } from '../fx/soundToggle';
import { useCues } from '../fx/useCues';
import { HowTo } from '../howTo';
import { landmarkWith, standing, type Standing } from '../together';
import { coopResult } from '../games/social';
import { Icon } from '../icons';
import { useFitBoard, useLayout } from '../layout';
import { InviteSheet, invitable } from './InviteSheet';
import { EMOJI, STICKERS, Sticker, chatPreview, stickerCode, stickerOf } from '../stickers';
import { BOARD_COLOURS, useCountdown } from '../games/shared';
import type { Conn } from '../socket';
import { ART, ART_LINE, ON_ART, ON_ART_DIM, C, MAX_W, SEAT } from '../theme';
import { api, within } from '../api';
import { announce } from '../announce';
import type { ChatMsg, FriendList, GameInfo, IceServer, Member, Mission, Room as RoomT, User } from '../types';
import { Avatar, BlockAsk, Btn, IconTile, Sheet, SheetClose, ui, ConnBar, Tap, holdPopups, popupUp, useAndroidBack, useReducedMotion } from '../ui';
import { Voice, type IceConfig } from '../voice';

// closest is the open mission that needs the least to finish.
const closest = (ms: Mission[]) => ms.filter((m) => !m.done).sort((a, b) => a.goal - a.have - (b.goal - b.have))[0] ?? null;

// justDone names what has been completed since `open` was read: getting
// started as a whole once its steps have gone, or else the biggest open mission
// that is now ticked. "Play a game" (today's, or the first ever) is left out:
// any game ticks it, and the next step is worth more than hearing that.
const justDone = (open: Mission[], now: Mission[]) => {
  if (open.some((m) => m.start) && !now.some((m) => m.start)) return 'Getting started done';
  const done = open
    .filter((o) => o.id !== 'play' && o.id !== 'first' && now.some((m) => m.id === o.id && m.done))
    .sort((a, b) => b.xp - a.xp)[0];
  return done ? `Done: ${done.text}` : '';
};

// 'Priya', 'Priya and Kabir', 'Priya, Kabir and 1 more'
const listed = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names[0]}, ${names[1]} and ${names.length - 2} more`);

type Props = {
  user: User;
  token: string;
  conn: Conn;
  online: boolean;
  room: RoomT;
  chat: ChatMsg[];
  games: GameInfo[];
  ice: IceServer[];
  rtcHandler: MutableRefObject<((from: number, data: any) => void) | null>;
  asked: number[]; // friends invited to this table
  rung: number[]; // friends rung a moment ago
  ads: boolean; // switched on, and this account has not paid to remove them
  onRemoveAds: () => void;
  onBlocked: (id: number) => void;
  notify: (msg: string) => void;
  refreshUser: () => void;
  onOffline: () => void; // play on this device instead
};


export function Room({ user, token, conn, online, room, chat, games, ice, rtcHandler, asked, rung, ads, onRemoveAds, onBlocked, notify, refreshUser, onOffline }: Props) {
  const { width } = useWindowDimensions();
  // The table gets a wider column on tablets and desktops, and the board is
  // also held to the height there is, so it never runs off a short screen.
  const L = useLayout();
  const colW = L.mid ? 600 : MAX_W;
  // A small phone: the computer's label moves onto its picture and the blocks
  // sit closer, so more of the table fits.
  const short = L.height < 700;
  // What a table needs besides the board, guessed. The dice games also have the
  // dice under it, and with other people the message bar. A board game is then
  // fitted to the height there really is (useFitBoard, below).
  const around = DICE_GAMES.includes(room.gameId) ? (room.solo ? 340 : 355) + (short ? 0 : 30) : 300;
  const inner = Math.max(240, Math.min(Math.min(width, colW) - 32, L.height - around));
  const [draft, setDraft] = useState('');
  const [voiceOn, setVoiceOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const newest = chat[chat.length - 1]?.ts ?? 0;
  const [seen, setSeen] = useState(newest); // the newest message read
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [chatFocus, setChatFocus] = useState(false); // the box's border, not the input's, shows it
  const [typing, setTyping] = useState(false); // a phone's keyboard is up
  const chatBox = useRef<InputRef>(null);
  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    // Closed with Android's Back, it leaves the box focused: let go of that.
    const down = Keyboard.addListener('keyboardDidHide', () => (setTyping(false), chatBox.current?.blur()));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  const [pickOpen, setPickOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false); // how this game is played
  const [inviteOpen, setInviteOpen] = useState(false);
  const [who, setWho] = useState<Member | null>(null); // the member whose card is open
  const [blockAsk, setBlockAsk] = useState(false);
  const art = ART[Math.max(0, games.findIndex((x) => x.id === room.gameId)) % ART.length];
  const closeWho = () => {
    setWho(null);
    setBlockAsk(false);
  };
  const block = (m: Member, reason: string) => {
    onBlocked(m.id); // at once: an invite of theirs may be waiting behind this pop-up
    return api('/api/block', { id: m.id, reason }, token)
      .then(() => {
        notify(reason ? `${m.name} blocked and reported` : `${m.name} blocked`);
        closeWho();
        leave(); // you will not be seated with them again
      })
      .catch((e) => notify(e.message));
  };
  const [fl, setFlState] = useState<FriendList>({ friends: [], requests: [], sent: [] });
  const flNow = useRef(fl); // the newest list, for the timers below
  const setFl = (l: FriendList) => {
    flNow.current = l;
    setFlState(l);
  };
  // The "add a friend" step as last seen open, so that what it paid can still
  // be said after a later read already shows it done.
  const unpaidAdd = useRef<Mission | null>(null);
  // A game with the computer finishes neither step that asks for a person.
  const [needsPerson, setNeedsPerson] = useState(false);
  const readSteps = () =>
    api<Mission[]>('/api/missions', undefined, token).then((ms) => {
      setNeedsPerson(ms.some((m) => (m.id === 'meet' || m.id === 'people') && !m.done));
      unpaidAdd.current = ms.find((m) => m.id === 'add' && !m.done) ?? unpaidAdd.current;
      if (earnedNow.current) {
        setNextUp(closest(ms));
        setFinished(justDone(openBefore.current, ms));
      }
      return ms;
    });
  // Only the newest answer counts: a list asked for before a request was sent
  // must not undo what that request changed.
  const flAsk = useRef(0);
  const readFriends = () => {
    const n = ++flAsk.current;
    api<FriendList>('/api/friends', undefined, token)
      .then((l) => {
        if (n !== flAsk.current) return;
        const was = flNow.current;
        setFl(l);
        // Someone this player asked has accepted. Having a friend is a
        // getting-started step: say what it paid once the server confirms it.
        const pal = l.friends.find((f) => was.sent.some((x) => x.id === f.id));
        if (!pal) return;
        setNewPals((ids) => [...ids, pal.id]);
        const open = unpaidAdd.current;
        readSteps()
          .then((ms) => {
            const paid = !!open && !ms.some((m) => m.id === 'add' && !m.done);
            if (paid) unpaidAdd.current = null;
            refreshUser();
            notify(`${pal.name} accepted your friend request` + (paid ? ` · +${open.xp} XP` : ''));
          })
          .catch(() => notify(`${pal.name} accepted your friend request`));
      })
      .catch(() => {});
  };

  useEffect(readFriends, [room.members.length]);

  const tie = (id: number) =>
    fl.friends.some((f) => f.id === id) ? 'friend' : fl.sent.some((f) => f.id === id) ? 'sent' : fl.requests.some((f) => f.id === id) ? 'asked' : 'none';
  const addFriend = (id: number) => {
    const n = ++flAsk.current;
    return api<FriendList>('/api/friends/add', { id }, token)
      .then((l) => {
        if (n === flAsk.current) setFl(l);
        if (l.friends.some((f) => f.id === id)) setNewPals((ids) => [...ids, id]);
        // Accepting a request can finish a getting-started step, which pays
        // XP and changes which step comes next. Sending one pays nothing yet.
        if (l.xp) {
          unpaidAdd.current = null; // said below, so not to be said again
          refreshUser();
          readSteps().catch(() => {});
        }
        notify((l.friends.some((f) => f.id === id) ? 'You are now friends' : 'Friend request sent') + (l.xp ? ` · +${l.xp} XP` : ''));
      })
      .catch((e) => notify(e.message));
  };
  const voice = useRef<Voice | null>(null);
  const chatScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const mainScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [holding, setHolding] = useState(false); // a finger is drawing something out on the board

  const auto = !!room.auto; // online table: nobody hosts, games start themselves
  const isHost = !auto && room.host === user.id;
  const startsIn = Math.ceil(useCountdown(room.startAt ?? 0));
  const g = room.game;
  // The colour a player has on the board: Ludo seats two players at opposite
  // corners, and Connect Four and Tic-Tac-Toe draw their second player in a
  // colour of their own, so it is not always their place in the turn order.
  const colourOf = (p: number): number => g?.seats?.[p] ?? BOARD_COLOURS[room.gameId]?.[p] ?? p;
  // One colour per person, the same on their picture, card and messages.
  // Someone watching a game takes one that no 2 to 4 seat board uses.
  const tintOf = (id: number) => {
    const seat = room.players?.indexOf(id) ?? -1;
    const at = Math.max(0, room.members.findIndex((x) => x.id === id));
    return SEAT[(seat >= 0 ? colourOf(seat) : g ? 4 + (at % 4) : at) % SEAT.length];
  };
  const me = room.players?.indexOf(user.id) ?? -1;
  const names = (room.players ?? []).map((id) => room.members.find((m) => m.id === id)?.name ?? 'Player');
  const info = games.find((x) => x.id === room.gameId);
  const meIn = room.members.find((m) => m.id === user.id);
  const present = room.members.filter((m) => !m.away).length;
  const awayHost = room.members.find((m) => m.id === room.host && m.away);
  const View_ = g ? GAME_VIEWS[room.gameId] : null;
  // Plays each change, and gives the game as it has been seen: what is said
  // round the board waits until the die or the disc has landed.
  const shown: any = useCues(room.gameId, g, me);

  // Voice: one Voice object for as long as we sit at this table.
  useEffect(() => {
    // The relay login is each player's own, so it is asked for as this one. A
    // request that hangs must not keep voice from starting.
    const config = () => within(api<IceConfig>('/api/config', undefined, token), 5000);
    const v = new Voice(user.id, ice, config, (to, data) => conn.send({ t: 'rtc', to, data }));
    voice.current = v;
    rtcHandler.current = (from, data) => v.handle(from, data);
    return () => {
      v.stop();
      rtcHandler.current = null;
    };
  }, []);

  useEffect(() => {
    voice.current?.sync(room.members.filter((m) => m.voice && !m.away).map((m) => m.id));
    // After a reconnect the server has forgotten that our mic was on.
    const mine = room.members.find((m) => m.id === user.id);
    if (voiceOn && mine && !mine.voice) conn.send({ t: 'voice', on: true, muted });
  }, [room]);

  const toggleVoice = async () => {
    const v = voice.current!;
    if (voiceOn) {
      v.stop();
      setVoiceOn(false);
      setMuted(false);
      conn.send({ t: 'voice', on: false });
      return;
    }
    try {
      await v.start();
      if (!v.on) return; // left the table while it was starting
      setVoiceOn(true);
      conn.send({ t: 'voice', on: true, muted: false });
    } catch (e: any) {
      // Our own errors say what to do. A browser's (NotAllowedError and the
      // like) do not.
      notify(e?.name === 'Error' ? e.message : 'Could not use your mic. Allow it in settings, then try again.');
    }
  };

  const toggleMute = () => {
    voice.current?.setMuted(!muted);
    conn.send({ t: 'voice', on: true, muted: !muted });
    setMuted(!muted);
  };

  const over = !!g?.over;
  const playing = !!g && !over;
  // The end card. A board game holds it back a moment once the winning move has
  // played out, so that the move is seen where it was made; a game found already
  // over shows it at once.
  const seenOver = over && !!shown?.over;
  const holds = BOARD_GAMES.includes(room.gameId);
  const [raised, setRaised] = useState(over);
  useEffect(() => {
    if (!seenOver) return setRaised(false);
    const t = setTimeout(() => setRaised(true), holds ? 1000 : 0);
    return () => clearTimeout(t);
  }, [seenOver]);
  const ended = seenOver && (raised || !holds);
  // A friends' table offers to invite whoever is free, and the end-of-game card
  // offers to add the other player: keep the list fresh for both.
  useEffect(() => {
    if (auto && !over) return;
    readFriends();
    const t = setInterval(readFriends, 6000);
    return () => clearInterval(t);
  }, [auto, over]);
  // What this game earned. The server saves it just after the game ends, so
  // ask a moment later. The reward shows once a game has been recorded for
  // this player since the game began. XP from anything else, such as a
  // friend accepting a request, is not this game's reward; someone watching
  // earns nothing; and a game nobody touched (room.idle) is not recorded.
  // The player as they stood before the game is read again as each one starts,
  // in case an earlier read was missed: it tells what the game changed.
  useEffect(() => {
    if (!over) refreshUser();
  }, [over]);
  const before = useRef(user);
  useEffect(() => {
    if (!over) before.current = user;
  }, [over, user]);
  useEffect(() => {
    if (!over) return;
    const a = setTimeout(() => {
      refreshUser();
      readFriends(); // a run with a friend at the table has just grown
    }, 800);
    // Once more, in case that first answer came before the result was saved.
    const b = setTimeout(() => {
      if (!earnedNow.current) refreshUser();
    }, 3000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [over]);
  const earned = over && me >= 0 && !room.idle && (user.games ?? 0) > (before.current.games ?? 0);
  const earnedNow = useRef(earned); // for answers that arrive later
  earnedNow.current = earned;
  // The best of what the game changed: a level reached, or one more day on the
  // streak.
  const levelled = earned && (user.level ?? 1) > (before.current.level ?? user.level ?? 1);
  const longer = earned && (user.streak ?? 0) > (before.current.streak ?? 0);
  // The run this game added to: the longest one with a friend who played it.
  // A run that had already counted today is not this game's news.
  const ranToday = useRef<number[]>([]); // friends, as the game went on
  useEffect(() => {
    if (!over) ranToday.current = fl.friends.filter((f) => f.today).map((f) => f.id);
  }, [over, fl]);
  const run = earned
    ? fl.friends
        .filter((f) => f.today && !ranToday.current.includes(f.id) && (f.streak ?? 0) >= 2 && room.players?.includes(f.id))
        .sort((a, b) => b.streak! - a.streak!)[0]
    : undefined;
  // How the others stood while the game went on, so that the card can tell
  // which count of games together this game has just raised.
  const stood = useRef<Standing>(new Map());
  useEffect(() => {
    if (!over) stood.current = standing(fl);
  }, [over, fl]);
  const mark = earned ? landmarkWith(fl, room.players ?? [], stood.current) : undefined;
  // Who became a friend at this table since the game on it began.
  const [newPals, setNewPals] = useState<number[]>([]);
  // The end of a game also shows what it finished, or else what is closest:
  // the level bar, and the open mission that needs the least to finish.
  const [nextUp, setNextUp] = useState<Mission | null>(null);
  const [finished, setFinished] = useState('');
  const openBefore = useRef<Mission[]>([]); // open as the game started
  const met = useRef<string[]>([]); // the others in the last game finished here
  useEffect(() => {
    if (!playing) return;
    setNewPals([]);
    openBefore.current = []; // if this read fails, nothing is announced
    met.current = [];
    readFriends(); // an online table does not poll them during a game
    readSteps()
      .then((ms) => (openBefore.current = ms.filter((m) => !m.done)))
      .catch(() => {});
  }, [playing]);
  useEffect(() => {
    if (!earned) {
      setNextUp(null);
      setFinished('');
    }
    // Read before any game too, so that a later change can be told apart.
    readSteps().catch(() => {});
  }, [earned]);
  // A win, or a game played together, gets one small flourish on its icon.
  // Then the reward lands: the XP pill pops in and the level bar fills from
  // where it was. Someone who asked their device for less movement sees both
  // as they end up.
  const calm = useReducedMotion();
  const cheers = ended && (!!g?.coop || !!g?.winners?.includes(me));
  const cheer = useRef(new Animated.Value(over ? 1 : 0)).current;
  useEffect(() => {
    if (!cheers) return cheer.setValue(0);
    if (calm || !sawPlay.current) return cheer.setValue(1);
    Animated.timing(cheer, { toValue: 1, duration: 300, easing: Easing.out(Easing.back(2)), useNativeDriver: false }).start();
  }, [cheers, calm]);
  const pop = useRef(new Animated.Value(0)).current;
  const paid = earned && ended;
  useEffect(() => {
    if (!paid) return pop.setValue(0);
    if (calm) return pop.setValue(1);
    Animated.timing(pop, { toValue: 1, duration: 700, easing: Easing.out(Easing.back(1.6)), useNativeDriver: false }).start();
  }, [paid, calm]);
  const span = Math.max(1, (user.nextAt ?? 1) - (user.levelAt ?? 0));
  const inLevel = (xp: number) => Math.min(100, Math.max(0, ((xp - (user.levelAt ?? 0)) / span) * 100));
  // A new level shows the bar full; otherwise it grows by what this game paid.
  const levelPct = levelled ? 100 : Math.max(4, inLevel(user.xp ?? 0));
  const levelFrom = levelled ? 0 : Math.min(levelPct, inLevel((user.xp ?? 0) - (user.gain ?? 0)));
  // While ads are on, one full-screen ad after each finished game: a short
  // one, and every third time the long one. A game found already
  // finished on coming back to a table has had its ad.
  const sawPlay = useRef(!over);
  const adTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Against the computer the next game starts the moment it is asked for, so
  // the ad due for the last one must not open on top of it.
  const nextGame = () => {
    if (room.solo) clearTimeout(adTimer.current);
    conn.send({ t: 'next' });
  };
  useEffect(() => {
    if (!over) {
      sawPlay.current = true;
      return;
    }
    // A game nobody touched did not count, and is not followed by an ad
    // either: there may be no one looking at the screen.
    if (!seenOver || !sawPlay.current || !ads || (me >= 0 && room.idle)) return;
    // Wait long enough for the result and what it earned to be seen first,
    // counted from when the winning move has played out.
    const t = setTimeout(() => {
      // An iOS ad opens from the pop-up that is in front. That pop-up closing
      // by itself would take the ad down instead and leave an unseen one behind
      // that takes every tap, so with a pop-up up this game's ad is let go.
      if (Platform.OS === 'ios' && popupUp()) return;
      gamesEnded++;
      const show = gamesEnded % LONG_AD_EVERY === 0 ? showLongAd : showInterstitial;
      // The table holds its next game until the ad is gone.
      show(() => conn.send({ t: 'ad', on: true })).then(() => conn.send({ t: 'ad', on: false }));
    }, 5000);
    adTimer.current = t;
    return () => clearTimeout(t);
  }, [over, seenOver]);

  // The end card is at the top, wherever the player had scrolled to.
  useEffect(() => {
    if (!ended || !sawPlay.current) return;
    // On the web a closed ad hands focus back to the square last played, which
    // would scroll the card out of sight: let go of it first. A message being
    // typed keeps its focus.
    const focused = (globalThis as any).document?.activeElement;
    if (focused && !/^(INPUT|TEXTAREA)$/.test(focused.tagName)) focused.blur?.();
    mainScroll.current?.scrollTo({ y: 0, animated: !calm });
  }, [ended]);

  // A game that stops half way takes the board with it: say who stopped it. A
  // player who was cut off cannot tell that from what comes back.
  const running = useRef<{ id: number; name: string }[] | null>(null);
  const dropped = useRef(false); // offline since the game was last seen running
  useEffect(() => {
    if (!online) dropped.current = true;
  }, [online]);
  // Who is in the game as it goes. After a cut-off the one on the table may be
  // a new game, started without this player.
  useEffect(() => {
    if (!playing || !online) return;
    if (dropped.current && me < 0 && running.current?.some((p) => p.id === user.id)) notify('The game ended while you were away');
    running.current = (room.players ?? []).map((id, i) => ({ id, name: names[i] }));
    dropped.current = false;
  }, [room]);
  useEffect(() => {
    if (playing) return;
    const was = running.current;
    running.current = null;
    if (!was || g) return; // it ran to its end
    const gone = was.find((p) => p.id > 0 && !room.members.some((m) => m.id === p.id));
    if (dropped.current) notify('The game ended while you were away');
    else if (gone) notify(`${gone.name} left, so the game stopped`);
    else if (!auto && !isHost) notify('The host ended the game');
  }, [playing, !!g]);

  // The other people in the last game finished here, for a word on the way out.
  useEffect(() => {
    if (!earned) return;
    met.current = (room.players ?? [])
      .filter((id) => id > 0 && id !== user.id)
      .flatMap((id) => room.members.find((m) => m.id === id)?.name ?? []);
  }, [earned]);

  useEffect(() => {
    if (chatOpen) setSeen(newest);
    setTimeout(() => chatScroll.current?.scrollToEnd({ animated: true }), 50);
  }, [newest, chatOpen]);

  // The game list is taller than a board: start each game from the top.
  useEffect(() => {
    mainScroll.current?.scrollTo({ y: 0, animated: false });
  }, [!!g, room.gameId]);

  const sendChat = () => {
    if (!draft.trim()) return;
    conn.send({ t: 'chat', text: draft });
    setDraft('');
  };

  // Rewards are for playing, and the server cannot see someone following a
  // game in which they have no turn to take (in Tambola every prize can go to
  // someone else first). So the first touch on the board in each game is
  // reported, once. A game nobody touched pays nothing and the table then
  // waits to be asked for the next one.
  const hereSent = useRef(false);
  useEffect(() => {
    if (!playing) hereSent.current = false;
  }, [playing]);
  const touched = () => {
    if (playing && me >= 0 && online && !hereSent.current) {
      hereSent.current = true;
      conn.send({ t: 'here' });
    }
    return false; // the touch still goes to whatever was touched
  };
  // Only what a person wrote asks to be read: the table's own lines (from 0)
  // neither light the dot nor hide a friend's message.
  const said = [...chat].reverse().find((m) => m.from !== 0);
  const unread = !chatOpen && !!said && said.from !== user.id && said.ts > seen;
  const status = g ? statusLine(shown ?? g, me, names) || (me < 0 ? 'Watching' : '') : '';
  const turn: number = shown && !shown.over ? shown.turn : -1;
  const myTurn = turn >= 0 && turn === me;
  // Said aloud for a screen reader: a turn that has come round, and each
  // message that arrives while the chat is closed.
  useEffect(() => {
    if (myTurn) announce('Your turn');
  }, [myTurn]);
  useEffect(() => {
    if (unread && said) announce(`${said.name}: ${chatPreview(said.text)}`);
  }, [unread, said?.ts]);
  const won = !!g?.over && g.winners?.includes(me);
  // Someone who sits down where a conversation has ended was not part of it:
  // they wait for the next one, and do not see how the last pair got on.
  const late = auto && !!g?.coop && over && me < 0 && !sawPlay.current;
  const leave = () => conn.send({ t: 'leave' });
  // Leaving after a game with someone ends on them, not on a blank cut. Offline
  // nothing is sent, so nothing is said either.
  const sayBye = () => {
    const n = met.current;
    if (!online || playing || !n.length) return;
    const who =
      n.length > 3 ? `${n[0]}, ${n[1]} and ${n.length - 2} others` : n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0];
    notify(`Good game with ${who}`);
  };
  const goodbye = () => {
    sayBye();
    leave();
  };
  const result = g?.over && g.coop ? coopResult(room.gameId, g, me, names) : null;

  const shareCode = async () => {
    const text = `Join my KhelNaBedu table with code ${room.id}`;
    try {
      if (Platform.OS === 'web') {
        await (globalThis as any).navigator?.clipboard?.writeText(room.id);
        notify('Code copied');
      } else {
        const release = holdPopups(); // an invite arriving now waits for the share sheet to go
        try {
          await Share.share({ message: text });
        } finally {
          release();
        }
      }
    } catch {
      notify(`Table code: ${room.id}`);
    }
  };
  // With friends free to play, ask them by name; the code is for everyone else.
  const free = invitable(fl.friends, room.members.map((m) => m.id));
  const freeNow = free.find((f) => f.online && !asked.includes(f.id));
  // Friends asked to this table who have not sat down yet.
  const coming = asked.flatMap((id) => (room.members.some((m) => m.id === id) ? [] : fl.friends.filter((f) => f.id === id)));
  const invited = coming.length ? ` Invite sent to ${listed(coming.map((f) => f.name))}.` : '';
  // What a friends' table is waiting for, said in one line under its cover.
  const waitingLine = () => {
    if (awayHost) return `Waiting for ${awayHost.name} to come back.`;
    if (info && present < info.min) {
      // Someone else who could come now is worth naming after an invite too.
      const nowFree = freeNow ? ` ${freeNow.name} is online now.` : '';
      const next = invited
        ? invited + (nowFree || (coming.every((f) => !f.online) ? ' They are offline, so it may take a while.' : ''))
        : nowFree || ` Share code ${room.id} to bring a friend in.`;
      return `${present} at the table. ${info.name} needs ${info.min}.${next}`;
    }
    if (!isHost || !info) return 'Waiting for the host to start.';
    if (invited && present <= info.max) return `${present} at the table.${invited} ${present < info.max ? 'If you start now, they will watch this game.' : 'Start when you are ready.'}`;
    if (present < info.max) return `${present} at the table, room for ${info.max - present} more. Start when you are ready.`;
    if (present === info.max) return 'Everyone is here. Start when you are ready.';
    return `${present} at the table.${invited} ${info.name} seats ${info.max}, so ${present - info.max} will watch. Start when you are ready.`;
  };
  // At an online table nobody else may have come, and the computer takes the seat.
  const onlyBots = room.members.length > 1 && room.members.every((m) => m.id === user.id || m.bot);
  const botNote = !room.solo && needsPerson && (
    <Text style={[s.ready, { textAlign: 'center' }]}>A game with the computer does not count for “Play with another person”.</Text>
  );
  // No computer player sits down to a conversation game. Someone alone at an
  // online table of one is offered a game it does play, after about as long as
  // it would have taken to sit down there.
  const talk = SOCIAL.includes(room.gameId);
  const alone = auto && talk && !playing && !room.startAt && room.members.length < (info?.min ?? 2);
  const [offer, setOffer] = useState(false);
  const offeredAt = useRef(0);
  useEffect(() => {
    setOffer(false);
    if (!alone) return;
    const t = setTimeout(() => {
      offeredAt.current = Date.now();
      setOffer(true);
    }, 6000);
    return () => clearTimeout(t);
  }, [room.id, alone]);
  const other = games.find((x) => x.id === 'ludo');
  // A tap already on its way when the offer arrives was aimed at what was there.
  const take = (go: () => void) => () => {
    if (Date.now() - offeredAt.current < 800) return;
    clearTimeout(adTimer.current); // the last game's ad must not open on the next
    if (ended) sayBye();
    go();
  };
  // Off to play on this device: the table is left first, connected or not.
  const goOffline = () => {
    conn.leave();
    onOffline();
  };
  const offerOther = alone && offer && other && (
    <View style={{ alignSelf: 'stretch', gap: 4 }}>
      <Btn big label={`Play ${other.name} instead`} disabled={!online} onPress={take(() => conn.send({ t: 'match', game: other.id }))} />
      <Text style={[s.ready, { textAlign: 'center' }]}>If nobody joins you there, the computer plays.</Text>
      <Btn
        kind="text"
        small
        label="Play offline"
        onPress={take(goOffline)}
      />
    </View>
  );
  const invite = () => (free.length ? setInviteOpen(true) : shareCode());
  // Back does what the arrow at the top does, after closing the emoji row. With
  // no connection a table cannot be left, so back is the phone's again.
  const arrow = () => (playing && me >= 0 ? setLeaveAsk(true) : goodbye());
  useAndroidBack(emojiOpen ? () => setEmojiOpen(false) : online ? arrow : null);
  // The dice stay under the board, in view. With very little height (a phone on
  // its side, or its keyboard up) they scroll with the table instead.
  const cramped = L.height < 500 || typing;
  // The board shrinks until the game shows without a scroll. Not for the end
  // card, a message being typed or the sticker picker, which are only passing
  // through. On a phone the box's focus says so before the keyboard does.
  const onBoard = BOARD_GAMES.includes(room.gameId);
  const writing = typing || (chatFocus && Platform.OS !== 'web');
  const fit = useFitBoard(inner, Math.max(240, Math.min(width, colW) - 32), !onBoard || !g || !View_ || late || ended || writing || emojiOpen);
  // A phone has no room for the speaker beside the table's name and its code (or
  // VS COMPUTER): it takes the end of the players' row instead.
  const tight = L.width < 480;
  const dice = g && !ended && DICE_GAMES.includes(room.gameId) && (
    <View
      onStartShouldSetResponderCapture={touched}
      // Against the computer they are the lowest thing on screen: clear of
      // Android's three buttons.
      style={!cramped && [room.solo && { paddingBottom: Platform.OS === 'android' ? 32 : 16 }, !online && { opacity: 0.5 }]}>
      <DiceBar gameId={room.gameId} g={g} me={me} disabled={!online} act={(data) => conn.send({ t: 'act', data })} />
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      {/* Not in the middle of a game, where it would be a walkout by mistake. */}
      <ConnBar online={online} onOffline={playing && me >= 0 ? undefined : goOffline} />
      <View style={[s.page, { maxWidth: colW }, short && { gap: 8 }]}>
        <View style={s.header}>
          <Tap
            style={({ pressed }) => [s.back, pressed && { backgroundColor: C.hi }]}
            onPress={arrow}
            accessibilityLabel="Leave table">
            <Icon name="chevron-left" size={26} />
          </Tap>
          <View style={{ flex: 1 }}>
            <Text style={ui.h2} numberOfLines={2}>
              {room.name}
            </Text>
          </View>
          {!tight && <SoundToggle />}
          {auto ? (
            // A narrow phone gives the room to the table's name.
            L.width >= 360 && <View style={[ui.pill, { backgroundColor: C.violetTint, alignSelf: 'center' }]}>
              <Text style={[ui.pillText, { color: C.violet }]}>{room.solo ? 'VS COMPUTER' : 'ONLINE'}</Text>
            </View>
          ) : (
            <Tap style={({ pressed }) => [s.codePill, pressed && { backgroundColor: C.hi }]} onPress={shareCode} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Table code ${room.id}. Share it`}>
              <Text style={s.code}>{room.id}</Text>
              <Icon name="share-variant" size={15} color={C.dim} />
            </Tap>
          )}
        </View>

        <View style={[s.membersRow, tight && s.membersTight]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tight ? { flex: 1 } : { flexGrow: 0 }} contentContainerStyle={s.members}>
            {room.members.map((m, i) => {
              const seat = room.players?.indexOf(m.id) ?? -1;
              const live = m.voice && !m.muted && !m.away;
              // What the rings and badges show, in words.
              const named = m.id === user.id ? 'You' : m.bot ? `${m.name.replace('Bot ', '')}, computer player` : `${m.name}${m.away ? ', away' : ''}`;
              const facts = [
                named,
                m.voice && !m.away ? (m.muted ? 'on voice, muted' : 'on voice') : '',
                seat >= 0 && turn === seat ? (m.id === user.id ? 'your turn' : 'their turn') : '',
                !auto && m.id === room.host ? 'host' : '',
              ].filter(Boolean).join(', ');
              return (
                <Tap key={m.id} disabled={m.id === user.id || !!m.bot} onPress={() => setWho(m)} accessibilityRole="button" accessibilityLabel={m.id === user.id || m.bot ? facts : `${facts}. Open player card`} style={[s.member, m.away && { opacity: 0.4 }]}>
                  <View style={[s.ring, live && { borderColor: C.good }, seat >= 0 && turn === seat && { borderColor: C.accent }]}>
                    <Avatar name={m.bot ? m.name.replace('Bot ', '') : m.name} color={tintOf(m.id)} size={44} frame={m.frame} />
                    {!auto && m.id === room.host && (
                      <View style={s.crown}>
                        <Icon name="crown" size={13} color={C.accent} />
                      </View>
                    )}
                    {m.bot && short && (
                      <View style={[s.micBadge, { backgroundColor: C.cardHi }]}>
                        <Icon name="robot" size={10} color={C.dim} />
                      </View>
                    )}
                    {m.voice && !m.away && (
                      <View style={[s.micBadge, { backgroundColor: m.muted ? C.bad : C.good }]}>
                        <Icon name={m.muted ? 'microphone-off' : 'microphone'} size={11} color="#14162b" />
                      </View>
                    )}
                  </View>
                  <Text style={s.memberName} numberOfLines={1}>
                    {m.away ? 'away' : m.id === user.id ? 'You' : m.bot ? m.name.replace('Bot ', '') : m.name}
                  </Text>
                  {m.bot && !short && (
                    <View style={s.botTag}>
                      <Icon name="robot" size={9} color={C.dim} />
                      <Text style={s.botText}>BOT</Text>
                    </View>
                  )}
                </Tap>
              );
            })}
            {!auto && room.members.length < 8 && (
              <Tap style={s.member} onPress={invite} accessibilityRole="button" accessibilityLabel="Invite a friend">
                <View style={s.invite}>
                  <Icon name="plus" size={20} color={C.dim} />
                </View>
                <Text style={[s.memberName, { color: C.mute }]}>Invite</Text>
              </Tap>
            )}
          </ScrollView>
          {tight && <SoundToggle />}
        </View>

        <ScrollView
          ref={mainScroll}
          scrollEnabled={!holding}
          onLayout={fit.onLayout}
          onContentSizeChange={fit.onContentSizeChange}
          style={[{ flex: 1 }, !online && { opacity: 0.5 }]}
          pointerEvents={online ? 'auto' : 'none'}
          contentContainerStyle={s.stage}>
          {g && View_ && !late ? (
            <>
              {ended ? (
                <View style={[ui.card, s.result, (won || g.coop) && { borderColor: C.accent }]}>
                  {cheers && sawPlay.current && <Confetti />}
                  {/* A win gets the brightest, fullest colour on the screen; a loss stays calm. */}
                  <View style={[s.verdict, (won || g.coop) && { backgroundColor: ART[0] }]}>
                    <Animated.View style={cheers && { transform: [{ scale: cheer.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
                      <Icon
                        name={g.coop ? 'hand-clap' : !g.winners?.length ? 'handshake' : won ? 'trophy' : 'flag-checkered'}
                        size={48}
                        color={won || g.coop ? C.accent : C.dim}
                      />
                    </Animated.View>
                    <Text style={[ui.h1, { textAlign: 'center' }, (won || g.coop) && { color: ON_ART }]}>{result ? result.title : status}</Text>
                    {!!result?.line && <Text style={[s.verdictLine, { color: ON_ART }]}>{result.line}</Text>}
                    {!!run && (
                      <View style={s.run}>
                        <Icon name="account-multiple" size={16} color={C.accent} />
                        <Text style={[s.runText, (won || g.coop) && { color: ON_ART }]}>
                          {run.streak} day streak with {run.name}
                        </Text>
                      </View>
                    )}
                    {!!mark && (
                      <View style={s.run}>
                        <Icon name="party-popper" size={16} color={C.accent} />
                        <Text style={[s.runText, (won || g.coop) && { color: ON_ART }]}>
                          {mark.games === 1 ? `Your first game with ${mark.name}` : `${mark.games} games with ${mark.name}`}
                        </Text>
                      </View>
                    )}
                  </View>
                  {earned && (
                    <View style={s.earned}>
                      <Animated.View style={[s.xpPill, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
                        <Icon name="star-four-points" size={16} color={C.onAccent} />
                        <Text style={s.xpText}>+{user.gain} XP</Text>
                      </Animated.View>
                      <Text style={s.lucky}>+{user.gain} coins</Text>
                      {!!user.bonus && <Text style={s.lucky}>Includes +{user.bonus} lucky bonus</Text>}
                      <View style={s.lvlTrack}>
                        <Animated.View style={[s.lvlFill, { width: pop.interpolate({ inputRange: [0, 1], outputRange: [`${levelFrom}%`, `${levelPct}%`], extrapolate: 'clamp' }) }]} />
                      </View>
                      {/* What the bar counts, or the level it has just reached; then
                          the streak, on the day it grows. */}
                      {levelled ? (
                        <View style={s.news}>
                          <Icon name="arrow-up-circle" size={18} color={C.accent} />
                          <Text style={s.newsText}>You reached level {user.level}</Text>
                        </View>
                      ) : (
                        <Text style={ui.dim}>
                          {(user.nextAt ?? 0) - (user.xp ?? 0)} XP to level {(user.level ?? 1) + 1}
                          {!longer && user.streak ? ` · ${user.streak} day streak` : ''}
                        </Text>
                      )}
                      {longer && (
                        <View style={s.news}>
                          <Icon name="fire" size={18} color={C.accent} />
                          <Text style={s.newsText}>{user.streak === 1 ? 'Your streak starts today' : `Day ${user.streak} of your streak`}</Text>
                        </View>
                      )}
                      {finished ? (
                        <View style={s.nextUp}>
                          <Icon name="check-circle" size={16} color={C.accent} />
                          <Text style={s.nextUpText} numberOfLines={2}>
                            {finished}
                          </Text>
                        </View>
                      ) : nextUp && (
                        <View style={s.nextUp}>
                          <Icon name="target" size={16} color={C.dim} />
                          <Text style={s.nextUpText} numberOfLines={2}>
                            {nextUp.goal > 1 ? `${nextUp.text}: ${nextUp.have} of ${nextUp.goal}` : `Next: ${nextUp.text}`}
                          </Text>
                          <Text style={s.nextUpXp}>+{nextUp.xp} XP</Text>
                        </View>
                      )}
                    </View>
                  )}
                  {auto ? (
                    <>
                      {/* The next game's button sits under the card, always in reach. */}
                      {room.startAt || (room.rest && !alone) ? null : room.hold ? (
                        <Text style={ui.dim}>Next game in a moment…</Text>
                      ) : (
                        <Text style={ui.dim}>Waiting for another player…</Text>
                      )}
                      {cramped && offerOther}
                      {room.members
                        .filter((m) => m.id !== user.id && !m.bot && m.ready)
                        .map((m) => (
                          <Text key={`r${m.id}`} style={ui.dim}>
                            {m.name} wants to play again
                          </Text>
                        ))}
                      <Btn
                        kind="text"
                        disabled={!online}
                        // When the next step is to meet a person, the button under a
                        // game against the computer is the one that does it.
                        label={!room.solo ? 'New game with someone new' : nextUp?.id === 'meet' ? 'Find someone to play with' : 'Try a different game'}
                        onPress={() => {
                          clearTimeout(adTimer.current); // the last game's ad must not open on the next
                          if (!room.solo) {
                            sayBye();
                            return conn.send({ t: 'quick' });
                          }
                          if (nextUp?.id === 'meet') return conn.send({ t: 'match', game: 'vibe' });
                          const pool = games.filter((x) => x.id !== room.gameId && !SOCIAL.includes(x.id));
                          // The computer stays as good as it was at this table.
                          conn.send({ t: 'solo', game: pool[Math.floor(Math.random() * pool.length)]?.id ?? room.gameId, level: room.level });
                        }}
                      />
                    </>
                  ) : (
                    !isHost && <Text style={ui.dim}>Waiting for the host to start the next game…</Text>
                  )}
                  {room.members
                    .filter((m) => m.id !== user.id && !m.bot && !m.away && tie(m.id) !== 'friend')
                    .slice(0, 2)
                    .map((m) =>
                      tie(m.id) === 'sent' ? (
                        <Text key={m.id} style={ui.dim}>
                          Friend request sent to {m.name}
                        </Text>
                      ) : (
                        <Btn
                          key={m.id}
                          small
                          kind="ghost"
                          label={tie(m.id) === 'asked' ? `Accept ${m.name}'s friend request` : `Add ${m.name} as a friend`}
                          onPress={() => addFriend(m.id)}
                        />
                      ),
                    )}
                  {room.members
                    .filter((m) => newPals.includes(m.id))
                    .map((m) => (
                      <View key={`p${m.id}`} style={s.news}>
                        <Icon name="account-check" size={18} color={C.accent} />
                        <Text style={s.newsText}>You and {m.name} are friends now</Text>
                      </View>
                    ))}
                </View>
              ) : (
                <View style={s.statusRow}>
                  {/* The name of the game is also the way to how it is played. */}
                  <Tap style={[s.titleRow, s.howTap]} onPress={() => setHowOpen(true)} accessibilityRole="button" accessibilityLabel={`How to play ${info?.name}`}>
                    {/* A narrow phone gives its room to the name: the pill beside it can be long. */}
                    {L.width >= 380 && <Icon name={gameIcon(room.gameId)} size={18} color={C.dim} />}
                    <Text style={s.gameTitle} numberOfLines={2}>
                      {info?.name}
                    </Text>
                    <Icon name="help-circle-outline" size={18} color={C.mute} />
                  </Tap>
                  {!!status && (
                    <View style={[s.status, myTurn && { backgroundColor: C.accent }]}>
                      {!myTurn && turn >= 0 && <View style={[s.dot, { backgroundColor: SEAT[colourOf(turn) % SEAT.length] }]} />}
                      <Text style={[s.statusText, myTurn && { color: C.onAccent }]} numberOfLines={1}>
                        {status}
                      </Text>
                    </View>
                  )}
                </View>
              )}
              {/* A game nobody wins shows all of its result on the card. */}
              {!(g.over && g.coop) && (
                <View onStartShouldSetResponderCapture={touched}>
                  <View_ g={g} me={me} names={names} act={(data) => conn.send({ t: 'act', data })} width={onBoard ? fit.side : inner} onHold={setHolding} />
                </View>
              )}
              {cramped && dice}
              {isHost && playing && <Btn kind="text" small label="End game" onPress={() => conn.send({ t: 'stop' })} />}
            </>
          ) : auto ? (
            <View style={[ui.card, s.waiting]}>
              <IconTile fill icon={gameIcon(room.gameId)} tint={ART[Math.max(0, games.findIndex((x) => x.id === room.gameId)) % ART.length]} size={72} />
              <Text style={ui.h1}>{info?.name}</Text>
              {/* Read while waiting: the board that follows does not stop to explain. */}
              <Text style={[ui.dim, { textAlign: 'center' }]}>{info?.desc}</Text>
              {room.startAt ? (
                <>
                  <Text style={s.count}>{startsIn}</Text>
                  <Text style={ui.dim}>{room.solo ? 'Starting…' : onlyBots ? 'A computer player joined. Starting…' : 'Players found. Starting…'}</Text>
                  {onlyBots && botNote}
                </>
              ) : (
                <>
                  <ActivityIndicator color={C.violet} style={{ marginVertical: 16 }} />
                  <Text style={ui.dim}>Finding players…</Text>
                  <Text style={[s.ready, { textAlign: 'center' }]}>
                    {talk ? 'Only people play this one, so no computer joins.' : 'If nobody joins in a few seconds, a computer player will.'}
                  </Text>
                  {!talk && botNote}
                </>
              )}
              <Text style={s.ready}>
                {!info || room.solo
                  ? `${present} ${present === 1 ? 'player' : 'players'}`
                  : present < info.min
                    ? `${info.min - present} more ${info.min - present === 1 ? 'player' : 'players'} to start`
                    : present < info.max
                      ? `${present} players, room for ${info.max - present} more`
                      : `${present} players`}
              </Text>
              {cramped && offerOther}
              <Btn kind="text" small label="Cancel" onPress={leave} />
            </View>
          ) : (
            <>
              <View style={[s.cover, { backgroundColor: art }]}>
                <View style={s.coverMark} pointerEvents="none">
                  <Icon name={gameIcon(room.gameId)} size={190} color="rgba(255,255,255,0.10)" />
                </View>
                <IconTile solid icon={gameIcon(room.gameId)} tint={art} size={72} />
                <Text style={s.coverName}>{info?.name}</Text>
                <Text style={s.coverDesc}>{info?.desc}</Text>
                <View style={s.coverPill}>
                  <Icon name="account-group" size={14} color={ON_ART} />
                  <Text style={s.coverPillText}>
                    {info ? (info.min === info.max ? info.min : `${info.min}–${info.max}`) : '?'} players
                  </Text>
                </View>
                {isHost && (
                  <Tap
                    style={({ pressed }) => [s.change, pressed && { opacity: 0.8 }]}
                    onPress={() => setPickOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Change game">
                    <Icon name="swap-horizontal" size={18} color={ON_ART} />
                    <Text style={s.changeText}>Change game</Text>
                  </Tap>
                )}
              </View>
              <Text style={[ui.dim, { textAlign: 'center' }]}>{waitingLine()}</Text>
            </>
          )}
        </ScrollView>

        {/* Under the board and never scrolled away. Gone once the end card is up. */}
        {!cramped && dice}
        {/* Under the table, in view on a short screen too. */}
        {!cramped && offerOther}

        {/* Held back with the end card, so the move that won stays in view. */}
        {isHost && !playing && (!over || ended) && info && (
          <View style={s.row}>
            {present < info.min ? (
              <Btn big style={{ flex: 1 }} label="Invite a friend" onPress={invite} />
            ) : (
              <Btn big style={{ flex: 1 }} label={g ? 'Play again' : `Start ${info.name}`} disabled={!online} onPress={() => conn.send({ t: 'start' })} />
            )}
            {g && <Btn big kind="ghost" label="Change game" disabled={!online} onPress={() => conn.send({ t: 'stop' })} />}
          </View>
        )}
        {auto && ended && !alone && !late && (!!room.startAt || !!room.rest) && (
          // Against the computer there is no chat bar under it: keep it clear
          // of the screen's edge and of a banner.
          <View style={[s.row, room.solo && { paddingBottom: 16 }]}>
            <Btn
              big
              style={{ flex: 1 }}
              disabled={!online || (!!room.startAt && !!meIn?.ready)}
              label={!room.startAt ? 'Next game' : meIn?.ready ? `Starting in ${startsIn}s` : `Next game · ${startsIn}s`}
              onPress={nextGame}
            />
          </View>
        )}

        {!room.solo && (
          <>
            {voiceOn && (
              <View style={s.callStrip}>
                <View style={[s.dot, { backgroundColor: muted ? C.bad : C.good }]} />
                <Text style={s.callText}>{muted ? 'On voice · muted' : 'On voice'}</Text>
                <Tap onPress={toggleVoice} hitSlop={10} accessibilityRole="button" accessibilityLabel="Leave voice">
                  <Text style={s.callLeave}>Leave voice</Text>
                </Tap>
              </View>
            )}
            {unread && said && (
              <Tap style={s.peek} onPress={() => setChatOpen(true)} accessibilityRole="button" accessibilityLabel={`${said.name}: ${chatPreview(said.text)}. Open chat`}>
                <Text style={s.peekText} numberOfLines={1}>
                  <Text style={{ fontWeight: '800' }}>{said.name}: </Text>
                  {chatPreview(said.text)}
                </Text>
              </Tap>
            )}
            {emojiOpen && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.stickerRow}>
                {Object.keys(STICKERS).map((id) => (
                  <Tap
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={`Send sticker: ${STICKERS[id].label}`}
                    onPress={() => {
                      conn.send({ t: 'chat', text: stickerCode(id) });
                      setEmojiOpen(false);
                    }}>
                    <Sticker id={id} size={56} />
                  </Tap>
                ))}
              </ScrollView>
            )}
            {emojiOpen && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.emojiRow}>
                {EMOJI.map((e) => (
                  <Tap
                    key={e}
                    style={s.react}
                    accessibilityRole="button"
                    accessibilityLabel={`Send ${e}`}
                    onPress={() => {
                      conn.send({ t: 'chat', text: e });
                      setEmojiOpen(false);
                    }}>
                    <Text style={{ fontSize: 24 }}>{e}</Text>
                  </Tap>
                ))}
              </ScrollView>
            )}
            <View style={s.dock}>
              <View style={[s.field, chatFocus && { borderColor: C.violet }]}>
                <Tap onPress={() => setEmojiOpen(!emojiOpen)} hitSlop={8} style={s.fieldIcon} accessibilityRole="button" accessibilityLabel="Reactions">
                  <Icon name="emoticon-happy-outline" size={24} color={emojiOpen ? C.violet : C.mute} />
                </Tap>
                <TextInput
                  ref={chatBox}
                  style={s.fieldInput}
                  placeholder="Message"
                  placeholderTextColor={C.mute}
                  value={draft}
                  onChangeText={setDraft}
                  onFocus={() => (setEmojiOpen(false), setChatFocus(true))}
                  onBlur={() => setChatFocus(false)}
                  onSubmitEditing={sendChat}
                  maxLength={300}
                  returnKeyType="send"
                  blurOnSubmit={false}
                  editable={online}
                />
                <Tap onPress={() => setChatOpen(true)} hitSlop={8} style={s.fieldIcon} accessibilityRole="button" accessibilityLabel={unread && said ? `Open chat, new message from ${said.name}` : 'Open chat'}>
                  <Icon name="chat-outline" size={24} color={C.mute} />
                  {unread && <View style={s.unread} />}
                </Tap>
              </View>
              {draft.trim() ? (
                <Tap onPress={sendChat} disabled={!online} accessibilityRole="button" accessibilityLabel="Send" style={({ pressed }) => [s.mic, s.send, !online && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.94 }] }]}>
                  <Icon name="send" size={22} color={C.onAccent} />
                </Tap>
              ) : (
                <Tap
                  onPress={voiceOn ? toggleMute : toggleVoice}
                  accessibilityRole="button"
                  accessibilityLabel={voiceOn ? (muted ? 'Unmute' : 'Mute') : 'Join voice'}
                  style={({ pressed }) => [
                    s.mic,
                    voiceOn && !muted && { backgroundColor: C.good },
                    voiceOn && muted && { backgroundColor: C.bad },
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}>
                  <Icon name={voiceOn && muted ? 'microphone-off' : 'microphone'} size={24} color={voiceOn ? '#0B2A1F' : C.text} />
                </Tap>
              )}
            </View>
          </>
        )}
      </View>
      {ads && !playing && (!over || ended) && <Banner onRemoveAds={onRemoveAds} />}

      <InviteSheet
        visible={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite to this table"
        friends={free}
        sent={asked}
        rung={rung}
        online={online}
        onInvite={(id) => {
          // Name the game only while it has a seat for them.
          conn.send({ t: 'invite', to: id, game: info && present < info.max ? room.gameId : '' });
          setInviteOpen(false); // the server's answer shows over the table
        }}
        onRing={(id) => {
          conn.send({ t: 'ring', to: id }); // their answer brings them to this table
          setInviteOpen(false);
        }}
        onShare={() => shareCode().then(() => setInviteOpen(false))}
      />

      <HowTo game={info} visible={howOpen} onClose={() => setHowOpen(false)} />
      <Sheet visible={pickOpen} onClose={() => setPickOpen(false)} tall>
        <Text style={ui.h1}>Pick a game</Text>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
          {[
            { title: 'Get to know each other', list: games.filter((x) => SOCIAL.includes(x.id)) },
            { title: 'Play together', list: games.filter((x) => !SOCIAL.includes(x.id)) },
          ].map((grp) => (
            <View key={grp.title} style={{ gap: 8 }}>
              <Text style={ui.caption}>{grp.title}</Text>
              <View style={s.grid}>
                {grp.list.map((x) => {
                  const on = x.id === room.gameId;
                  return (
                    <Tap
                      key={x.id}
                      accessibilityRole="button"
                      accessibilityLabel={x.name}
                      onPress={() => {
                        conn.send({ t: 'select', game: x.id });
                        setPickOpen(false);
                      }}
                      style={({ pressed }) => [s.game, { backgroundColor: ART[games.indexOf(x) % ART.length] }, on && s.gameOn, pressed && { opacity: 0.8 }]}>
                      <IconTile solid icon={gameIcon(x.id)} tint={ART[games.indexOf(x) % ART.length]} size={46} />
                      <Text style={s.gameName} numberOfLines={2}>
                        {x.name}
                      </Text>
                      <Text style={s.gameMeta}>{x.min === x.max ? x.min : `${x.min}–${x.max}`} players</Text>
                    </Tap>
                  );
                })}
                {/* Blanks, so a short last row starts at the left like the others. */}
                {Array.from({ length: (3 - (grp.list.length % 3)) % 3 }, (_, i) => (
                  <View key={`blank${i}`} style={{ width: s.game.width }} />
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      </Sheet>
      <Sheet visible={chatOpen} onClose={() => setChatOpen(false)} tall>
        <ScrollView ref={chatScroll} style={{ flex: 1 }} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
          {chat.length === 0 && <Text style={[ui.dim, { textAlign: 'center', marginTop: 24 }]}>No messages yet. Say hi!</Text>}
          {chat.map((m, i) => {
            if (m.from === 0) {
              return (
                <Text key={i} style={s.system}>
                  {m.text}
                </Text>
              );
            }
            const mine = m.from === user.id;
            const st = stickerOf(m.text);
            if (st) {
              return (
                <View key={i} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', gap: 2 }}>
                  {!mine && <Text style={[s.msgName, { color: tintOf(m.from) }]}>{m.name}</Text>}
                  <Sticker id={st} />
                </View>
              );
            }
            return (
              <View key={i} style={[s.bubble, mine ? s.bubbleMine : s.bubbleTheirs]}>
                {!mine && <Text style={[s.msgName, { color: tintOf(m.from) }]}>{m.name}</Text>}
                <Text style={s.msg}>{m.text}</Text>
              </View>
            );
          })}
        </ScrollView>
        <View style={s.chatRow}>
          <TextInput
            style={[ui.input, { flex: 1, minWidth: 0, height: 48, borderRadius: 24 }]}
            placeholder="Say something…"
            placeholderTextColor={C.mute}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={sendChat}
            maxLength={300}
            returnKeyType="send"
            blurOnSubmit={false}
          />
          <Tap
            onPress={sendChat}
            disabled={!draft.trim() || !online}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={({ pressed }) => [s.mic, s.send, (!draft.trim() || !online) && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.94 }] }]}>
            <Icon name="send" size={22} color={C.onAccent} />
          </Tap>
        </View>
      </Sheet>

      <Sheet visible={!!who} onClose={closeWho}>
        {who && !blockAsk && (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar name={who.name} color={tintOf(who.id)} size={64} frame={who.frame} />
              <Text style={ui.h1}>{who.name}</Text>
            </View>
            {tie(who.id) === 'friend' && <Text style={[ui.dim, { textAlign: 'center' }]}>You are friends</Text>}
            {tie(who.id) === 'sent' && <Text style={[ui.dim, { textAlign: 'center' }]}>Friend request sent. Waiting for them to accept.</Text>}
            {tie(who.id) === 'asked' && <Btn big label="Accept friend request" onPress={() => addFriend(who.id)} />}
            {tie(who.id) === 'none' && <Btn big label="Add friend" onPress={() => addFriend(who.id)} />}
            <Btn kind="text" label="Block or report" onPress={() => setBlockAsk(true)} />
            <SheetClose onPress={closeWho} />
          </>
        )}
        {who && blockAsk && (
          <BlockAsk
            name={who.name}
            note="You will leave this table and will not play with them again. They cannot send you friend requests."
            onBlock={(reason) => block(who, reason)}
            onCancel={() => setBlockAsk(false)}
          />
        )}
      </Sheet>

      <Sheet visible={leaveAsk} onClose={() => setLeaveAsk(false)}>
        <Text style={ui.h1}>Leave the table?</Text>
        <Text style={ui.dim}>A game is running. If you leave, it stops for everyone.</Text>
        <Btn big label="Keep playing" onPress={() => setLeaveAsk(false)} />
        <Btn kind="danger" label="Leave table" onPress={leave} />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  backText: { color: C.text, fontSize: 32, fontWeight: '600', marginTop: -4 },
  codePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 12,
    borderWidth: 1, borderColor: C.line,
   minHeight: 44 },
  codeLabel: { color: C.mute, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  code: { color: C.text, fontWeight: '900', letterSpacing: 1.5, fontSize: 16 },
  row: { flexDirection: 'row', gap: 8 },
  membersRow: { flexShrink: 1 },
  membersTight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  members: { gap: 6, paddingVertical: 2 },
  member: { alignItems: 'center', width: 76 },
  ring: { borderWidth: 3, borderColor: 'transparent', borderRadius: 999, padding: 2 },
  crown: { position: 'absolute', top: -5, right: -5, width: 20, height: 20, borderRadius: 10, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  micBadge: {
    position: 'absolute', bottom: -1, right: -1, width: 18, height: 18, borderRadius: 9, alignItems: 'center',
    justifyContent: 'center', borderWidth: 2, borderColor: C.bg,
  },
  memberName: { color: C.dim, fontSize: 14, fontWeight: '600', marginTop: 2, maxWidth: 76 },
  invite: {
    width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.lineHi, borderStyle: 'dashed', alignItems: 'center',
    justifyContent: 'center', margin: 5,
  },
  inviteText: { color: C.dim, fontSize: 24, fontWeight: '700' },
  stage: { paddingTop: 4, paddingBottom: 12, gap: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  gameTitle: { color: C.dim, fontSize: 16, fontWeight: '700', flexShrink: 1, minWidth: 0 },
  // Whose go it is matters more than the name beside it: the name gives way first.
  status: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.cardHi, borderRadius: 999, paddingHorizontal: 12,
    height: 30, maxWidth: '62%',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: C.text, fontWeight: '800', fontSize: 14, flexShrink: 1 },
  result: { alignItems: 'center', gap: 4, paddingVertical: 16 },
  earned: { alignSelf: 'stretch', alignItems: 'center', gap: 8, marginVertical: 8 },
  xpPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accent, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6 },
  xpText: { color: C.onAccent, fontSize: 18, fontWeight: '900' },
  verdict: { alignSelf: 'stretch', alignItems: 'center', gap: 4, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 12 },
  lvlTrack: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: C.cardHi, overflow: 'hidden' },
  lvlFill: { height: 8, borderRadius: 4, backgroundColor: C.accent },
  nextUp: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line },
  nextUpText: { flex: 1, color: C.text, fontSize: 14, fontWeight: '700' },
  nextUpXp: { color: C.dim, fontSize: 14, fontWeight: '800' }, // an offer, so not the yellow of what was earned
  lucky: { color: C.accent, fontSize: 14, fontWeight: '800' },
  verdictLine: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  run: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  runText: { color: C.text, fontSize: 14, fontWeight: '800', flexShrink: 1 },
  news: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  newsText: { color: C.text, fontSize: 16, fontWeight: '800', flexShrink: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  cover: { borderRadius: 20, padding: 24, alignItems: 'center', gap: 8, overflow: 'hidden', borderWidth: 1, borderColor: ART_LINE, marginTop: 8 },
  coverMark: { position: 'absolute', right: -40, bottom: -40 },
  coverName: { color: ON_ART, fontSize: 26, fontWeight: '900', textAlign: 'center', marginTop: 8 },
  coverDesc: { color: ON_ART_DIM, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  coverPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 4 },
  coverPillText: { color: ON_ART, fontSize: 14, fontWeight: '800' },
  change: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', minHeight: 48, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', marginTop: 12 },
  changeText: { color: ON_ART, fontSize: 16, fontWeight: '800' },
  game: {
    width: '32%', alignItems: 'center', gap: 4, backgroundColor: C.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 4,
    borderWidth: 1, borderColor: ART_LINE, minHeight: 112,
  },
  gameOn: { borderWidth: 2, borderColor: ON_ART },
  gameName: { color: ON_ART, fontWeight: '700', fontSize: 14, textAlign: 'center', lineHeight: 17 },
  gameMeta: { color: ON_ART_DIM, fontSize: 12, fontWeight: '700' },
  waiting: { alignItems: 'center', gap: 4, paddingVertical: 24, marginTop: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  howTap: { minHeight: 44 },
  botTag: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: C.cardHi, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1, marginTop: 1 },
  botText: { color: C.dim, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  count: { color: C.accent, fontSize: 48, fontWeight: '900', marginTop: 6 },
  ready: { color: C.mute, fontSize: 14, fontWeight: '600', marginTop: 4 },
  hangup: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.badTint, alignItems: 'center', justifyContent: 'center' },
  hangupText: { color: C.bad, fontWeight: '900', fontSize: 14 },
  dock: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, marginHorizontal: -16, paddingHorizontal: 12,
  },
  field: {
    flex: 1, minHeight: 48, borderRadius: 24, backgroundColor: C.card, borderWidth: 1, borderColor: C.line,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6,
  },
  fieldIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  fieldInput: {
    flex: 1, color: C.text, fontSize: 16, paddingVertical: 8, paddingHorizontal: 4, minWidth: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  mic: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  send: { backgroundColor: C.accent },
  callStrip: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: C.goodTint,
  },
  callText: { color: C.text, fontSize: 14, fontWeight: '700', flex: 1 },
  callLeave: { color: C.bad, fontSize: 14, fontWeight: '800' },
  peek: { paddingVertical: 6, paddingHorizontal: 4 },
  peekText: { color: C.dim, fontSize: 14 },
  emojiRow: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  stickerRow: { flexDirection: 'row', gap: 8, paddingTop: 8 },
  unread: { position: 'absolute', top: 6, right: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: C.accent },
  react: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  chatRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  bubble: { maxWidth: '82%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: C.violetTint, borderBottomRightRadius: 4 },
  bubbleTheirs: { alignSelf: 'flex-start', backgroundColor: C.cardHi, borderBottomLeftRadius: 4 },
  msg: { color: C.text, fontSize: 16 },
  msgName: { fontWeight: '800', fontSize: 12, marginBottom: 1 },
  system: { color: C.mute, fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
