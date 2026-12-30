import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../text';
import { Icon, type IconName } from '../icons';
import { C, SEAT } from '../theme';
import { Btn, ui, Tap } from '../ui';
import { Enter, useRun } from '../fx/motion';
import { T } from '../fx/timing';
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

// A badge's fall onto its pick, with one small bounce.
const FALL = { inputRange: [0, 0.2, 0.32, 0.45, 0.58, 0.7, 1], outputRange: [-34, -27, -17, 0, -6, 0, 0] };

export function Vibe({ g, me, names, act }: GameProps) {
  const picked = me >= 0 && g.picked[me];
  // Which one was chosen here, so it stays marked until the other has chosen.
  const [pick, setPick] = useState(-1);
  useEffect(() => setPick(-1), [g.round]);
  // At the reveal the badges drop, landing on the sound, and a matching pair
  // then knock together.
  const drop = useRun(g.reveal && g.round, 420);
  return (
    <View style={{ gap: 16 }}>
      <Progress at={g.reveal ? g.round : g.round - 1} total={g.total} />
      {/* A new question comes down like a card put on the table; the first one
          comes down as the screen opens. */}
      <Enter k={g.round} mount={g.round === 1} dy={-28} turn={-4} ms={T.flip} style={{ gap: 16 }}>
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
                {who.map((p: number, j: number) => {
                  const side = g.same ? (j ? -1 : 1) : 0; // 1: its match is on the right
                  return (
                    <Animated.View
                      key={p}
                      style={[
                        s.who,
                        {
                          backgroundColor: SEAT[p % SEAT.length],
                          opacity: drop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
                          transform: [
                            { translateY: drop.interpolate(FALL) },
                            // Apart, into each other, and still.
                            { translateX: drop.interpolate({ inputRange: [0, 0.5, 0.66, 0.8, 0.9, 1], outputRange: [0, 0, -6, 3, -1, 0].map((x) => x * side) }) },
                          ],
                        },
                      ]}>
                      <Text style={s.whoText}>{names[p]?.[0]?.toUpperCase()}</Text>
                    </Animated.View>
                  );
                })}
              </View>
            </Tap>
          );
        })}
      </Enter>
      <Text style={[s.hint, g.reveal && g.same && { color: C.good }]}>
        {g.reveal
          ? g.same
            ? 'Same pick!'
            : 'Different picks. Ask why!'
          : picked
            ? 'Picked! Waiting for the other player…'
            : me >= 0
              ? 'Pick one. Your answer stays hidden until you both choose.'
              : ''}
      </Text>
      <Text style={s.tally}>Question {g.round} of {g.total} · Same picks: {g.matches}</Text>
    </View>
  );
}

// A card that turns face up as t goes from 0 to 1: it narrows to its edge
// showing its back, then widens showing its face. At rest only the face shows.
function TurnUp({ t, edge, icon, tint, children }: { t: Animated.Value; edge: string; icon: IconName; tint: string; children: ReactNode }) {
  // One side gives way to the other while the card is edge on.
  const side = (a: number, b: number) => t.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [a, a, b, b] });
  return (
    <Animated.View style={{ transform: [{ scaleX: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 1] }) }] }}>
      <Animated.View style={[s.cardFace, { borderColor: edge, opacity: side(0, 1) }]}>{children}</Animated.View>
      <Animated.View aria-hidden style={[StyleSheet.absoluteFill, s.cardBack, { opacity: side(1, 0) }]}>
        <Icon name={icon} size={56} color={tint} />
      </Animated.View>
    </Animated.View>
  );
}

