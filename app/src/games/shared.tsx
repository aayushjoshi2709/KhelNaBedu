import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../text';
import { C, SEAT } from '../theme';

// Every game screen gets the server's public state `g`, the viewer's player
// index (`me`, -1 when watching), player names by index, and `act` to send a
// move. Screens never decide outcomes; they only draw `g`.
export type GameProps = {
  g: any;
  me: number;
  names: string[];
  act: (data: object) => void;
  width: number;
};

export function Scores({ scores, names, me }: { scores: number[]; names: string[]; me: number }) {
  return (
    <View style={s.scores}>
      {scores.map((v, i) => (
        <View key={i} style={[s.chip, { borderColor: SEAT[i % SEAT.length] }]}>
          <Text style={s.chipName} numberOfLines={1}>
            {i === me ? 'You' : names[i]}
          </Text>
          <Text style={s.chipScore}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

// Seconds left until a server deadline (unix ms), refreshed a few times a second.
export function useCountdown(ends: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, (ends - now) / 1000);
}

export function TimeBar({ left, total }: { left: number; total: number }) {
  return (
    <View style={s.barBack}>
      <View style={[s.barFill, { width: `${Math.min(100, (left / total) * 100)}%` }, left < 4 && { backgroundColor: C.bad }]} />
    </View>
  );
}

export function statusLine(g: any, me: number, names: string[]): string {
  if (g.over) {
    if (!g.winners.length) return "It's a draw";
    if (g.winners.includes(me)) return g.winners.length > 1 ? 'You tied for first!' : 'You won!';
    return `${g.winners.map((w: number) => names[w]).join(' & ')} won`;
  }
  if (g.turn < 0) return '';
  return g.turn === me ? 'Your turn' : `${names[g.turn]}'s turn`;
}

const s = StyleSheet.create({
  scores: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  chip: {
    flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1.5, borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 4, backgroundColor: C.card, maxWidth: 150,
  },
  chipName: { color: C.text, fontSize: 14, flexShrink: 1 },
  chipScore: { color: C.accent, fontWeight: '800', fontSize: 16 },
  barBack: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  barFill: { height: 6, backgroundColor: C.accent },
});
