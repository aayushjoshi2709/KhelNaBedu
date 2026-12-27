import { View } from 'react-native';
import { Icon, type IconName } from './icons';
import { ART, FACE } from './theme';

// Stickers are big drawn reactions sent in chat. One travels as a chat
// message holding only its code, so the server needs to know nothing of them.
export const STICKERS: Record<string, { icon: IconName; tint: string; label: string }> = {
  wave: { icon: 'hand-wave', tint: ART[0], label: 'Hi' },
  gg: { icon: 'trophy', tint: ART[3], label: 'Good game' },
  clap: { icon: 'hand-clap', tint: ART[1], label: 'Well played' },
  lol: { icon: 'emoticon-lol', tint: ART[4], label: 'Ha ha' },
  cool: { icon: 'emoticon-cool', tint: ART[2], label: 'Cool' },
  wow: { icon: 'emoticon-excited', tint: ART[5], label: 'Wow' },
  fire: { icon: 'fire', tint: ART[5], label: 'On fire' },
  party: { icon: 'party-popper', tint: ART[0], label: 'Party' },
  cry: { icon: 'emoticon-cry', tint: ART[1], label: 'Oh no' },
  again: { icon: 'refresh', tint: ART[3], label: 'One more game' },
};

export const EMOJI = ['👍', '😂', '👏', '🔥', '😮', '🙌', '😎', '🤝', '🎉', '😅', '🤔', '😭'];

export const stickerCode = (id: string) => `::sticker:${id}::`;

export function stickerOf(text: string): string | null {
  const m = /^::sticker:([a-z]+)::$/.exec(text);
  return m && STICKERS[m[1]] ? m[1] : null;
}

// What a one-line preview of a chat message should say.
export function chatPreview(text: string): string {
  const id = stickerOf(text);
  return id ? `sent a sticker: ${STICKERS[id].label}` : text;
}

export function Sticker({ id, size = 84 }: { id: string; size?: number }) {
  const st = STICKERS[id];
  return (
    <View
      accessibilityLabel={`Sticker: ${st.label}`}
      style={{
        width: size, height: size, borderRadius: size * 0.3, backgroundColor: st.tint,
        alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: FACE[0] + '55',
      }}>
      <Icon name={st.icon} size={size * 0.6} color="#FFFFFF" />
    </View>
  );
}
