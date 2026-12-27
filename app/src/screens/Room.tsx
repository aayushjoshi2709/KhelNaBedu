import { useEffect, useRef, useState, type ComponentRef, type MutableRefObject } from 'react';
import { ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '../text';
import { Banner, showInterstitial, showLongAd } from '../ads';

// Every third finished game shows the long full-screen ad instead of the
// short one. Counted per app session.
const LONG_AD_EVERY = 3;
let gamesEnded = 0;
import { GAME_VIEWS, SOCIAL, gameIcon, statusLine } from '../games';
import { Icon } from '../icons';
import { useLayout } from '../layout';
import { EMOJI, STICKERS, Sticker, chatPreview, stickerCode, stickerOf } from '../stickers';
import { useCountdown } from '../games/shared';
import type { Conn } from '../socket';
import { ART, ART_LINE, ON_ART, ON_ART_DIM, C, MAX_W, SEAT } from '../theme';
import { api } from '../api';
import type { ChatMsg, FriendList, GameInfo, IceServer, Member, Mission, Room as RoomT, User } from '../types';
import { Avatar, Btn, IconTile, Sheet, ui, ConnBar, Tap } from '../ui';
import { Voice } from '../voice';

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
  onRemoveAds: () => void;
  notify: (msg: string) => void;
  refreshUser: () => void;
};


