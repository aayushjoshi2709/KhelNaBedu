import { Platform, StyleSheet, View } from 'react-native';
import { Text } from '../text';
import { C, colorOf } from '../theme';
import type { Friend } from '../types';
import { Avatar, Btn, FavBadge, Sheet, SheetClose, ui } from '../ui';

// The friends who can be asked to play now: not at this or another table, and
// online or with a phone that a notification can reach. Who asked me and had no
// answer first, then online, then favourites, then whoever was played with most
// recently.
export const invitable = (friends: Friend[], here: number[]) =>
  friends
    .filter((f) => !here.includes(f.id) && !f.room && (f.online || f.reach))
    .sort((a, b) => (b.askedMe ?? 0) - (a.askedMe ?? 0) || Number(b.online) - Number(a.online) || Number(!!b.fav) - Number(!!a.fav) || (b.lastPlay ?? '').localeCompare(a.lastPlay ?? ''));

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  note?: string;
  friends: Friend[]; // from invitable()
  sent?: number[]; // already asked from this table
  rung?: number[]; // rung a moment ago
  online: boolean;
  onInvite: (id: number) => void;
  onRing?: (id: number) => void; // for one who is away: needed if any is listed
  onShare?: () => void; // the table's code, for anyone else
};

// One button for each friend: Invite for one who is online, Ring for one who is
// away, never both.
export function InviteSheet({ visible, onClose, title, note, friends, sent = [], rung = [], online, onInvite, onRing, onShare }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={ui.h1}>{title}</Text>
      {!!note && <Text style={ui.dim}>{note}</Text>}
      {friends.length === 0 && <Text style={ui.dim}>No friend is free right now.{onShare ? ' Anyone can join with the table code.' : ''}</Text>}
      {friends.map((f) => {
        const asked = f.online && sent.includes(f.id);
        const rang = !f.online && rung.includes(f.id);
        return (
          <View key={f.id} style={ui.row}>
            <View>
              <Avatar name={f.name} color={colorOf(f.id)} size={44} />
              {f.online && <View style={s.dot} />}
              {f.fav && <FavBadge />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={ui.h2} numberOfLines={2}>
                {f.name}
              </Text>
              <Text style={[ui.dim, !asked && f.online && { color: C.good }]} numberOfLines={2}>
                {asked ? 'Invite sent' : f.online ? 'Online' : rang ? 'Rang them' : 'Offline'}
              </Text>
            </View>
            {f.online ? (
              <Btn
                small
                kind="ghost"
                label={asked ? 'Resend' : 'Invite'}
                say={asked ? `Resend the invite to ${f.name}` : `Invite ${f.name}`}
                disabled={!online}
                onPress={() => onInvite(f.id)}
              />
            ) : (
              <Btn small kind="ghost" label={rang ? 'Rang' : 'Ring'} say={rang ? `Rang ${f.name}` : `Ring ${f.name}`} disabled={!online || rang} onPress={() => onRing?.(f.id)} />
            )}
          </View>
        );
      })}
      {!!onShare && <Btn kind="ghost" label={Platform.OS === 'web' ? 'Copy table code' : 'Share table code'} onPress={onShare} />}
      <SheetClose onPress={onClose} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  dot: { position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: C.good, borderWidth: 2, borderColor: C.card },
});
