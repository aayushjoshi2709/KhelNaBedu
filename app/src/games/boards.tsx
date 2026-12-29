import { Tap } from '../ui';
import { View } from 'react-native';
import { Text } from '../text';
import { ART, C, SEAT } from '../theme';
import { Scores, type GameProps } from './shared';

const center = { alignItems: 'center', justifyContent: 'center' } as const;

export function TicTacToe({ g, me, act, width }: GameProps) {
  const size = Math.min(width, 520);
  const cell = size / 3;
  const mine = !g.over && g.turn === me;
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center' }}>
      {g.board.map((v: number, i: number) => (
        <Tap
          key={i}
          disabled={!mine || v !== 0}
          onPress={() => act({ i })}
          style={[
            { width: cell, height: cell, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
            center,
            // The row that won is filled, so that it is seen at a glance.
            g.line.includes(i) && { backgroundColor: ART[0] },
          ]}>
          <Text style={{ fontSize: cell * 0.55, fontWeight: '900', color: g.line.includes(i) ? '#fff' : v === 1 ? SEAT[0] : SEAT[3] }}>
            {v === 1 ? '✕' : v === 2 ? '◯' : ''}
          </Text>
        </Tap>
      ))}
    </View>
  );
}

export function Connect4({ g, me, act, width }: GameProps) {
  const size = Math.min(width, 520);
  const cell = size / 7;
  const mine = !g.over && g.turn === me;
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'center', backgroundColor: '#22357a', borderRadius: 10, overflow: 'hidden' }}>
      {[0, 1, 2, 3, 4, 5, 6].map((c) => (
        <Tap key={c} disabled={!mine || g.board[c] !== 0} onPress={() => act({ c })}>
          {[0, 1, 2, 3, 4, 5].map((r) => {
            const v = g.board[r * 7 + c];
            // Once a row wins, its discs are ringed and the others step back.
            const won = !!g.line?.includes(r * 7 + c);
            return (
              <View key={r} style={[{ width: cell, height: cell }, center]}>
                <View
                  style={{
                    width: cell * 0.8, height: cell * 0.8, borderRadius: cell,
                    backgroundColor: v === 1 ? SEAT[0] : v === 2 ? SEAT[2] : C.bg,
                    borderWidth: won || (!g.line?.length && g.last === r * 7 + c) ? 3 : 0, borderColor: '#fff',
                    opacity: g.line?.length && v && !won ? 0.35 : 1,
                  }}
                />
              </View>
            );
          })}
        </Tap>
      ))}
    </View>
  );
}

export function Reversi({ g, me, names, act, width }: GameProps) {
  const size = Math.min(width, 520);
  const cell = size / 8;
  const mine = !g.over && g.turn === me;
  return (
    <View style={{ gap: 12 }}>
      <Scores
        scores={g.score}
        names={names}
        me={-1}
        marks={['#15161c', '#f4f4f4'].map((c, i) => (
          <View key={c} accessibilityLabel={i ? 'White' : 'Black'} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c, borderWidth: 1, borderColor: C.dim }} />
        ))}
      />
      <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center' }}>
        {g.board.map((v: number, i: number) => {
          const ok = mine && g.valid.includes(i);
          return (
            <Tap
              key={i}
              disabled={!ok}
              onPress={() => act({ i })}
              style={[{ width: cell, height: cell, backgroundColor: '#1b7f5a', borderWidth: 0.5, borderColor: '#0d4a33' }, center]}>
              {v > 0 && (
                <View style={{ width: cell * 0.78, height: cell * 0.78, borderRadius: cell, backgroundColor: v === 1 ? '#15161c' : '#f4f4f4' }} />
              )}
              {ok && <View style={{ width: cell * 0.25, height: cell * 0.25, borderRadius: cell, backgroundColor: C.accent }} />}
            </Tap>
          );
        })}
      </View>
      {!!g.msg && <Text style={{ color: C.dim, textAlign: 'center' }}>{g.msg}</Text>}
    </View>
  );
}

export function Dots({ g, me, names, act, width }: GameProps) {
  const N = 4;
  const dot = 12;
  const cell = (Math.min(width, 520) - dot * (N + 1)) / N;
  const mine = !g.over && g.turn === me;
  const line = (kind: 'h' | 'v', i: number) => {
    const owner = (kind === 'h' ? g.h : g.v)[i];
    return (
      <Tap
        key={`${kind}${i}`}
        hitSlop={8}
        disabled={!mine || owner !== 0}
        onPress={() => act({ k: kind, i })}
        style={{
          width: kind === 'h' ? cell : dot, height: kind === 'h' ? dot : cell, borderRadius: 4,
          backgroundColor: owner ? SEAT[owner - 1] : mine ? C.line : C.card,
        }}
      />
    );
  };
  const dotView = (k: string) => <View key={k} style={{ width: dot, height: dot, borderRadius: dot, backgroundColor: C.text }} />;
  const rows = [];
  for (let r = 0; r <= N; r++) {
    const top = [];
    for (let c = 0; c < N; c++) top.push(dotView(`d${r}${c}`), line('h', r * N + c));
    top.push(dotView(`d${r}e`));
    rows.push(<View key={`h${r}`} style={{ flexDirection: 'row' }}>{top}</View>);
    if (r === N) break;
    const mid = [];
    for (let c = 0; c < N; c++) {
      const owner = g.boxes[r * N + c];
      mid.push(
        line('v', r * (N + 1) + c),
        <View key={`b${r}${c}`} style={[{ width: cell, height: cell, backgroundColor: owner ? SEAT[owner - 1] + '55' : 'transparent' }, center]}>
          {!!owner && <Text style={{ color: C.text, fontWeight: '800' }}>{names[owner - 1]?.[0]?.toUpperCase()}</Text>}
        </View>,
      );
    }
    mid.push(line('v', r * (N + 1) + N));
    rows.push(<View key={`v${r}`} style={{ flexDirection: 'row' }}>{mid}</View>);
  }
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={me} />
      <View style={{ alignSelf: 'center' }}>{rows}</View>
    </View>
  );
}

const FACES = ['🥭', '🏏', '🐯', '🦚', '🚂', '🪔', '🍛', '🎬'];

export function Memory({ g, me, names, act, width }: GameProps) {
  const size = Math.min(width, 520);
  const cell = size / 4;
  const mine = !g.over && g.turn === me;
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={me} />
      <View style={{ width: size, flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center' }}>
        {g.show.map((v: number, i: number) => (
          <Tap key={i} disabled={!mine || v !== -1} onPress={() => act({ i })} style={{ width: cell, height: cell, padding: 4 }}>
            <View style={[{ flex: 1, borderRadius: 10, backgroundColor: v === -1 ? C.cardHi : C.card, borderWidth: 1, borderColor: C.line }, center]}>
              <Text style={{ fontSize: cell * 0.45, color: C.dim }}>{v === -1 ? '?' : FACES[v]}</Text>
            </View>
          </Tap>
        ))}
      </View>
    </View>
  );
}
