import { StyleSheet, View } from 'react-native';
import { Icon, gameIcon } from './icons';
import { Text } from './text';
import { ART_LINE, ON_ART, ON_ART_DIM } from './theme';
import { IconTile, Tap } from './ui';

// A game in a two-column grid, icon first, on its cover colour.
export function GameTile({ id, name, meta, tint, width, disabled, onPress }: {
  id: string;
  name: string;
  meta: string;
  tint: string;
  width: number;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Tap
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${meta}`}
      style={({ pressed }) => [s.tile, { width, backgroundColor: tint }, pressed && { opacity: 0.8 }]}>
      <View style={s.mark} pointerEvents="none">
        <Icon name={gameIcon(id)} size={120} color="rgba(255,255,255,0.10)" />
      </View>
      <IconTile solid icon={gameIcon(id)} tint={tint} size={64} />
      <Text style={s.name} numberOfLines={1}>
        {name}
      </Text>
      <Text style={s.meta}>{meta}</Text>
    </Tap>
  );
}

const s = StyleSheet.create({
  tile: {
    borderRadius: 18, paddingVertical: 16, paddingHorizontal: 4, gap: 4, alignItems: 'center', borderWidth: 1,
    borderColor: ART_LINE, overflow: 'hidden',
  },
  mark: { position: 'absolute', right: -24, bottom: -28 },
  name: { color: ON_ART, fontSize: 16, fontWeight: '800', textAlign: 'center', marginTop: 6 },
  meta: { color: ON_ART_DIM, fontSize: 14, fontWeight: '700' },
});
