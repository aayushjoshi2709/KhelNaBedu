import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text, TextInput } from '../text';
import { C, SEAT } from '../theme';
import { Btn, ui, Tap } from '../ui';
import { useLayout } from '../layout';
import { QUIZ_ANSWER_MS, TAMBOLA_PRIZES, WORD_ANSWER_MS } from '../rules';
import { Rows, Scores, TimeBar, useCountdown, type GameProps } from './shared';

const center = { alignItems: 'center', justifyContent: 'center' } as const;

// ---- Quiz Rush ----

export function Quiz({ g, me, names, act, hotSeat }: GameProps) {
  const left = useCountdown(g.ends);
  const [pick, setPick] = useState(-1);
  useEffect(() => setPick(-1), [g.num]);
  const locked = g.over || g.reveal || me < 0 || g.answered[me];
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={hotSeat ? -1 : me} />
      <Text style={ui.dim}>
        Question {g.num} of {g.total}
      </Text>
      {!g.reveal && <TimeBar left={left} total={QUIZ_ANSWER_MS / 1000} />}
      <Text style={{ color: C.text, fontSize: 24, fontWeight: '700' }}>{g.q}</Text>
      {g.opts.map((opt: string, i: number) => {
        const chosen = g.reveal ? g.picks[me] === i : pick === i;
        const color = g.reveal ? (i === g.correct ? C.good : chosen ? C.bad : C.line) : chosen ? C.violet : C.line;
        return (
          <Tap
            key={i}
            // The first tap counts: the server refuses a second, different one.
            disabled={locked || (pick >= 0 && pick !== i)}
            onPress={() => (setPick(i), act({ a: i }))}
            style={{ borderWidth: 1.5, borderColor: color, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: !g.reveal && chosen ? C.violetTint : C.card }}>
            <Text style={{ color: C.text, fontSize: 16 }}>{opt}</Text>
          </Tap>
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
  const left = useCountdown(g.ends);
  const [guess, setGuess] = useState('');
  useEffect(() => setGuess(''), [g.round]);
  const send = () => guess.trim() && act({ w: guess });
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginVertical: 8 }}>
        {letters.map((ch, i) => (
          <View key={i} style={[{ width: tile, height: 46, borderRadius: 8, backgroundColor: g.reveal ? C.good : C.accent }, center]}>
            <Text style={{ fontSize: tile < 34 ? 20 : 24, fontWeight: '900', color: '#1a1300' }}>{ch}</Text>
          </View>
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

export function Tambola({ g, me, names, act, width, hotSeat }: GameProps) {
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
        <View style={[{ width: 76, height: 76, borderRadius: 40, backgroundColor: C.accent }, center]}>
          <Text style={{ fontSize: 32, fontWeight: '900', color: '#1a1300' }}>{g.last || '–'}</Text>
        </View>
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
              cells={ticket.map((n) => {
                const hit = g.called.includes(n);
                return (
                  <View key={n} style={[{ width: cell, height: cell * (hotSeat ? 0.55 : 0.72), borderWidth: 1, borderColor: C.line, backgroundColor: hit ? C.good : C.card }, center]}>
                    <Text style={{ fontSize: 18, fontWeight: '800', color: hit ? '#04281e' : C.text }}>{n}</Text>
                  </View>
                );
              })}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {PRIZES.map(([key, label, brief, points]) => {
                const by: number = g.claims[key];
                if (by >= 0) {
                  // Taken: said once, under the first ticket.
                  return p !== seats[0] ? null : (
                    <View key={key} style={{ borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: C.card, borderWidth: 1, borderColor: SEAT[by % SEAT.length] }}>
                      <Text style={{ color: C.dim, fontSize: 14 }}>
                        {label}: {!hotSeat && by === me ? 'you' : names[by]}
                      </Text>
                    </View>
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

export function RPS({ g, me, names, act, hotSeat }: GameProps) {
  const picked = me >= 0 && g.picked[me];
  const [pick, setPick] = useState(-1); // the hand played here, kept marked while waiting
  useEffect(() => setPick(-1), [g.round]);
  const result = g.msg === 'tie' ? 'Tie' : g.msg === `p${me}` ? 'You take the round' : g.msg ? `${names[g.msg === 'p0' ? 0 : 1]} takes the round` : '';
  return (
    <View style={{ gap: 16 }}>
      <Scores scores={g.scores} names={names} me={hotSeat ? -1 : me} />
      <Text style={[ui.dim, { textAlign: 'center' }]}>Round {g.round} · first to 3</Text>
      {g.reveal ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }}>
          {[0, 1].map((p) => (
            <View key={p} style={{ alignItems: 'center', gap: 4 }}>
              <Text style={{ fontSize: 64 }}>{HANDS[g.moves[p]]}</Text>
              <Text style={{ color: SEAT[p], fontWeight: '700' }}>{p === me ? 'You' : names[p]}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
          {HANDS.map((hand, m) => (
            <Tap
              key={m}
              disabled={me < 0 || picked || g.over || (pick >= 0 && pick !== m)}
              onPress={() => (setPick(m), act({ m }))}
              style={[{ width: 88, height: 88, borderRadius: 16, backgroundColor: C.card, borderWidth: 2, borderColor: C.line }, picked && (pick === m ? { borderColor: C.violet, backgroundColor: C.violetTint } : { opacity: 0.4 }), center]}>
              <Text style={{ fontSize: 44 }}>{hand}</Text>
            </Tap>
          ))}
        </View>
      )}
      <Text style={{ color: C.text, textAlign: 'center', fontSize: 16, minHeight: 20 }}>
        {g.reveal ? result : picked ? 'Waiting for the other player…' : me >= 0 ? (hotSeat ? `${names[me]}, pick your move` : 'Pick your move') : ''}
      </Text>
    </View>
  );
}
