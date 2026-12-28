import { Platform, StyleSheet, View } from 'react-native';
import { Icon } from '../icons';
import { Text } from '../text';
import { C, colorOf } from '../theme';
import type { Friend } from '../types';
import { Avatar, Btn, Sheet, SheetClose, ui } from '../ui';

// The friends a player at a table can ask to join it now: not here or at
// another table, and online or with a phone that a notification can reach.
// Online first, then favourites, then whoever was played with most recently.
export const invitable = (friends: Friend[], here: number[]) =>
  friends
    .filter((f) => !here.includes(f.id) && !f.room && (f.online || f.reach))
    .sort((a, b) => Number(b.online) - Number(a.online) || Number(!!b.fav) - Number(!!a.fav) || (b.lastPlay ?? '').localeCompare(a.lastPlay ?? ''));

type Props = {
  visible: boolean;
  onClose: () => void;
  friends: Friend[]; // from invitable()
  sent: number[]; // already asked from this table
  online: boolean;
  onInvite: (id: number) => void;
  onShare: () => void;
};

export function InviteSheet({ visible, onClose, friends, sent, online, onInvite, onShare }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={ui.h1}>Invite to this table</Text>
      {friends.length === 0 && <Text style={ui.dim}>No friend is free right now. Anyone can join with the table code.</Text>}
      {friends.map((f) => {
        const asked = sent.includes(f.id);
        return (
          <View key={f.id} style={s.row}>
            <View>
              <Avatar name={f.name} color={colorOf(f.id)} size={44} />
              {f.online && <View style={s.dot} />}
            </View>
            <View style={{ flex: 1 }}>
              <View style={s.nameRow}>
                <Text style={[ui.h2, { flexShrink: 1 }]} numberOfLines={1}>
                  {f.name}
                </Text>
                {f.fav && <Icon name="star" size={14} color={C.accent} />}
              </View>
              <Text style={[ui.dim, !asked && f.online && { color: C.good }]} numberOfLines={2}>
                {asked ? 'Invite sent' : f.online ? 'Online' : 'Away · may not see it soon'}
              </Text>
            </View>
            <Btn
              small
              kind="ghost"
              label={asked ? 'Resend' : 'Invite'}
              say={asked ? `Resend the invite to ${f.name}` : `Invite ${f.name}`}
              disabled={!online}
              onPress={() => onInvite(f.id)}
            />
          </View>
        );
      })}
      <Btn kind="ghost" label={Platform.OS === 'web' ? 'Copy table code' : 'Share table code'} onPress={onShare} />
      <SheetClose onPress={onClose} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: C.good, borderWidth: 2, borderColor: C.card },
});
