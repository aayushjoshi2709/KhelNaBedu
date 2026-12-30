import { requireOptionalNativeModule } from 'expo';

type GameSounds = {
  // name: a file in app/assets/sounds, without its ending.
  play(name: string): void;
};

// Android only: null everywhere else, and in an app built before it was added.
export default requireOptionalNativeModule<GameSounds>('KhelGameSounds');