export function Room({ user, token, conn, online, room, chat, games, ice, rtcHandler, onRemoveAds, notify, refreshUser }: Props) {
  const { width } = useWindowDimensions();
  // The table gets a wider column on tablets and desktops, and the board is
  // also held to the window's height so it never runs off a short screen.
  const L = useLayout();
  const colW = L.mid ? 600 : MAX_W;
  const inner = Math.max(240, Math.min(Math.min(width, colW) - 32, L.height - 300));
  const [draft, setDraft] = useState('');
  const [voiceOn, setVoiceOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [seen, setSeen] = useState(chat.length);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [who, setWho] = useState<Member | null>(null); // the member whose card is open
  const [blockAsk, setBlockAsk] = useState(false);
  const [reason, setReason] = useState('');
  const art = ART[Math.max(0, games.findIndex((x) => x.id === room.gameId)) % ART.length];
  const closeWho = () => {
    setWho(null);
    setBlockAsk(false);
    setReason('');
  };
  const block = (m: Member) =>
    api('/api/block', { id: m.id, reason }, token)
      .then(() => {
        notify(reason ? `${m.name} blocked and reported` : `${m.name} blocked`);
        closeWho();
        leave(); // you will not be seated with them again
      })
      .catch((e) => notify(e.message));
  const [fl, setFl] = useState<FriendList>({ friends: [], requests: [], sent: [] });

  useEffect(() => {
    api<FriendList>('/api/friends', undefined, token).then(setFl).catch(() => {});
  }, [room.members.length]);

  const tie = (id: number) =>
    fl.friends.some((f) => f.id === id) ? 'friend' : fl.sent.some((f) => f.id === id) ? 'sent' : fl.requests.some((f) => f.id === id) ? 'asked' : 'none';
  const addFriend = (id: number) =>
    api<FriendList>('/api/friends/add', { id }, token)
      .then((l) => {
        setFl(l);
        notify(l.friends.some((f) => f.id === id) ? 'You are now friends' : 'Friend request sent');
      })
      .catch((e) => notify(e.message));
  const voice = useRef<Voice | null>(null);
  const chatScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const mainScroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const auto = !!room.auto; // online table: nobody hosts, games start themselves
  const isHost = !auto && room.host === user.id;
  const startsIn = Math.ceil(useCountdown(room.startAt ?? 0));
  const g = room.game;
  const me = room.players?.indexOf(user.id) ?? -1;
  const names = (room.players ?? []).map((id) => room.members.find((m) => m.id === id)?.name ?? 'Player');
  const info = games.find((x) => x.id === room.gameId);
  const meIn = room.members.find((m) => m.id === user.id);
  const present = room.members.filter((m) => !m.away).length;
  const View_ = g ? GAME_VIEWS[room.gameId] : null;

  // Voice: one Voice object for as long as we sit at this table.
  useEffect(() => {
    const v = new Voice(user.id, ice, (to, data) => conn.send({ t: 'rtc', to, data }));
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
      setVoiceOn(true);
      conn.send({ t: 'voice', on: true, muted: false });
    } catch (e: any) {
      notify(e?.message || 'Could not turn on the microphone');
    }
  };

  const toggleMute = () => {
    voice.current?.setMuted(!muted);
    conn.send({ t: 'voice', on: true, muted: !muted });
    setMuted(!muted);
  };

  // One full-screen ad after each finished game, unless the player paid:
  // a short one, and every third time the long one.
  const over = !!g?.over;
  // What this game earned. The server saves it just after the game ends, so
  // ask a moment later; the reward shows once the XP total has moved.
  const xpBefore = useRef(user.xp ?? 0);
  useEffect(() => {
    if (!over) {
      xpBefore.current = user.xp ?? 0;
      return;
    }
    const t = setTimeout(refreshUser, 800);
    return () => clearTimeout(t);
  }, [over]);
  const earned = over && (user.xp ?? 0) > xpBefore.current;
  // The end of a game also shows what is closest: the level bar, and the
  // open mission that needs the least to finish.
  const [nextUp, setNextUp] = useState<Mission | null>(null);
  useEffect(() => {
    if (!earned) return setNextUp(null);
    api<Mission[]>('/api/missions', undefined, token)
      .then((ms) => setNextUp(ms.filter((m) => !m.done).sort((a, b) => a.goal - a.have - (b.goal - b.have))[0] ?? null))
      .catch(() => {});
  }, [earned]);
  // The reward lands with a little movement: the XP pill pops in and the
  // level bar fills up to where the player now stands.
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!earned) return pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: 700, easing: Easing.out(Easing.back(1.6)), useNativeDriver: false }).start();
  }, [earned]);
  const span = Math.max(1, (user.nextAt ?? 1) - (user.levelAt ?? 0));
  const levelPct = Math.min(100, Math.max(4, (((user.xp ?? 0) - (user.levelAt ?? 0)) / span) * 100));
  useEffect(() => {
    if (!over || user.adFree) return;
    gamesEnded++;
    const long = gamesEnded % LONG_AD_EVERY === 0;
    // Wait long enough for the result and what it earned to be seen first.
    const t = setTimeout(() => (long ? showLongAd() : showInterstitial()), 5000);
    return () => clearTimeout(t);
  }, [over]);

  useEffect(() => {
    if (chatOpen) setSeen(chat.length);
    setTimeout(() => chatScroll.current?.scrollToEnd({ animated: true }), 50);
  }, [chat.length, chatOpen]);

  // The game list is taller than a board: start each game from the top.
  useEffect(() => {
    mainScroll.current?.scrollTo({ y: 0, animated: false });
  }, [!!g, room.gameId]);

  const sendChat = () => {
    if (!draft.trim()) return;
    conn.send({ t: 'chat', text: draft });
    setDraft('');
  };

  const playing = !!g && !g.over;
  const last = chat[chat.length - 1];
  const unread = !chatOpen && chat.length > seen && last?.from !== user.id;
  const status = g ? statusLine(g, me, names) || (me < 0 ? 'Watching' : '') : '';
  const myTurn = playing && g.turn === me;
  const won = !!g?.over && g.winners?.includes(me);
  const leave = () => conn.send({ t: 'leave' });

  const shareCode = async () => {
    const text = `Join my KhelNaBedu table with code ${room.id}`;
    try {
      if (Platform.OS === 'web') {
        await (globalThis as any).navigator?.clipboard?.writeText(room.id);
        notify('Code copied');
      } else {
        await Share.share({ message: text });
      }
    } catch {
      notify(`Table code: ${room.id}`);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ConnBar online={online} />
      <View style={[s.page, { maxWidth: colW }]}>
        <View style={s.header}>
          <Tap
            style={({ pressed }) => [s.back, pressed && { backgroundColor: C.hi }]}
            onPress={() => (playing && me >= 0 ? setLeaveAsk(true) : leave())}
            accessibilityLabel="Leave table">
            <Icon name="chevron-left" size={26} />
          </Tap>
          <View style={{ flex: 1 }}>
            <Text style={ui.h2} numberOfLines={1}>
              {room.name}
            </Text>
          </View>
          {auto ? (
            <View style={[ui.pill, { backgroundColor: C.violetTint, alignSelf: 'center' }]}>
              <Text style={[ui.pillText, { color: C.violet }]}>{room.solo ? 'VS COMPUTER' : '● ONLINE'}</Text>
            </View>
          ) : (
            <Tap style={({ pressed }) => [s.codePill, pressed && { backgroundColor: C.hi }]} onPress={shareCode} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Table code ${room.id}. Share it`}>
              <Text style={s.code}>{room.id}</Text>
              <Icon name="share-variant" size={15} color={C.dim} />
            </Tap>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.members}>
          {room.members.map((m, i) => {
            const seat = room.players?.indexOf(m.id) ?? -1;
            const live = m.voice && !m.muted && !m.away;
            return (
              <Tap key={m.id} disabled={m.id === user.id || !!m.bot} onPress={() => setWho(m)} accessibilityRole="button" accessibilityLabel={`${m.name}. Open player card`} style={[s.member, m.away && { opacity: 0.4 }]}>
                <View style={[s.ring, live && { borderColor: C.good }, playing && g.turn === seat && seat >= 0 && { borderColor: C.accent }]}>
                  <Avatar name={m.name} color={SEAT[(seat >= 0 ? seat : i) % SEAT.length]} size={44} frame={m.frame} />
                  {!auto && m.id === room.host && (
                    <View style={s.crown}>
                      <Icon name="crown" size={13} color={C.accent} />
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
                {m.bot && (
                  <View style={s.botTag}>
                    <Icon name="robot" size={9} color={C.dim} />
                    <Text style={s.botText}>BOT</Text>
                  </View>
                )}
              </Tap>
            );
          })}
          {!auto && room.members.length < 8 && (
            <Tap style={s.member} onPress={shareCode} accessibilityLabel="Invite a friend">
              <View style={s.invite}>
                <Icon name="plus" size={20} color={C.dim} />
              </View>
              <Text style={[s.memberName, { color: C.mute }]}>Invite</Text>
            </Tap>
          )}
        </ScrollView>

        <ScrollView
          ref={mainScroll}
          style={[{ flex: 1 }, !online && { opacity: 0.5 }]}
          pointerEvents={online ? 'auto' : 'none'}
          contentContainerStyle={s.stage}>
          {g && View_ ? (
            <>
              {g.over ? (
                <View style={[ui.card, s.result, (won || g.coop) && { borderColor: C.accent }]}>
                  <Icon
                    name={g.coop ? 'hand-clap' : !g.winners?.length ? 'handshake' : won ? 'trophy' : 'flag-checkered'}
                    size={48}
                    color={won || g.coop ? C.accent : C.dim}
                  />
                  <Text style={ui.h1}>{g.coop ? 'That was fun' : status}</Text>
                  {earned && (
                    <View style={s.earned}>
                      <Animated.View style={[s.xpPill, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
                        <Icon name="star-four-points" size={16} color={C.onAccent} />
                        <Text style={s.xpText}>+{user.gain} XP</Text>
                      </Animated.View>
                      <Text style={s.lucky}>+{user.gain} coins</Text>
                      {!!user.bonus && <Text style={s.lucky}>Lucky bonus +{user.bonus}</Text>}
                      <View style={s.lvlTrack}>
                        <Animated.View style={[s.lvlFill, { width: pop.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${levelPct}%`], extrapolate: 'clamp' }) }]} />
                      </View>
                      <Text style={ui.dim}>
                        {(user.nextAt ?? 0) - (user.xp ?? 0)} XP to level {(user.level ?? 1) + 1}
                        {user.streak ? ` · ${user.streak} day streak` : ''}
                      </Text>
                      {nextUp && (
                        <View style={s.nextUp}>
                          <Icon name="target" size={16} color={C.dim} />
                          <Text style={s.nextUpText} numberOfLines={1}>
                            {nextUp.text}: {nextUp.have} of {nextUp.goal}
                          </Text>
                          <Text style={s.nextUpXp}>+{nextUp.xp} XP</Text>
                        </View>
                      )}
                    </View>
                  )}
                  {auto ? (
                    <>
                      {room.startAt ? (
                        <Btn
                          big
                          style={{ alignSelf: 'stretch' }}
                          disabled={!online || !!meIn?.ready}
                          label={meIn?.ready ? `Starting in ${startsIn}s` : `Next game · ${startsIn}s`}
                          onPress={() => conn.send({ t: 'next' })}
                        />
                      ) : (
                        <Text style={ui.dim}>Waiting for another player…</Text>
                      )}
                      {room.members
                        .filter((m) => m.id !== user.id && !m.bot && m.ready)
                        .map((m) => (
                          <Text key={`r${m.id}`} style={ui.dim}>
                            {m.name} is ready for another
                          </Text>
                        ))}
                      <Btn
                        kind="text"
                        disabled={!online}
                        label={room.solo ? 'Try a different game' : 'New game with someone new'}
                        onPress={() => {
                          if (!room.solo) return conn.send({ t: 'quick' });
                          const pool = games.filter((x) => x.id !== room.gameId && !SOCIAL.includes(x.id));
                          conn.send({ t: 'solo', game: pool[Math.floor(Math.random() * pool.length)]?.id ?? room.gameId });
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
                </View>
              ) : (
                <View style={s.statusRow}>
                  <View style={s.titleRow}>
                    <Icon name={gameIcon(room.gameId)} size={18} color={C.dim} />
                    <Text style={s.gameTitle} numberOfLines={1}>
                      {info?.name}
                    </Text>
                  </View>
                  {!!status && (
                    <View style={[s.status, myTurn && { backgroundColor: C.accent }]}>
                      {!myTurn && g.turn >= 0 && <View style={[s.dot, { backgroundColor: SEAT[g.turn % SEAT.length] }]} />}
                      <Text style={[s.statusText, myTurn && { color: C.onAccent }]} numberOfLines={1}>
                        {status}
                      </Text>
                    </View>
                  )}
                </View>
              )}
              <View_ g={g} me={me} names={names} act={(data) => conn.send({ t: 'act', data })} width={inner} />
              {isHost && playing && <Btn kind="text" small label="End game" onPress={() => conn.send({ t: 'stop' })} />}
            </>
          ) : auto ? (
            <View style={[ui.card, s.waiting]}>
              <IconTile fill icon={gameIcon(room.gameId)} tint={ART[Math.max(0, games.findIndex((x) => x.id === room.gameId)) % ART.length]} size={84} />
              <Text style={ui.h1}>{info?.name}</Text>
              {room.startAt ? (
                <>
                  <Text style={s.count}>{startsIn}</Text>
                  <Text style={ui.dim}>Players found. Starting…</Text>
                </>
              ) : (
                <>
                  <ActivityIndicator color={C.violet} style={{ marginVertical: 16 }} />
                  <Text style={ui.dim}>Finding players…</Text>
                  <Text style={[s.ready, { textAlign: 'center' }]}>If nobody joins in a few seconds, a computer player will.</Text>
                </>
              )}
              <Text style={s.ready}>
                {present} of {info ? (info.min === info.max ? info.max : `${info.min}–${info.max}`) : '?'} players
              </Text>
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
              <Text style={[ui.dim, { textAlign: 'center' }]}>
                {info && present < info.min
                  ? `${present} at the table. ${info.name} needs ${info.min}. Share code ${room.id} to bring a friend in.`
                  : isHost
                    ? 'Everyone is here. Start when you are ready.'
                    : 'Waiting for the host to start.'}
              </Text>
            </>
          )}
        </ScrollView>

        {isHost && !playing && info && (
          <View style={s.row}>
            {present < info.min ? (
              <Btn big style={{ flex: 1 }} label="Invite a friend" onPress={shareCode} />
            ) : (
              <Btn big style={{ flex: 1 }} label={g ? 'Play again' : `Start ${info.name}`} disabled={!online} onPress={() => conn.send({ t: 'start' })} />
            )}
            {g && <Btn big kind="ghost" label="Change game" disabled={!online} onPress={() => conn.send({ t: 'stop' })} />}
          </View>
        )}

        {!room.solo && (
          <>
            {voiceOn && (
              <View style={s.callStrip}>
                <View style={[s.dot, { backgroundColor: muted ? C.bad : C.good }]} />
                <Text style={s.callText}>{muted ? 'On voice · muted' : 'On voice'}</Text>
                <Tap onPress={toggleVoice} hitSlop={10} accessibilityRole="button" accessibilityLabel="Leave voice">
                  <Text style={s.callLeave}>Leave</Text>
                </Tap>
              </View>
            )}
            {unread && last && last.from !== 0 && (
              <Tap style={s.peek} onPress={() => setChatOpen(true)} accessibilityRole="button" accessibilityLabel="Open chat">
                <Text style={s.peekText} numberOfLines={1}>
                  <Text style={{ fontWeight: '800' }}>{last.name}: </Text>
                  {chatPreview(last.text)}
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
              <View style={s.field}>
                <Tap onPress={() => setEmojiOpen(!emojiOpen)} hitSlop={8} style={s.fieldIcon} accessibilityRole="button" accessibilityLabel="Reactions">
                  <Icon name="emoticon-happy-outline" size={24} color={emojiOpen ? C.accent : C.mute} />
                </Tap>
                <TextInput
                  style={s.fieldInput}
                  placeholder="Message"
                  placeholderTextColor={C.mute}
                  value={draft}
                  onChangeText={setDraft}
                  onFocus={() => setEmojiOpen(false)}
                  onSubmitEditing={sendChat}
                  maxLength={300}
                  returnKeyType="send"
                  blurOnSubmit={false}
                  editable={online}
                />
                <Tap onPress={() => setChatOpen(true)} hitSlop={8} style={s.fieldIcon} accessibilityRole="button" accessibilityLabel="Open chat">
                  <Icon name="chat-outline" size={22} color={C.mute} />
                  {unread && <View style={s.unread} />}
                </Tap>
              </View>
              {draft.trim() ? (
                <Tap onPress={sendChat} disabled={!online} accessibilityRole="button" accessibilityLabel="Send" style={({ pressed }) => [s.mic, s.send, pressed && { transform: [{ scale: 0.94 }] }]}>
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
      {!user.adFree && !playing && <Banner onRemoveAds={onRemoveAds} />}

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
            const idx = room.members.findIndex((x) => x.id === m.from);
            const st = stickerOf(m.text);
            if (st) {
              return (
                <View key={i} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', gap: 2 }}>
                  {!mine && <Text style={[s.msgName, { color: SEAT[Math.max(0, idx) % SEAT.length] }]}>{m.name}</Text>}
                  <Sticker id={st} />
                </View>
              );
            }
            return (
              <View key={i} style={[s.bubble, mine ? s.bubbleMine : s.bubbleTheirs]}>
                {!mine && <Text style={[s.msgName, { color: SEAT[Math.max(0, idx) % SEAT.length] }]}>{m.name}</Text>}
                <Text style={s.msg}>{m.text}</Text>
              </View>
            );
          })}
        </ScrollView>
        <View style={s.chatRow}>
          <TextInput
            style={[ui.input, { flex: 1, height: 44 }]}
            placeholder="Say something…"
            placeholderTextColor={C.mute}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={sendChat}
            maxLength={300}
            returnKeyType="send"
            blurOnSubmit={false}
          />
          <Btn label="Send" onPress={sendChat} disabled={!draft.trim() || !online} />
        </View>
      </Sheet>

      <Sheet visible={!!who} onClose={closeWho}>
        {who && !blockAsk && (
          <>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Avatar name={who.name} color={SEAT[Math.max(0, room.members.findIndex((x) => x.id === who.id)) % SEAT.length]} size={64} frame={who.frame} />
              <Text style={ui.h1}>{who.name}</Text>
            </View>
            {tie(who.id) === 'friend' && <Text style={[ui.dim, { textAlign: 'center' }]}>You are friends</Text>}
            {tie(who.id) === 'sent' && <Text style={[ui.dim, { textAlign: 'center' }]}>Friend request sent. Waiting for them to accept.</Text>}
            {tie(who.id) === 'asked' && <Btn big label="Accept friend request" onPress={() => addFriend(who.id)} />}
            {tie(who.id) === 'none' && <Btn big label="Add friend" onPress={() => addFriend(who.id)} />}
            <Btn kind="text" label="Block or report" onPress={() => setBlockAsk(true)} />
            <Btn kind="text" label="Close" onPress={closeWho} />
          </>
        )}
        {who && blockAsk && (
          <>
            <Text style={ui.h1}>Block {who.name}?</Text>
            <Text style={ui.dim}>
              You will leave this table and will not be matched or seated with them again. They cannot send you friend requests.
            </Text>
            <Text style={ui.caption}>Report them too? (optional)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[
                ['rude', 'Rude or abusive'],
                ['inappropriate', 'Inappropriate'],
                ['spam', 'Spam'],
              ].map(([id, label]) => (
                <Tap
                  key={id}
                  onPress={() => setReason(reason === id ? '' : id)}
                  style={[ui.pill, { backgroundColor: reason === id ? C.accent : C.cardHi, paddingVertical: 8, paddingHorizontal: 16 }]}>
                  <Text style={[ui.pillText, { color: reason === id ? C.onAccent : C.dim }]}>{label}</Text>
                </Tap>
              ))}
            </View>
            <Btn big kind="danger" label={reason ? 'Block and report' : 'Block'} onPress={() => block(who)} />
            <Btn kind="text" label="Cancel" onPress={() => setBlockAsk(false)} />
          </>
        )}
      </Sheet>

      <Sheet visible={leaveAsk} onClose={() => setLeaveAsk(false)}>
        <Text style={ui.h1}>Leave the game?</Text>
        <Text style={ui.dim}>A game is running. If you leave, your seat is given up.</Text>
        <Btn big label="Keep playing" onPress={() => setLeaveAsk(false)} />
        <Btn kind="danger" label="Leave table" onPress={leave} />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 48 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  backText: { color: C.text, fontSize: 32, fontWeight: '600', marginTop: -4 },
  codePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 12,
    borderWidth: 1, borderColor: C.line,
   minHeight: 44 },
  codeLabel: { color: C.mute, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  code: { color: C.text, fontWeight: '900', letterSpacing: 1.5, fontSize: 16 },
  row: { flexDirection: 'row', gap: 8 },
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
    justifyContent: 'center', margin: 4,
  },
  inviteText: { color: C.dim, fontSize: 24, fontWeight: '700' },
  stage: { paddingTop: 4, paddingBottom: 12, gap: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  gameTitle: { color: C.dim, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  status: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.cardHi, borderRadius: 999, paddingHorizontal: 12,
    height: 30, flexShrink: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: C.text, fontWeight: '800', fontSize: 14, flexShrink: 1 },
  result: { alignItems: 'center', gap: 4, paddingVertical: 16 },
  earned: { alignSelf: 'stretch', alignItems: 'center', gap: 8, marginVertical: 8 },
  xpPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accent, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6 },
  xpText: { color: C.onAccent, fontSize: 18, fontWeight: '900' },
  lvlTrack: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: C.cardHi, overflow: 'hidden' },
  lvlFill: { height: 8, borderRadius: 4, backgroundColor: C.accent },
  nextUp: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: C.line },
  nextUpText: { flex: 1, color: C.text, fontSize: 14, fontWeight: '700' },
  nextUpXp: { color: C.accent, fontSize: 14, fontWeight: '800' },
  lucky: { color: C.accent, fontSize: 14, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  cover: { borderRadius: 24, padding: 24, alignItems: 'center', gap: 8, overflow: 'hidden', borderWidth: 1, borderColor: ART_LINE, marginTop: 8 },
  coverMark: { position: 'absolute', right: -40, bottom: -40 },
  coverName: { color: ON_ART, fontSize: 26, fontWeight: '900', textAlign: 'center', marginTop: 8 },
  coverDesc: { color: ON_ART_DIM, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  coverPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 4 },
  coverPillText: { color: ON_ART, fontSize: 14, fontWeight: '800' },
  change: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', marginTop: 12 },
  changeText: { color: ON_ART, fontSize: 16, fontWeight: '800' },
  game: {
    width: '32%', alignItems: 'center', gap: 4, backgroundColor: C.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 4,
    borderWidth: 2, borderColor: ART_LINE, minHeight: 112,
  },
  gameOn: { borderColor: ON_ART },
  gameName: { color: ON_ART, fontWeight: '700', fontSize: 14, textAlign: 'center', lineHeight: 17 },
  gameMeta: { color: ON_ART_DIM, fontSize: 12, fontWeight: '700' },
  waiting: { alignItems: 'center', gap: 4, paddingVertical: 24, marginTop: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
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
