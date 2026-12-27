import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './text';
import { api } from './api';
import { Icon } from './icons';
import { C } from './theme';
import type { User } from './types';
import { Btn, Sheet, ui } from './ui';

type Props = { visible: boolean; token: string; onClose: () => void; onBought: (u: User) => void };

// The remove-ads upgrade. The account's ad-free flag lives on the server, so
// it follows the player to any device.
//
// Not finished: there is no store billing yet. A real build must start a
// Google Play / App Store purchase here and send its purchase token, which
// the server verifies before granting. Today the server only grants when it
// runs with DEV_PURCHASES=1.
export function Paywall({ visible, token, onClose, onBought }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const buy = async () => {
    setBusy(true);
    setError('');
    try {
      onBought(await api<User>('/api/purchase', { product: 'remove_ads', token: 'dev' }, token));
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={s.badge}>
        <Icon name="advertisements-off" size={30} color={C.accent} />
      </View>
      <Text style={ui.h1}>Play without ads, forever</Text>
      <View style={{ gap: 12 }}>
        {['No banners in the lobby or at tables', 'No full-screen ads between games', 'One payment, yours on every device'].map((line) => (
          <View key={line} style={s.perk}>
            <View style={s.tick}>
              <Icon name="check" size={14} color={C.good} />
            </View>
            <Text style={ui.body}>{line}</Text>
          </View>
        ))}
      </View>
      <View style={s.price}>
        <Text style={ui.display}>₹99</Text>
        <Text style={ui.dim}>one-time · no subscription</Text>
      </View>
      {!!error && <Text style={s.error}>{error}</Text>}
      <Btn big label="Remove ads for ₹99" onPress={buy} busy={busy} />
      <Btn kind="text" label="Not now" onPress={onClose} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  badge: { width: 56, height: 56, borderRadius: 16, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.goodTint, alignItems: 'center', justifyContent: 'center' },
  tickText: { color: C.good, fontWeight: '900', fontSize: 14 },
  price: {
    flexDirection: 'row', alignItems: 'baseline', gap: 12, backgroundColor: C.cardHi, borderRadius: 16, paddingHorizontal: 16,
    paddingVertical: 12, marginVertical: 4,
  },
  error: { color: C.bad, fontSize: 14, fontWeight: '600' },
});
