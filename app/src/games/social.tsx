import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../text';
import { Icon } from '../icons';
import { C, SEAT } from '../theme';
import { Btn, ui, Tap } from '../ui';
import type { GameProps } from './shared';

// Games for getting to know someone. Nobody wins; the server marks them
// `coop` and the table shows a shared result.

// coopResult is that result, said at the top of the end card.
export function coopResult(id: string, g: any, me: number, names: string[]): { title: string; line: string } {
  if (id === 'vibe') {
    const pct = (g.matches / g.total) * 100;
    const two = me < 0 ? 'They' : 'You';
    return {
      title: `${g.matches} of ${g.total} the same`,
      line: pct >= 75 ? `${two} think alike.` : pct >= 50 ? 'Plenty in common.' : 'Opposites make good stories.',
    };
  }
  if (id === 'talk') return { title: 'That was fun', line: `${g.total} cards, one good conversation.` };
  if (id === 'tod') {
    const who = (p: number) => (p === me ? 'You' : names[p]);
    // A line each, or for a big table one wrapped line, so that the reward
    // below stays in view.
    const line =
      g.done.length > 4
        ? `Done: ${g.done.map((n: number, p: number) => `${who(p)} ${n}`).join(' · ')}`
        : g.done.map((n: number, p: number) => `${who(p)}: ${n} done`).join('\n');
    return { title: 'That was fun', line };
  }
  return { title: 'That was fun', line: '' };
}

function Progress({ at, total }: { at: number; total: number }) {
  return (
    <View style={s.progress}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[s.pip, i < at && { backgroundColor: C.accent }]} />
      ))}
    </View>
  );
}

export function Vibe({ g, me, names, act }: GameProps) {
  const picked = me >= 0 && g.picked[me];
  // Which one was chosen here, so it stays marked until the other has chosen.
  const [pick, setPick] = useState(-1);
  useEffect(() => setPick(-1), [g.round]);
  return (
    <View style={{ gap: 16 }}>
      <Progress at={g.reveal ? g.round : g.round - 1} total={g.total} />
      <Text style={s.question}>{g.q}</Text>
      {g.opts.map((opt: string, i: number) => {
        const who = g.reveal ? g.picks.map((v: number, p: number) => (v === i ? p : -1)).filter((p: number) => p >= 0) : [];
        return (
          <Tap
            key={i}
            // The first tap counts: the server refuses a second, different one.
            disabled={me < 0 || picked || g.reveal || (pick >= 0 && pick !== i)}
            onPress={() => (setPick(i), act({ pick: i }))}
            style={({ pressed }) => [
              s.option,
              g.reveal && who.length > 0 && { borderColor: g.same ? C.good : C.lineHi, backgroundColor: g.same ? C.goodTint : C.cardHi },
              !g.reveal && picked && (pick === i ? { borderColor: C.violet, backgroundColor: C.violetTint } : { opacity: 0.5 }),
              pressed && { backgroundColor: C.hi },
            ]}>
            <Text style={s.optionText}>{opt}</Text>
            <View style={s.dots}>
              {who.map((p: number) => (
                <View key={p} style={[s.who, { backgroundColor: SEAT[p % SEAT.length] }]}>
                  <Text style={s.whoText}>{names[p]?.[0]?.toUpperCase()}</Text>
                </View>
              ))}
            </View>
          </Tap>
        );
      })}
      <Text style={[s.hint, g.reveal && g.same && { color: C.good }]}>
        {g.reveal
          ? g.same
            ? 'Same pick!'
            : 'Different picks. Ask why!'
          : picked
            ? 'Locked in. Waiting for the other pick…'
            : me >= 0
              ? 'Pick one. Your answer stays hidden until you both choose.'
              : ''}
      </Text>
      <Text style={s.tally}>Question {g.round} of {g.total} · Matches so far: {g.matches}</Text>
    </View>
  );
}