export function Talk({ g, me, names, act }: GameProps) {
  const mine = g.turn === me;
  const levels = ['', 'Warm-up', 'Getting to know you', 'Real talk'];
  // Each new card is dealt off the deck: it slides in askew and face down, turns
  // over as the sound knocks, and comes to lie square.
  const dealt = useRun(g.round, T.flip * 1.5, { easing: Easing.out(Easing.quad), mount: g.round === 1 });
  const from = (v: number) => dealt.interpolate({ inputRange: [0, 1], outputRange: [v, 0] });
  const askew = dealt.interpolate({ inputRange: [0, 1], outputRange: ['7deg', '0deg'] });
  return (
    <View style={{ gap: 16 }}>
      <Progress at={g.round} total={g.total} />
      <View style={s.deck}>
        {/* The deck, its edges showing under the card on top. */}
        <View style={[s.cardBack, s.under, { top: 10, bottom: -10, left: 16, right: 16 }]} />
        <View style={[s.cardBack, s.under, { top: 5, bottom: -5, left: 8, right: 8 }]} />
        <Animated.View style={{ transform: [{ translateX: from(48) }, { translateY: from(16) }, { rotate: askew }] }}>
          <TurnUp t={dealt} edge={[C.line, C.info, C.violet, C.accent][g.level]} icon="forum" tint={C.violet}>
            <Text style={[ui.caption, { color: [C.mute, C.info, C.violet, C.accent][g.level] }]}>{levels[g.level]}</Text>
            <Text style={s.cardText}>{g.card}</Text>
            <Text style={ui.dim}>{mine ? 'You answer first, then they answer.' : `${names[g.turn]} answers first.`}</Text>
          </TurnUp>
        </Animated.View>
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
  const tint = g.kind === 'dare' ? C.accent : C.info;
  // At each new turn the bottle is spun, and slows to point down at the choices.
  const spun = useRun(g.round, 1000, { delay: 250, easing: Easing.out(Easing.quad), mount: g.round === 1 && g.phase === 'choose' });
  // The truth or dare that was chosen is turned face up.
  const turned = useRun(g.phase === 'do' && g.round, T.flip, { easing: Easing.inOut(Easing.quad) });
  // Done earns a stamp: it comes down hard, sits a moment and is gone.
  const done: number = g.done.reduce((a: number, b: number) => a + b, 0);
  const stamped = useRun(done, 900);
  return (
    <View style={{ gap: 16 }}>
      <Progress at={g.round - 1} total={g.total} />
      {/* The stamp is here, not on either screen below, so that a quick pick
          does not take it away half faded and leave it that way. */}
      <View style={s.roundLine}>
        <Text style={[ui.dim, { textAlign: 'center' }]}>
          Round {Math.ceil(g.round / g.n)} of {g.total / g.n}
        </Text>
        {done > 0 && (
          <Animated.View
            aria-hidden
            style={[
              s.stamp,
              {
                opacity: stamped.interpolate({ inputRange: [0, 0.06, 0.75, 1], outputRange: [0, 1, 1, 0] }),
                transform: [{ rotate: '-12deg' }, { scale: stamped.interpolate({ inputRange: [0, 0.09, 0.16, 1], outputRange: [2.2, 0.9, 1, 1] }) }],
              },
            ]}>
            <Icon name="check-decagram" size={48} color={C.good} />
          </Animated.View>
        )}
      </View>
      {g.phase === 'choose' ? (
        <>
          <Text style={s.question}>{mine ? 'Your turn. Truth or dare?' : `${who} is choosing…`}</Text>
          <View style={s.table}>
            <Animated.View aria-hidden style={[s.bottle, { transform: [{ rotate: spun.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '1260deg'] }) }] }]}>
              <Icon name="bottle-soda-classic" size={60} color={C.violet} />
            </Animated.View>
          </View>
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
          <TurnUp t={turned} edge={tint} icon={g.kind === 'dare' ? 'lightning-bolt' : 'comment-question'} tint={tint}>
            <Text style={[ui.caption, { color: tint }]}>
              {g.kind} for {who}
            </Text>
            <Text style={s.cardText}>{g.prompt}</Text>
          </TurnUp>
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
  cardBack: {
    backgroundColor: C.hi, borderRadius: 20, borderWidth: 1.5, borderColor: C.lineHi, alignItems: 'center', justifyContent: 'center',
    pointerEvents: 'none',
  },
  deck: { marginBottom: 10 }, // room for the cards under the top one
  under: { position: 'absolute' },
  roundLine: { zIndex: 1 }, // the stamp hangs over what comes below
  stamp: { position: 'absolute', right: 8, top: -10, pointerEvents: 'none' },
  table: { alignItems: 'center' },
  bottle: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  choice: {
    flex: 1, height: 120, borderRadius: 20, borderWidth: 2, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  choiceText: { color: C.text, fontSize: 18, fontWeight: '800' },
});
