import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api, within } from './api';
import type { PushState } from './push';

export type { PushState };

// The server only pushes about people the player knows (a friend request, a
// request accepted, a friend inviting them to play), and only to phones that
// registered here. Nothing is asked at launch: the player turns it on from
// Friends or Me.

const KEY = 'pushToken';

// A build made before the module was added has no native side for it.
function lib(): typeof import('expo-notifications') | null {
  try {
    return require('expo-notifications');
  } catch {
    return null;
  }
}

// Expo's push service needs the project's id (set by `eas init`).
const projectId: string | undefined =
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

// Why there is no switch, for the player.
export function pushHint(): string {
  return 'Update the app to get notifications';
}

// A phone's token does not change under the app, so there is nothing to renew.
export async function refreshPush(_token: string): Promise<void> {}

export async function pushState(_token: string): Promise<PushState> {
  const N = lib();
  if (!N) return 'unavailable';
  const kept = !!(await AsyncStorage.getItem(KEY));
  // The phone's own settings decide: a token kept from before says nothing once
  // notifications are switched off there. It stays kept, so allowing them again
  // reads as on.
  const perm = await N.getPermissionsAsync().catch(() => null);
  if (perm && !perm.granted) return kept || !perm.canAskAgain ? 'blocked' : 'off';
  return kept ? 'on' : 'off';
}

// Asks the phone for permission, then registers this phone with the server.
// Returns a line to show the player.
export async function enablePush(token: string): Promise<string> {
  const N = lib();
  if (!N) return 'Update the app to get notifications';
  try {
    let perm = await N.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await N.requestPermissionsAsync();
    if (!perm.granted) return 'Notifications are turned off for KhelNaBedu in your phone settings';
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', { name: 'Friends', importance: N.AndroidImportance.DEFAULT });
    }
    if (!projectId) return 'Notifications are not set up yet';
    const t = (await N.getExpoPushTokenAsync({ projectId })).data;
    await api('/api/push/register', { token: t, platform: Platform.OS }, token);
    await AsyncStorage.setItem(KEY, t);
    return 'Notifications are on';
  } catch {
    return 'Could not turn notifications on. Try again later.';
  }
}

// Called when the player turns notifications off, and on log out so the next
// person on this phone does not get this account's pushes.
export async function disablePush(token: string | null): Promise<void> {
  const t = await AsyncStorage.getItem(KEY);
  if (!t) return;
  await AsyncStorage.removeItem(KEY);
  if (token) await api('/api/push/unregister', { token: t }, token).catch(() => {});
}

// The Notifications switch. Unlike logging out, it says when it failed: if the
// server could not be told, this phone still gets pushes and must not read as
// off.
export async function turnPushOff(token: string): Promise<boolean> {
  const t = await AsyncStorage.getItem(KEY);
  if (!t) return true;
  try {
    await within(api('/api/push/unregister', { token: t }, token));
  } catch {
    return false;
  }
  await AsyncStorage.removeItem(KEY);
  return true;
}

// Runs cb with the push's kind ("friends", "invite" or "ring") when the player
// taps one.
export function onPushTap(cb: (kind: string) => void): () => void {
  const N = lib();
  if (!N) return () => {};
  const sub = N.addNotificationResponseReceivedListener((r) => {
    const kind = r.notification.request.content.data?.kind;
    if (typeof kind === 'string') cb(kind);
  });
  return () => sub.remove();
}
