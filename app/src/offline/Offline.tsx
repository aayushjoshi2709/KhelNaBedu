import { useEffect, useReducer, useRef, useState } from 'react';
import { announce } from '../announce';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GameTile } from '../gameCards';
import { BOARD_GAMES, GAME_VIEWS, gameIcon } from '../games';
import { DICE_GAMES, DiceBar } from '../games/dice';
import { BOARD_COLOURS, statusLine } from '../games/shared';
import { Confetti } from '../fx/confetti';
import { SoundToggle } from '../fx/soundToggle';
import { T } from '../fx/timing';
import { useCues } from '../fx/useCues';
import { HowTo } from '../howTo';
import { Icon } from '../icons';
import { useFitBoard, useLayout } from '../layout';
import { useLevel } from '../level';
import { LevelSheet } from '../screens/LevelSheet';
import { Text } from '../text';
import { ART, C, MAX_W, ON_ART, SEAT } from '../theme';
import { Avatar, Btn, IconTile, Sheet, Tap, ui, useAndroidBack } from '../ui';
import { CATALOG, computerTurn, hasLevels, later, newGame, OFFLINE_GAMES, play, TAKEN_IN_TURNS, thinkMs, tick, wakeAt, type Level, type State } from '../rules';

// Play with no network: the games run on this device, against the computer or
// passed round the people next to you. Nothing is sent to the server, so nothing
// here counts.

const BOTS = ['Arjun', 'Meera', 'Kabir', 'Isha', 'Rohan', 'Tara', 'Dev', 'Nisha'];
const NO_COUNT = "Offline games don't add XP, coins or wins.";

// The cover colour each game has on the Games tab.
const artOf = (id: string) => ART[CATALOG.findIndex((g) => g.id === id) % ART.length];

type Setup = { id: string; n: number; computer: boolean; level: Level };

// start: the game whose sheet this was opened from. Its setup opens at once, and
// leaving goes back there rather than to the list here. notify: the app's toast.
// covered: a friend's invite or ring is up over the screen.
export function Offline({ start, notify, covered, onExit }: { start?: string; notify: (msg: string) => void; covered?: boolean; onExit: () => void }) {
  const [picked, setPicked] = useState(start ?? '');
  const [computer, setComputer] = useState(true);
  const [players, setPlayers] = useState(2);
  const [table, setTable] = useState<Setup | null>(null);
  const level = useLevel();
  const [asking, setAsking] = useState(false); // the sheet that asks the computer's level
  const L = useLayout();
  const info = OFFLINE_GAMES.find((g) => g.id === picked);
  // One phone holds fewer tickets than a computer can play.
  const most = (computer ? info?.max : info?.onePhone ?? info?.max) ?? 2;
  const n = Math.min(players, most);
  useAndroidBack(table ? null : onExit);

  const begin = (id: string, chosen: Level) => {
    setTable({ id, n, computer, level: chosen });
    setPicked('');
    setAsking(false);
  };

  if (table) {
    return (
      <Table
        {...table}
        notify={notify}
        covered={covered}
        onBack={start ? onExit : () => setTable(null)}
        onSetup={() => {
          setPicked(table.id);
          setTable(null);
        }}
      />
    );
  }

  return (
    <View style={[s.page, { maxWidth: L.pageW }]}>
      <View style={s.header}>
        <Tap style={({ pressed }) => [s.back, pressed && { backgroundColor: C.hi }]} onPress={onExit} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="chevron-left" size={26} />
        </Tap>
        <Text style={[ui.h1, { flex: 1 }]}>Play offline</Text>
      </View>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
        <Text style={ui.dim}>No internet needed. {NO_COUNT}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: L.gap }}>
          {OFFLINE_GAMES.map((g) => (
            <GameTile
              key={g.id}
              id={g.id}
              name={g.name}
              meta={g.min === g.max ? `${g.min} players` : `${g.min}–${g.max} players`}
              tint={artOf(g.id)}
              width={L.cardW}
              onPress={() => setPicked(g.id)}
            />
          ))}
        </View>
      </ScrollView>

      <Sheet
        visible={!!info}
        onClose={start ? onExit : () => (setAsking(false), setPicked(''))}
        over={info && <LevelSheet visible={asking} onClose={() => setAsking(false)} onPick={(chosen) => begin(info.id, chosen)} />}>
        {info && (
          <>
            <View style={s.head}>
              <IconTile fill icon={gameIcon(info.id)} tint={artOf(info.id)} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={ui.h1}>{info.name}</Text>
                <Text style={ui.dim}>{info.desc}</Text>
              </View>
            </View>
            <Text style={ui.caption}>Who plays</Text>
            <Choice
              value={computer ? 'computer' : 'phone'}
              options={[['computer', 'Me vs computer'], ['phone', 'Pass one phone']]}
              onChange={(v) => setComputer(v === 'computer')}
            />
            {most > info.min && (
              <>
                <Text style={ui.caption}>Players</Text>
                <Choice
                  value={n}
                  options={Array.from({ length: most - info.min + 1 }, (_, i) => [info.min + i, String(info.min + i)] as [number, string])}
                  onChange={setPlayers}
                />
              </>
            )}
            <Text style={[ui.dim, { textAlign: 'center' }]}>{who(info.id, n, computer)}</Text>
            <Btn big label="Start" onPress={() => (computer && hasLevels(info.id) ? setAsking(true) : begin(info.id, level))} />
          </>
        )}
      </Sheet>
    </View>
  );
}

