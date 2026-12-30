import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '../icons';
import { Text } from '../text';
import { C, SEAT, SEAT_MARK } from '../theme';

// Every game screen gets the server's public state `g`, the viewer's player
// index (`me`, -1 when watching), player names by index, and `act` to send a
// move. Screens never decide outcomes; they only draw `g`.
export type GameProps = {
  g: any;
  me: number;
  names: string[];
  act: (data: object) => void;
  width: number;
  // One phone passed round: everyone is named and nobody is "You", and `me` is
  // whoever's go it is.
  hotSeat?: boolean;
  // Told while something on the board is held and drawn out with a finger, so
  // that the page around the board can be kept still.
  onHold?: (held: boolean) => void;
};

// The seats boards with fixed piece colours use (Ludo sends its own in the state).
export const BOARD_COLOURS: Record<string, number[]> = { connect4: [0, 2], tictactoe: [0, 3] };

// A board's cells, `cols` to a row. One long wrapping row instead breaks on many
// phones: cells of width / cols can add up to a hair more than the width, and the
// last cell of every row drops to the next one.
export function Rows({ cols, cells }: { cols: number; cells: ReactNode[] }) {
  return (
    <View style={{ alignSelf: 'center' }}>
      {Array.from({ length: Math.ceil(cells.length / cols) }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * cols, (r + 1) * cols)}
        </View>
      ))}
    </View>
  );
}

// marks: something to show before each name, such as the colour they play.
export function Scores({ scores, names, me, marks }: { scores: number[]; names: string[]; me: number; marks?: ReactNode[] }) {
  return (
    <View style={s.scores}>
      {scores.map((v, i) => (
        <View key={i} style={[s.chip, { borderColor: SEAT[i % SEAT.length] }]}>
          {marks?.[i]}
          <Text style={s.chipName} numberOfLines={1}>
            {i === me ? 'You' : names[i]}
          </Text>
          <Text style={s.chipScore}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

// Whose piece is which, on boards where everyone's pieces look alike apart
// from colour and shape. seats holds each player's colour number.
export function SeatKey({ seats, names, me }: { seats: number[]; names: string[]; me: number }) {
  return (
    <View style={s.scores}>
      {seats.map((seat, p) => (
        <View key={p} style={[s.chip, { borderColor: SEAT[seat % SEAT.length] }]}>
          <Icon name={SEAT_MARK[seat % SEAT_MARK.length]} size={14} color={SEAT[seat % SEAT.length]} />
          <Text style={s.chipName} numberOfLines={1}>
            {p === me ? 'You' : names[p]}
          </Text>
        </View>
      ))}
    </View>
  );
}

// Seconds left until a deadline (unix ms), refreshed a few times a second.
// heldAt is when the clock was stopped, for an offline game that is paused.
export function useCountdown(ends: number, heldAt?: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, (ends - (heldAt ?? now)) / 1000);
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
    if (!g.winners.length) return g.scores?.every((s: number) => !s) ? 'No points this time' : "It's a draw";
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
