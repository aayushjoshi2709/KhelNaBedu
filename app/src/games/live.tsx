import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Enter, Flip, Pop, Shake, useRun } from '../fx/motion';
import { sfx } from '../fx/sound';
import { T } from '../fx/timing';
import { Icon } from '../icons';
import { Text, TextInput } from '../text';
import { C, SEAT } from '../theme';
import { Btn, ui, Tap, useReducedMotion } from '../ui';
import { useLayout } from '../layout';
import { QUIZ_ANSWER_MS, TAMBOLA_PRIZES, WORD_ANSWER_MS } from '../rules';
import { Rows, Scores, TimeBar, useCountdown, type GameProps } from './shared';

const center = { alignItems: 'center', justifyContent: 'center' } as const;

// False as something comes up, true from then on: what is there when it is
// first seen lies still, and only what turns up afterwards moves in.
function useSeen() {
  const seen = useRef(false);
  useEffect(() => {
    seen.current = true;
  }, []);
  return seen.current;
}

// A tick a second as the clock runs out on someone still to answer. Time sets
// it off, not a move, so it is not with the other sounds (fx/cues).
function useLastSeconds(left: number, waiting: boolean) {
  const second = waiting && left <= 3 ? Math.ceil(left) : 0;
  useEffect(() => {
    if (second) sfx('tick');
  }, [second]);
}

// ---- Quiz Rush ----

// A little swell as an answer turns out to be the right one.
function Swell({ on, children }: { on: boolean; children: ReactNode }) {
  const t = useRun(on, 360);
  const scale = t.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.05, 1] });
  return <Animated.View style={{ transform: [{ scale: on ? scale : 1 }] }}>{children}</Animated.View>;
}

export function Quiz({ g, me, names, act, hotSeat }: GameProps) {
  const left = useCountdown(g.ends, g.heldAt);
  const [pick, setPick] = useState(-1);
  useEffect(() => setPick(-1), [g.num]);
  const locked = g.over || g.reveal || me < 0 || g.answered[me];
  useLastSeconds(left, !locked && pick < 0 && !g.heldAt);
  const seen = useSeen();
  // A new question is dealt in. With one phone the screen comes up because the
  // first was just asked for (hotSeat), so that one is dealt too.
  const deal = `${g.num} ${g.q}`;
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={hotSeat ? -1 : me} />
      <Text style={ui.dim}>
        Question {g.num} of {g.total}
      </Text>
      {!g.reveal && <TimeBar left={left} total={QUIZ_ANSWER_MS / 1000} />}
      <Enter k={deal} mount={hotSeat} dx={-40}>
        <Text style={{ color: C.text, fontSize: 24, fontWeight: '700' }}>{g.q}</Text>
      </Enter>
      {g.opts.map((opt: string, i: number) => {
        const chosen = g.reveal ? g.picks[me] === i : pick === i;
        const color = g.reveal ? (i === g.correct ? C.good : chosen ? C.bad : C.line) : chosen ? C.violet : C.line;
        const mark = !g.reveal ? '' : i === g.correct ? 'check-circle' : chosen ? 'close-circle' : '';
        return (
          <Enter key={i} k={deal} mount={hotSeat} delay={(i + 1) * 70} dx={-40} turn={-3}>
            <Shake k={deal} on={mark === 'close-circle'}>
              <Swell on={mark === 'check-circle'}>
                <Tap
                  // The first tap counts: the server refuses a second, different one.
                  disabled={locked || (pick >= 0 && pick !== i)}
                  onPress={() => (setPick(i), act({ a: i }))}
                  accessibilityLabel={mark ? `${opt}, ${mark === 'check-circle' ? 'right' : 'wrong'} answer` : undefined}
                  style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: color, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: !g.reveal && chosen ? C.violetTint : C.card }}>
                  <Text style={{ flex: 1, color: C.text, fontSize: 16 }}>{opt}</Text>
                  {/* Its room is always kept, so no answer rewraps as it is marked. */}
                  <View style={{ width: 20, marginLeft: 8 }}>
                    {!!mark && (
                      <Pop k={mark} mount={seen}>
                        <Icon name={mark} size={20} color={mark === 'check-circle' ? C.good : C.bad} />
                      </Pop>
                    )}
                  </View>
                </Tap>
              </Swell>
            </Shake>
          </Enter>
        );
      })}
      {!g.over && !(hotSeat && g.reveal) && (
        <Text style={[ui.dim, { textAlign: 'center' }]}>
          {g.reveal
            ? g.num >= g.total ? 'That was the last one. Final scores next…' : 'Next question coming up…'
            : hotSeat
              ? `${names[me]}, pick an answer`
              : `${g.answered.filter(Boolean).length} of ${g.n} answered`}
        </Text>
      )}
    </View>
  );
}