// Who the chosen number of players is.
function who(id: string, n: number, computer: boolean) {
  if (computer) return n === 2 ? 'You and one computer player.' : `You and ${n - 1} computer players.`;
  if (id === 'tambola') return `${n} tickets, one under the other. Everyone watches.`;
  if (TAKEN_IN_TURNS.includes(id)) return `${n} players take turns, one ${id === 'quiz' ? 'question' : 'word'} at a time.`;
  if (id === 'rps') return 'Pick in turn, while the other looks away.';
  return `${n} players take turns on this phone.`;
}

// One of a few choices, side by side.
function Choice<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <View style={s.choices}>
      {options.map(([v, label]) => (
        <Tap
          key={v}
          onPress={() => onChange(v)}
          accessibilityRole="button"
          accessibilityState={{ selected: v === value }}
          accessibilityLabel={label}
          style={[s.choice, v === value && s.choiceOn]}>
          <Text style={[s.choiceText, v === value && { color: C.text }]} numberOfLines={1}>
            {label}
          </Text>
        </Tap>
      ))}
    </View>
  );
}

function Table({ id, n, computer, level, notify, covered, onBack, onSetup }: Setup & { notify: (msg: string) => void; covered?: boolean; onBack: () => void; onSetup: () => void }) {
  const info = OFFLINE_GAMES.find((x) => x.id === id)!;
  const fresh = () => newGame(id, n, !computer);
  // The game is kept in a ref, so that a tap and a timer that land together
  // both count.
  const game = useRef<State | null>(null);
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  game.current ??= fresh();
  const g = game.current;
  // True once anything has happened, so that leaving asks first.
  const moved = useRef(false);
  const [holding, setHolding] = useState(false); // a finger is drawing something out on the board
  const put = (next: State | null) => {
    if (!next) return;
    moved.current = true;
    game.current = next;
    redraw();
  };
  const [bots] = useState(() => [...BOTS].sort(() => Math.random() - 0.5).slice(0, n - 1));
  // The space does not break, so a narrow screen never leaves the number alone on a line.
  const names = computer ? ['You', ...bots] : Array.from({ length: n }, (_, i) => `Player\u00a0${i + 1}`);
  // Rock Paper Scissors: who the phone is being passed to, with the screen hidden
  // while it is. -1: nobody.
  const [cover, setCover] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  const [howOpen, setHowOpen] = useState(false); // how this game is played

  // Whose go it is on screen. Against the computer it is always you.
  const live = g.turn < 0; // everyone plays at once
  const me = computer ? 0 : !live ? g.turn : id === 'rps' && !g.reveal ? (g.picked[0] ? 1 : 0) : -1;

  // Plays each change, and gives the game as the player has seen it: what is
  // said round the board waits until the die or the disc has landed.
  const seen: State = useCues(id, g, computer ? 0 : -1, !computer);

  // Offline nobody is kept waiting: while a sheet is over the board the clock
  // and the computer stop, and the time left is the same after.
  const held = howOpen || leaving || !!covered;
  useEffect(() => {
    if (!held) return;
    const at = Date.now();
    game.current = { ...game.current!, heldAt: at };
    redraw();
    return () => {
      const { heldAt, ...was } = game.current!;
      game.current = later(was as State, Date.now() - at);
      redraw();
    };
  }, [held]);
  // The game's own clock: cards turning back, the next question or number.
  useEffect(() => {
    const at = wakeAt(g);
    if (!at || held) return;
    const t = setTimeout(() => {
      const next = tick(game.current!, undefined, Math.max(Date.now(), at));
      // The second player still has the phone as a new round opens.
      if (id === 'rps' && !computer && next && !next.over) setCover(0);
      put(next);
    }, Math.max(0, at - Date.now()));
    return () => clearTimeout(t);
  }, [g, held]);
  // The computer: in turn games one move after a think; where everyone plays at
  // once, a go every second or two.
  const seats = computer ? Array.from({ length: n - 1 }, (_, i) => i + 1) : [];
  useEffect(() => {
    // It starts to think once the last move has played out.
    if (!computer || live || seen !== g || g.over || g.turn === 0 || wakeAt(g) || held) return;
    const t = setTimeout(() => put(computerTurn(game.current!, seats, undefined, undefined, level)), thinkMs(g));
    return () => clearTimeout(t);
  }, [g, seen, held]);
  useEffect(() => {
    if (!computer || !live || g.over || held) return;
    // A word goes to the first to solve it: were every computer player to try
    // at once, seven of them would leave no time to type. One has each go.
    const trying = () => (id === 'scramble' ? [seats[Math.floor(Math.random() * seats.length)]] : seats);
    const t = setInterval(() => put(computerTurn(game.current!, trying(), undefined, undefined, level)), thinkMs(g));
    return () => clearInterval(t);
  }, [live, g.over, held]);

  const act = (data: any) => {
    moved.current = true;
    const { state: after, error } = play(game.current!, data.seat ?? me, data);
    if (!after) {
      // Only what the player can act on: a mistyped word, an early claim.
      if (data.w !== undefined || data.claim) notify(error!);
      return;
    }
    if (id === 'rps' && !computer && after.picked[0] && !after.picked[1]) setCover(1);
    put(after);
  };
  const again = () => {
    moved.current = false;
    setCover(-1);
    game.current = fresh();
    redraw();
  };
  const arrow = () => (g.over || !moved.current ? onBack() : setLeaving(true));
  useAndroidBack(arrow);

  const L = useLayout();
  const { width } = useWindowDimensions();
  const colW = L.mid ? 600 : MAX_W;
  const short = L.height < 700;
  // As at a table: a phone has no room for the speaker beside the game's name.
  const tight = L.width < 480;
  // As at a table (Room.tsx): a first guess at the height the board has, then
  // the board games are fitted to what is really there. The players' row is
  // taller here by the computer players' BOT tags.
  const around = (DICE_GAMES.includes(id) ? 340 + (short ? 0 : 30) : 300) + (computer && !short ? 20 : 0);
  const inner = Math.max(240, Math.min(Math.min(width, colW) - 32, L.height - around));
  const cramped = L.height < 500;
  const onBoard = BOARD_GAMES.includes(id);
  const fit = useFitBoard(inner, Math.max(240, Math.min(width, colW) - 32), !onBoard || seen.over);
  // These boards list everyone with their scores, so on a short screen the
  // players' row above them only pushes the answers off it.
  const listed = short && ['rps', 'quiz', 'scramble', 'tambola'].includes(id);
  const colourOf = (p: number): number => g.seats?.[p] ?? BOARD_COLOURS[id]?.[p] ?? p;
  const View_ = GAME_VIEWS[id];
  const status = statusLine(seen, computer ? 0 : -1, names);
  const myTurn = !seen.over && !live && seen.turn === me;
  // Said aloud for a screen reader when the computer hands the turn back.
  useEffect(() => {
    if (computer && myTurn) announce('Your turn');
  }, [myTurn]);
  const won = seen.over && seen.winners.length > 0 && (!computer || seen.winners.includes(0));
  const thing = id === 'quiz' ? 'question' : 'word';
  // Clear of Android's three buttons.
  const bottom = Platform.OS === 'android' ? 32 : 16;
  const dice = !seen.over && DICE_GAMES.includes(id) && (
    <View style={!cramped && { paddingBottom: bottom }}>
      <DiceBar gameId={id} g={g} me={me} disabled={false} act={act} />
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <View style={[s.page, { maxWidth: colW }, short && { gap: 8 }]}>
        <View style={s.header}>
          <Tap style={({ pressed }) => [s.back, pressed && { backgroundColor: C.hi }]} onPress={arrow} accessibilityRole="button" accessibilityLabel="Leave the game">
            <Icon name="chevron-left" size={26} />
          </Tap>
          {/* The name of the game is also the way to how it is played. */}
          <Tap style={s.howTap} onPress={() => setHowOpen(true)} accessibilityRole="button" accessibilityLabel={`How to play ${info.name}`}>
            <Text style={[ui.h2, { flexShrink: 1, minWidth: 0 }]} numberOfLines={2}>
              {info.name}
            </Text>
            <Icon name="help-circle-outline" size={18} color={C.mute} />
          </Tap>
          {(!tight || listed) && <SoundToggle />}
          {/* A narrow phone gives the room to the game's name. */}
          {L.width >= 360 && !(tight && listed) && (
            <View style={[ui.pill, { backgroundColor: C.violetTint, alignSelf: 'center' }]}>
              <Text style={[ui.pillText, { color: C.violet }]}>OFFLINE</Text>
            </View>
          )}
        </View>

        {!listed && (
          <View style={[s.playersRow, tight && s.playersTight]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tight ? { flex: 1 } : { flexGrow: 0 }} contentContainerStyle={s.players}>
              {names.map((name, p) => (
                <View key={p} style={s.player}>
                  <View style={[s.ring, !seen.over && seen.turn === p && { borderColor: C.accent }]}>
                    <Avatar name={computer ? (p ? name : 'Y') : String(p + 1)} color={SEAT[colourOf(p) % SEAT.length]} size={44} />
                    {/* As at a table: a short screen has a badge on the picture, not a tag under the name. */}
                    {computer && p > 0 && short && (
                      <View style={s.botBadge}>
                        <Icon name="robot" size={10} color={C.dim} />
                      </View>
                    )}
                  </View>
                  <Text style={s.playerName} numberOfLines={1}>
                    {name}
                  </Text>
                  {computer && p > 0 && !short && (
                    <View style={s.botTag}>
                      <Icon name="robot" size={9} color={C.dim} />
                      <Text style={s.botText}>BOT</Text>
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
            {tight && <SoundToggle />}
          </View>
        )}

        <ScrollView style={{ flex: 1 }} scrollEnabled={!holding} onLayout={fit.onLayout} onContentSizeChange={fit.onContentSizeChange} contentContainerStyle={[s.stage, { paddingBottom: bottom }]} keyboardShouldPersistTaps="handled">
          {seen.over ? (
            <View style={[ui.card, s.result, won && { borderColor: C.accent }]}>
              {won && <Confetti />}
              <View style={[s.verdict, won && { backgroundColor: ART[0] }]}>
                <Icon name={!seen.winners.length ? 'handshake' : won ? 'trophy' : 'flag-checkered'} size={48} color={won ? C.accent : C.dim} />
                <Text style={[ui.h1, { textAlign: 'center' }, won && { color: ON_ART }]}>{status}</Text>
              </View>
              <Btn big label="Play again" onPress={again} />
              <Btn kind="text" small label="Change players" onPress={onSetup} />
              <Text style={s.small}>{NO_COUNT}</Text>
            </View>
          ) : (
            // Whose go it is. The header has the game's name already, and a
            // game played all at once has no goes.
            !!status && (
              <View style={[s.status, myTurn && { backgroundColor: C.accent }]}>
                {!myTurn && !live && <View style={[s.dot, { backgroundColor: SEAT[colourOf(seen.turn) % SEAT.length] }]} />}
                <Text style={[s.statusText, myTurn && { color: C.onAccent }]} numberOfLines={1}>
                  {status}
                </Text>
              </View>
            )
          )}

          {cover >= 0 ? (
            <View style={[ui.card, s.cover]}>
              <IconTile fill icon="cellphone-arrow-down" tint={ART[0]} size={72} />
              <Text style={[ui.h1, { textAlign: 'center' }]}>Pass the phone to {names[cover]}</Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>{cover ? 'Player 1 has picked. No peeking.' : 'Next round. Player 1 picks first.'}</Text>
              <Btn big style={{ alignSelf: 'stretch' }} label={`I'm ${names[cover]}`} onPress={() => setCover(-1)} />
            </View>
          ) : g.waiting ? (
            <View style={[ui.card, s.cover]}>
              <IconTile fill icon={gameIcon(id)} tint={artOf(id)} size={72} />
              <Text style={[ui.h1, { textAlign: 'center' }]}>{names[g.turn]} goes first</Text>
              <Text style={[ui.dim, { textAlign: 'center' }]}>The clock starts when the {thing} shows.</Text>
              <Btn big style={{ alignSelf: 'stretch' }} label={`Show my ${thing}`} onPress={() => act({ ready: true })} />
            </View>
          ) : (
            <View_ g={g} me={me} names={names} act={act} width={onBoard ? fit.side : inner} hotSeat={!computer} onHold={setHolding} />
          )}
          {/* Passed round, the answer stays up until the next player has the phone. */}
          {g.turns && g.reveal && !g.over && (
            <Btn
              big
              label={(g.num ?? g.round) >= g.total ? 'See the result' : `${names[(g.turn + 1) % n]}: show my ${thing}`}
              onPress={() => act({ ready: true })}
            />
          )}
          {cramped && dice}
        </ScrollView>
        {!cramped && dice}
      </View>

      <HowTo game={info} visible={howOpen} onClose={() => setHowOpen(false)} />
      <Sheet visible={leaving} onClose={() => setLeaving(false)}>
        <Text style={ui.h1}>Leave this game?</Text>
        <Text style={ui.dim}>It is not saved.</Text>
        <Btn big label="Keep playing" onPress={() => setLeaving(false)} />
        <Btn kind="danger" label="Leave" onPress={onBack} />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  howTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  choices: { flexDirection: 'row', gap: 6 },
  choice: {
    flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.cardHi, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 4,
  },
  choiceOn: { borderColor: C.violet, backgroundColor: C.violetTint },
  choiceText: { color: C.dim, fontSize: 16, fontWeight: '800' },
  playersRow: { flexShrink: 1 },
  playersTight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  players: { gap: 6, paddingVertical: 2 },
  player: { alignItems: 'center', width: 76 },
  ring: { borderWidth: 3, borderColor: 'transparent', borderRadius: 999, padding: 2 },
  playerName: { color: C.dim, fontSize: 14, fontWeight: '600', marginTop: 2, maxWidth: 76 },
  botBadge: { position: 'absolute', bottom: -1, right: -1, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg, backgroundColor: C.cardHi },
  botTag: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: C.cardHi, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1, marginTop: 1 },
  botText: { color: C.dim, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  stage: { paddingTop: 4, gap: 12 },
  status: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, backgroundColor: C.cardHi, borderRadius: 999, paddingHorizontal: 12, height: 30, maxWidth: '100%' },
  statusText: { color: C.text, fontSize: 14, fontWeight: '800', flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  result: { gap: 10 },
  verdict: { alignItems: 'center', gap: 6, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 12 },
  small: { color: C.mute, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  cover: { alignItems: 'center', gap: 10, paddingVertical: 24 },
});
