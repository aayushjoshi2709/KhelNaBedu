import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text, TextInput } from '../text';
import { C, SEAT } from '../theme';
import { Btn, ui, Tap } from '../ui';
import { Rows, Scores, TimeBar, useCountdown, type GameProps } from './shared';

const center = { alignItems: 'center', justifyContent: 'center' } as const;

// ---- Quiz Rush ----

export function Quiz({ g, me, names, act }: GameProps) {
  const left = useCountdown(g.ends);
  const [pick, setPick] = useState(-1);
  useEffect(() => setPick(-1), [g.num]);
  const locked = g.over || g.reveal || me < 0 || g.answered[me];
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={me} />
      <Text style={ui.dim}>
        Question {g.num} of {g.total}
      </Text>
      {!g.reveal && <TimeBar left={left} total={12} />}
      <Text style={{ color: C.text, fontSize: 24, fontWeight: '700' }}>{g.q}</Text>
      {g.opts.map((opt: string, i: number) => {
        const chosen = g.reveal ? g.picks[me] === i : pick === i;
        const color = g.reveal ? (i === g.correct ? C.good : chosen ? C.bad : C.line) : chosen ? C.accent : C.line;
        return (
          <Tap
            key={i}
            disabled={locked}
            onPress={() => (setPick(i), act({ a: i }))}
            style={{ borderWidth: 2, borderColor: color, borderRadius: 10, padding: 12, backgroundColor: C.card }}>
            <Text style={{ color: C.text, fontSize: 16 }}>{opt}</Text>
          </Tap>
        );
      })}
      {!g.over && (
        <Text style={[ui.dim, { textAlign: 'center' }]}>
          {g.reveal ? 'Next question coming up…' : `${g.answered.filter(Boolean).length} of ${g.n} answered`}
        </Text>
      )}
    </View>
  );
}

// ---- Word Scramble ----

export function Scramble({ g, me, names, act, width }: GameProps) {
  const left = useCountdown(g.ends);
  const [guess, setGuess] = useState('');
  useEffect(() => setGuess(''), [g.round]);
  const send = () => guess.trim() && act({ w: guess });
  const letters: string[] = (g.reveal ? g.answer : g.letters).split('');
  // The whole word stays on one line, however long it is and narrow the phone.
  const tile = Math.min(38, Math.floor((width - 6 * (letters.length - 1)) / letters.length));
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={me} />
      <Text style={ui.dim}>
        Word {g.round} of {g.total}
      </Text>
      {!g.reveal && <TimeBar left={left} total={25} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginVertical: 8 }}>
        {letters.map((ch, i) => (
          <View key={i} style={[{ width: tile, height: 46, borderRadius: 8, backgroundColor: g.reveal ? C.good : C.accent }, center]}>
            <Text style={{ fontSize: tile < 34 ? 20 : 24, fontWeight: '900', color: '#1a1300' }}>{ch}</Text>
          </View>
        ))}
      </View>
      {g.reveal ? (
        <Text style={{ color: C.text, textAlign: 'center', fontSize: 16 }}>
          {g.lastWin < 0 ? 'Nobody got it' : g.lastWin === me ? 'You got it first!' : `${names[g.lastWin]} got it first`}
        </Text>
      ) : (
        me >= 0 && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={[ui.input, { flex: 1, minWidth: 0 }]} // without minWidth a web input will not narrow
              placeholder="Type the word"
              placeholderTextColor={C.dim}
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

const PRIZES: [string, string, number][] = [
  ['early5', 'Early five', 10],
  ['top', 'Top line', 15],
  ['middle', 'Middle line', 15],
  ['bottom', 'Bottom line', 15],
  ['full', 'Full house', 40],
];

export function Tambola({ g, me, names, act, width }: GameProps) {
  const ticket: number[] = g.tickets[me >= 0 ? me : 0];
  const cell = Math.min(width, 440) / 5;
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={me} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, justifyContent: 'center' }}>
        <View style={[{ width: 76, height: 76, borderRadius: 40, backgroundColor: C.accent }, center]}>
          <Text style={{ fontSize: 32, fontWeight: '900', color: '#1a1300' }}>{g.last || '–'}</Text>
        </View>
        <View>
          <Text style={ui.dim}>{g.called.length} of 90 called</Text>
          <Text style={{ color: C.text, fontSize: 16 }}>{g.called.slice(-7, -1).reverse().join('  ') || 'First number soon…'}</Text>
        </View>
      </View>
      <Text style={ui.dim}>{me >= 0 ? 'Your ticket' : `${names[0]}'s ticket`}</Text>
      <Rows
        cols={5}
        cells={ticket.map((n) => {
          const hit = g.called.includes(n);
          return (
            <View key={n} style={[{ width: cell, height: cell * 0.72, borderWidth: 1, borderColor: C.line, backgroundColor: hit ? C.good : C.card }, center]}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: hit ? '#04281e' : C.text }}>{n}</Text>
            </View>
          );
        })}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {PRIZES.map(([key, label, points]) => {
          const by: number = g.claims[key];
          return by >= 0 ? (
            <View key={key} style={{ borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: C.card, borderWidth: 1, borderColor: SEAT[by] }}>
              <Text style={{ color: C.dim, fontSize: 14 }}>
                {label}: {by === me ? 'you' : names[by]}
              </Text>
            </View>
          ) : (
            <Btn key={key} small kind="ghost" disabled={me < 0 || g.over} label={`${label} +${points}`} onPress={() => act({ claim: key })} />
          );
        })}
      </View>
    </View>
  );
}

// ---- Rock Paper Scissors ----

const HANDS = ['✊', '✋', '✌️'];

export function RPS({ g, me, names, act }: GameProps) {
  const picked = me >= 0 && g.picked[me];
  const result = g.msg === 'tie' ? 'Tie' : g.msg === `p${me}` ? 'You take the round' : g.msg ? `${names[g.msg === 'p0' ? 0 : 1]} takes the round` : '';
  return (
    <View style={{ gap: 16 }}>
      <Scores scores={g.scores} names={names} me={me} />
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
              disabled={me < 0 || picked || g.over}
              onPress={() => act({ m })}
              style={[{ width: 88, height: 88, borderRadius: 16, backgroundColor: C.card, borderWidth: 2, borderColor: C.line, opacity: picked ? 0.4 : 1 }, center]}>
              <Text style={{ fontSize: 44 }}>{hand}</Text>
            </Tap>
          ))}
        </View>
      )}
      <Text style={{ color: C.text, textAlign: 'center', fontSize: 16, minHeight: 20 }}>
        {g.reveal ? result : picked ? 'Waiting for the other player…' : me >= 0 ? 'Pick your move' : ''}
      </Text>
    </View>
  );
}