// ---- Word Scramble ----

export function Scramble({ g, me, names, act, width, hotSeat }: GameProps) {
  const left = useCountdown(g.ends, g.heldAt);
  const [guess, setGuess] = useState('');
  useEffect(() => setGuess(''), [g.round]);
  const send = () => guess.trim() && act({ w: guess });
  useLastSeconds(left, !g.over && !g.reveal && me >= 0 && !g.heldAt);
  const seen = useSeen();
  const deal = `${g.round} ${g.letters}`; // another for each word
  const letters: string[] = (g.reveal ? g.answer : g.letters).split('');
  // The whole word stays on one line, however long it is and narrow the phone.
  const tile = Math.min(38, Math.floor((width - 6 * (letters.length - 1)) / letters.length));
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={hotSeat ? -1 : me} />
      <Text style={ui.dim}>
        Word {g.round} of {g.total}
      </Text>
      {!g.reveal && <TimeBar left={left} total={WORD_ANSWER_MS / 1000} />}
      <View key={deal} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginVertical: 8 }}>
        {letters.map((ch, i) => (
          // Tipped out onto the table, one after another, as the clatter is heard.
          <Enter key={i} k={deal} mount={seen || hotSeat} delay={(i * 300) / (letters.length - 1)} ms={180} dy={-24} turn={i % 2 ? 35 : -35}>
            {/* The "!" turns over a tile whose letter stays the same, too. */}
            <Flip value={g.reveal ? `${ch}!` : ch} delay={i * 80}>
              {(face) => (
                <View style={[{ width: tile, height: 46, borderRadius: 8, backgroundColor: face.length > 1 ? C.good : C.accent }, center]}>
                  <Text style={{ fontSize: tile < 34 ? 20 : 24, fontWeight: '900', color: '#1a1300' }}>{face[0]}</Text>
                </View>
              )}
            </Flip>
          </Enter>
        ))}
      </View>
      {g.reveal ? (
        <Text style={{ color: C.text, textAlign: 'center', fontSize: 16 }}>
          {g.lastWin < 0 ? 'Nobody got it' : hotSeat ? `${names[g.lastWin]} got it!` : g.lastWin === me ? 'You got it first!' : `${names[g.lastWin]} got it first`}
        </Text>
      ) : (
        me >= 0 && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={[ui.input, { flex: 1, minWidth: 0, height: 48 }]} // without minWidth a web input will not narrow
              placeholder="Type the word"
              placeholderTextColor={C.mute}
              autoCapitalize="characters"
              autoCorrect={false}
              value={guess}
              onChangeText={setGuess}
              onSubmitEditing={send}
            />
            <Btn label="Guess" onPress={send} />
          </View>
        )
      )}
    </View>
  );
}

// ---- Tambola ----

// The prize, its name, and its name where five buttons must fit a small phone.
const PRIZES: [string, string, string, number][] = [
  ['early5', 'Early five', 'Early 5', TAMBOLA_PRIZES.early5],
  ['top', 'Top line', 'Top', TAMBOLA_PRIZES.top],
  ['middle', 'Middle line', 'Middle', TAMBOLA_PRIZES.middle],
  ['bottom', 'Bottom line', 'Bottom', TAMBOLA_PRIZES.bottom],
  ['full', 'Full house', 'Full', TAMBOLA_PRIZES.full],
];

const DAB = 500; // ms a stamp takes; it lands at 380, as it is heard (fx/cues)

const figure = { fontSize: 18, fontWeight: '800' } as const; // a ticket's numbers

// The stamp on a called number. play: it was called just now, so the stamp
// comes down on it. It covers the plain number, which is all that is read out.
function Dab({ n, play }: { n: number; play: boolean }) {
  const t = useRun(null, DAB, { mount: play });
  const at = (ms: number) => ms / DAB;
  return (
    <Animated.View
      aria-hidden
      style={[
        StyleSheet.absoluteFill,
        center,
        {
          backgroundColor: C.good,
          opacity: t.interpolate({ inputRange: [0, at(260), at(300), 1], outputRange: [0, 0, 1, 1] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, at(260), at(380), at(440), 1], outputRange: [1.7, 1.7, 0.9, 1.06, 1] }) }],
        },
      ]}>
      <Text style={[figure, { color: '#04281e' }]}>{n}</Text>
    </Animated.View>
  );
}

// A number on a ticket.
function Square({ n, hit, style }: { n: number; hit: boolean; style: StyleProp<ViewStyle> }) {
  const seen = useSeen();
  return (
    <View style={[{ borderWidth: 1, borderColor: C.line, backgroundColor: C.card }, center, style]}>
      <Text style={[figure, { color: C.text }]}>{n}</Text>
      {hit && <Dab n={n} play={seen} />}
    </View>
  );
}