export function Talk({ g, me, names, act }: GameProps) {
  const mine = g.turn === me;
  const levels = ['', 'Warm-up', 'Getting to know you', 'Real talk'];
  return (
    <View style={{ gap: 16 }}>
      <Progress at={g.round} total={g.total} />
      <View style={[s.cardFace, { borderColor: [C.line, C.info, C.violet, C.accent][g.level] }]}>
        <Text style={[ui.caption, { color: [C.mute, C.info, C.violet, C.accent][g.level] }]}>{levels[g.level]}</Text>
        <Text style={s.cardText}>{g.card}</Text>
        <Text style={ui.dim}>{mine ? 'You answer first, then ask it back.' : `${names[g.turn]} answers first.`}</Text>
      </View>
      {mine ? (
        <Btn big label={g.round >= g.total ? 'Finish' : 'Next card'} onPress={() => act({ next: true })} />
      ) : (
        <Text style={s.hint}>{me >= 0 ? `${names[g.turn]} turns the next card` : ''}</Text>
      )}
    </View>
  );
}

export function ToD({ g, me, names, act }: GameProps) {
  const mine = g.turn === me;
  const who = mine ? 'You' : names[g.turn];
  return (
    <View style={{ gap: 16 }}>
      <Progress at={g.round - 1} total={g.total} />
      <Text style={[ui.dim, { textAlign: 'center' }]}>
        Round {Math.ceil(g.round / g.n)} of {g.total / g.n}
      </Text>
      {g.phase === 'choose' ? (
        <>
          <Text style={s.question}>{mine ? 'Your turn. Truth or dare?' : `${who} is choosing…`}</Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Tap disabled={!mine} onPress={() => act({ pick: 'truth' })} style={({ pressed }) => [s.choice, { borderColor: C.info }, !mine && { opacity: 0.4 }, pressed && { backgroundColor: C.hi }]}>
              <Icon name="comment-question" size={38} color={C.info} />
              <Text style={s.choiceText}>Truth</Text>
            </Tap>
            <Tap disabled={!mine} onPress={() => act({ pick: 'dare' })} style={({ pressed }) => [s.choice, { borderColor: C.accent }, !mine && { opacity: 0.4 }, pressed && { backgroundColor: C.hi }]}>
              <Icon name="lightning-bolt" size={38} color={C.accent} />
              <Text style={s.choiceText}>Dare</Text>
            </Tap>
          </View>
        </>
      ) : (
        <>
          <View style={[s.cardFace, { borderColor: g.kind === 'dare' ? C.accent : C.info }]}>
            <Text style={[ui.caption, { color: g.kind === 'dare' ? C.accent : C.info }]}>
              {g.kind} for {who}
            </Text>
            <Text style={s.cardText}>{g.prompt}</Text>
          </View>
          {mine ? (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Btn big style={{ flex: 1 }} label="Done" onPress={() => act({ done: true })} />
              <Btn big kind="ghost" label="Skip" onPress={() => act({ skip: true })} />
            </View>
          ) : (
            <Text style={s.hint}>{me >= 0 ? `Over to ${who}` : ''}</Text>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 4, justifyContent: 'center' },
  pip: { flex: 1, maxWidth: 28, height: 4, borderRadius: 2, backgroundColor: C.line },
  question: { color: C.text, fontSize: 24, fontWeight: '800', textAlign: 'center', marginVertical: 6 },
  option: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 16, borderWidth: 1.5, borderColor: C.line,
    paddingHorizontal: 16, minHeight: 64,
  },
  optionText: { color: C.text, fontSize: 16, fontWeight: '700', flex: 1 },
  dots: { flexDirection: 'row', gap: 4 },
  who: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  whoText: { color: '#14162b', fontWeight: '900', fontSize: 14 },
  hint: { color: C.dim, textAlign: 'center', fontSize: 16, fontWeight: '600', minHeight: 20 },
  tally: { color: C.mute, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  cardFace: {
    backgroundColor: C.cardHi, borderRadius: 20, borderWidth: 1.5, padding: 20, gap: 12, minHeight: 190, justifyContent: 'center',
  },
  cardText: { color: C.text, fontSize: 24, fontWeight: '800', lineHeight: 28 },
  choice: {
    flex: 1, height: 120, borderRadius: 20, borderWidth: 2, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  choiceText: { color: C.text, fontSize: 18, fontWeight: '800' },
});
