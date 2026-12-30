import { StyleSheet } from 'react-native';
import { Icon } from '../icons';
import { C } from '../theme';
import { Tap } from '../ui';
import { setSoundOff, useSoundOff } from './mute';
import { quiet } from './sound';

// The speaker at a table's top: the games' sounds on or off, on this device.
export function SoundToggle() {
  const off = useSoundOff();
  return (
    <Tap
      style={({ pressed }) => [s.button, pressed && { backgroundColor: C.hi }]}
      onPress={() => {
        if (!off) quiet(); // also what is already lined up to be heard
        setSoundOff(!off);
      }}
      hitSlop={4}
      role="switch"
      aria-checked={!off}
      accessibilityLabel="Game sounds">
      <Icon name={off ? 'volume-off' : 'volume-high'} size={20} color={off ? C.mute : C.text} />
    </Tap>
  );
}

const s = StyleSheet.create({
  button: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
});