export function Tambola({ g, me, names, act, width, hotSeat }: GameProps) {
  const seen = useSeen();
  const roll = g.last ? width / 2 : 0; // how far the new ball rolls; none at the start
  const cell = Math.min(width, 440) / 5;
  const short = useLayout().height < 700;
  // Your own ticket; with one phone passed round, everyone's.
  const seats: number[] = hotSeat ? g.tickets.map((_: number[], p: number) => p) : [me >= 0 ? me : 0];
  // How far a ticket is towards each prize, counted as the rules check it.
  const progress = (ticket: number[]): Record<string, [number, number]> => {
    const called = (from: number, to: number) => ticket.slice(from, to).filter((n) => g.called.includes(n)).length;
    return {
      early5: [Math.min(called(0, 15), 5), 5],
      top: [called(0, 5), 5],
      middle: [called(5, 10), 5],
      bottom: [called(10, 15), 5],
      full: [called(0, 15), 15],
    };
  };
  // The first prize that can be claimed now is the screen's one main button.
  let ready = '';
  if ((me >= 0 || hotSeat) && !g.over) {
    for (const p of seats) {
      const have = progress(g.tickets[p]);
      const key = PRIZES.find(([k]) => !(g.claims[k] >= 0) && have[k][0] === have[k][1])?.[0];
      if (key) {
        ready = `${p} ${key}`;
        break;
      }
    }
  }
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={hotSeat ? -1 : me} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, justifyContent: 'center' }}>
        {/* Each number's ball rolls in from the side, turning as far as one its size would. */}
        <Enter k={g.called.length} ms={380} dx={-roll} turn={-1.5 * roll}>
          <View style={[{ width: 76, height: 76, borderRadius: 40, backgroundColor: C.accent }, center]}>
            <Text style={{ fontSize: 32, fontWeight: '900', color: '#1a1300' }}>{g.last || '–'}</Text>
          </View>
        </Enter>
        <View>
          <Text style={ui.dim}>{g.called.length} of 90 called</Text>
          <Text style={{ color: C.text, fontSize: 16 }}>{g.called.length ? g.called.slice(-7, -1).reverse().join('  ') || ' ' : 'First number soon…'}</Text>
        </View>
      </View>
      {seats.map((p) => {
        const ticket: number[] = g.tickets[p];
        const have = progress(ticket);
        return (
          <View key={p} style={{ gap: 12 }}>
            <Text style={[ui.dim, hotSeat && { color: SEAT[p % SEAT.length] }]}>
              {hotSeat || me < 0 ? `${names[p]}'s ticket` : 'Your ticket'}
            </Text>
            <Rows
              cols={5}
              cells={ticket.map((n) => (
                <Square
                  key={n}
                  n={n}
                  hit={g.called.includes(n)}
                  // The newest stamp comes down over the squares around it.
                  style={[{ width: cell, height: cell * (hotSeat ? 0.55 : 0.72) }, n === g.last && { zIndex: 1 }]}
                />
              ))}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {PRIZES.map(([key, label, brief, points]) => {
                const by: number = g.claims[key];
                if (by >= 0) {
                  // Taken: said once, under the first ticket.
                  return p !== seats[0] ? null : (
                    <Pop key={key} k={by} mount={seen}>
                      <View style={{ borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: C.card, borderWidth: 1, borderColor: SEAT[by % SEAT.length] }}>
                        <Text style={{ color: C.dim, fontSize: 14 }}>
                          {label}: {!hotSeat && by === me ? 'you' : names[by]}
                        </Text>
                      </View>
                    </Pop>
                  );
                }
                const mine = hotSeat || me >= 0;
                return (
                  <Btn
                    key={key}
                    small
                    kind={`${p} ${key}` === ready ? undefined : 'ghost'}
                    disabled={!mine || g.over}
                    label={!mine ? `${label} +${points}` : short ? `${brief} ${have[key][0]}/${have[key][1]}` : `${label} ${have[key][0]}/${have[key][1]} · +${points}`}
                    say={hotSeat ? `${names[p]}: ${label} ${have[key][0]} of ${have[key][1]}` : undefined}
                    onPress={() => act(hotSeat ? { claim: key, seat: p } : { claim: key })}
                  />
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ---- Rock Paper Scissors ----

const HANDS = ['✊', '✋', '✌️'];
const SPRING = 260; // ms for a fist to spring open, after T.hands of shaking
const said = { color: C.text, textAlign: 'center', fontSize: 16, minHeight: 20 } as const;

// value, but a change to it shows only ms later; with ms 0, at once.
function useDelayed(value: string, ms: number) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setShown(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return ms ? shown : value;
}

type ShowdownProps = { moves: number[]; names: string[]; me: number; result: string; play: boolean };

// The two hands of a reveal. play: it happened as we watched, so each fist is
// pumped three times, as the shakes are heard (fx/cues), and springs open into
// the hand played. Only then is it said who took the round.
function Showdown({ moves, names, me, result, play }: ShowdownProps) {
  const t = useRun(null, T.hands + SPRING, { mount: play });
  const at = (ms: number) => ms / (T.hands + SPRING);
  // One value while the fists shake, another once they are open.
  const opens = (before: number, after: number) =>
    t.interpolate({ inputRange: [0, at(T.hands), at(T.hands + 1), 1], outputRange: [before, before, after, after] });
  // Down fast as each shake is heard, and up again.
  const beat = T.hands / 3;
  const pumps = [0, 80, beat, beat + 80, 2 * beat, 2 * beat + 80, T.hands, T.hands + SPRING].map(at);
  const lift = t.interpolate({ inputRange: pumps, outputRange: [-16, 8, -16, 8, -16, 8, 0, 0] });
  const tilt = (side: number) =>
    t.interpolate({ inputRange: pumps, outputRange: [-14, 6, -14, 6, -14, 6, 0, 0].map((deg) => `${deg * side}deg`) });
  const spring = t.interpolate({ inputRange: [0, at(T.hands), at(T.hands + 120), 1], outputRange: [0.6, 0.6, 1.3, 1] });
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }}>
        {[0, 1].map((p) => (
          <View key={p} style={{ alignItems: 'center', gap: 4 }}>
            <View>
              <Animated.View style={{ opacity: opens(0, 1), transform: [{ scale: spring }] }}>
                <Text style={{ fontSize: 64 }}>{HANDS[moves[p]]}</Text>
              </Animated.View>
              {/* Each leans back as it rises and into the other as it falls. */}
              <Animated.View
                aria-hidden
                style={[StyleSheet.absoluteFill, center, { opacity: opens(1, 0), transform: [{ translateY: lift }, { rotate: tilt(p ? -1 : 1) }] }]}>
                <Text style={{ fontSize: 64 }}>{HANDS[0]}</Text>
              </Animated.View>
            </View>
            <Text style={{ color: SEAT[p], fontWeight: '700' }}>{p === me ? 'You' : names[p]}</Text>
          </View>
        ))}
      </View>
      <Animated.View style={{ opacity: opens(0, 1) }}>
        <Text style={said}>{result}</Text>
      </Animated.View>
    </>
  );
}

export function RPS({ g, me, names, act, hotSeat }: GameProps) {
  const picked = me >= 0 && g.picked[me];
  const [pick, setPick] = useState(-1); // the hand played here, kept marked while waiting
  useEffect(() => setPick(-1), [g.round]);
  const result = g.msg === 'tie' ? 'Tie' : g.msg === `p${me}` ? 'You take the round' : g.msg ? `${names[g.msg === 'p0' ? 0 : 1]} takes the round` : '';
  const seen = useSeen();
  const calm = useReducedMotion();
  // The score waits as the words do, or it would tell who won too soon.
  const scores = useDelayed(g.scores.join(), g.reveal && !calm ? T.hands : 0).split(',').map(Number);
  return (
    <View style={{ gap: 16 }}>
      <Scores scores={scores} names={names} me={hotSeat ? -1 : me} />
      <Text style={[ui.dim, { textAlign: 'center' }]}>Round {g.round} · first to 3</Text>
      {g.reveal ? (
        <Showdown moves={g.moves} names={names} me={me} result={result} play={seen && !calm} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
            {HANDS.map((hand, m) => (
              <Tap
                key={m}
                accessibilityRole="button"
                accessibilityLabel={['Rock', 'Paper', 'Scissors'][m]}
                disabled={me < 0 || picked || g.over || (pick >= 0 && pick !== m)}
                onPress={() => (setPick(m), act({ m }))}
                style={[{ width: 88, height: 88, borderRadius: 16, backgroundColor: C.card, borderWidth: 2, borderColor: C.line }, picked && (pick === m ? { borderColor: C.violet, backgroundColor: C.violetTint } : { opacity: 0.4 }), center]}>
                <Text style={{ fontSize: 44 }}>{hand}</Text>
              </Tap>
            ))}
          </View>
          <Text style={said}>
            {picked ? 'Waiting for the other player…' : me >= 0 ? (hotSeat ? `${names[me]}, pick your move` : 'Pick your move') : ''}
          </Text>
        </>
      )}
    </View>
  );
}
