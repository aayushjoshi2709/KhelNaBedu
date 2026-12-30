import { LEVELS, setLevel, useLevel, usePickedLevel } from '../level';
import type { Level } from '../rules';
import { Text } from '../text';
import { Btn, Sheet, SheetClose, ui } from '../ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (level: Level) => void;
  disabled?: boolean; // nothing can be started just now: the connection is gone
};

// How well the computer is to play, asked in a sheet of its own as a game
// against it starts. The last choice on this device is the main button.
export function LevelSheet({ visible, onClose, onPick, disabled }: Props) {
  const last = useLevel();
  const picked = usePickedLevel();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={ui.h1}>Computer level</Text>
      {LEVELS.map(([level, label]) => (
        <Btn
          key={level}
          big
          disabled={disabled}
          kind={level === last ? 'primary' : 'ghost'}
          label={label}
          say={level === picked ? `${label}, your last choice` : label}
          onPress={() => {
            setLevel(level);
            onPick(level);
          }}
        />
      ))}
      <SheetClose onPress={onClose} />
    </Sheet>
  );
}
