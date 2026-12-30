// Web notifications, through the browser's own push service. The server posts
// to it directly (server/internal/api/webpush.go), so no other account is
// needed. Phone builds use push.native.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, within } from './api';

// 'blocked': the browser or the phone refuses them, so the switch cannot turn
// them on by itself.
export type PushState = 'on' | 'off' | 'blocked' | 'unavailable';

const KEY = 'pushToken'; // the address registered with the server
// A browser's tabs share its storage and more than one player may use it, so the
// address is kept with the account that registered it. Only that account renews
// or removes it.
const OWNER = 'pushUser';

// Safari on an iPhone has these only once the site is on the Home Screen.
const supported =
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// Why there is no switch, for the player.
export function pushHint(): string {
  const apple =
    typeof navigator !== 'undefined' &&
    (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  return apple
    ? 'To get notifications, add KhelNaBedu to your Home Screen (Share, then Add to Home Screen) and open it from there.'
    : 'This browser cannot get notifications. Try Chrome.';
}

// In development the worker only shows pushes: otherwise it would answer with
// an old build (see sw.js).
async function worker() {
  await navigator.serviceWorker.register(__DEV__ ? '/sw.js?dev' : '/sw.js');
  return navigator.serviceWorker.ready;
}

// The server's key that a browser subscribes with; empty when it sends none.
let serverKey: Promise<string> | undefined;
function publicKey() {
  serverKey ??= api<{ webPush?: string }>('/api/config').then(
    (c) => c.webPush ?? '',
    (e) => {
      serverKey = undefined;
      throw e;
    },
  );
  return serverKey;
}

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// A login token names its account in its first part (see sign in auth.go).
function account(token: string): string {
  try {
    return String(JSON.parse(new TextDecoder().decode(bytes(token.split('.')[0]))).uid);
  } catch {
    return '';
  }
}

const mine = async (token: string) => (await AsyncStorage.getItem(OWNER)) === account(token);

async function forget() {
  await AsyncStorage.removeItem(KEY);
  await AsyncStorage.removeItem(OWNER);
}

// Moved on by logging out and by turning the switch off. A registration that
// was still on its way then must not bring the pushes back.
let stops = 0;

// Registers this browser's subscription for the key the server signs with now.
// False when the server sends no web pushes, or the player stopped them meanwhile.
async function register(token: string): Promise<boolean> {
  const at = stops;
  const key = await publicKey();
  if (!key || at !== stops) return false;
  const reg = await worker();
  const want = bytes(key);
  let sub = await reg.pushManager.getSubscription();
  const made = sub?.options.applicationServerKey;
  if (sub && made && new Uint8Array(made).join() !== want.join()) {
    await sub.unsubscribe();
    sub = null;
  }
  if (at !== stops) return false;
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  if (at === stops) await api('/api/push/subscribe', sub.toJSON(), token);
  if (at !== stops) {
    // Stopped part way: take back what was just made, unless the address is
    // still in use (a switch-off that failed, or the next player's sign-in).
    if ((await AsyncStorage.getItem(KEY)) !== sub.endpoint) {
      await sub.unsubscribe();
      api('/api/push/unregister', { token: sub.endpoint }, token).catch(() => {});
    }
    return false;
  }
  await AsyncStorage.setItem(OWNER, account(token));
  await AsyncStorage.setItem(KEY, sub.endpoint);
  return true;
}

const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

async function unsubscribe() {
  if (supported) await (await current())?.unsubscribe();
}

export async function pushState(token: string): Promise<PushState> {
  if (!supported) return 'unavailable';
  // Fetched ahead: Safari wants the subscribing done while the tap is fresh.
  publicKey().catch(() => {});
  if (Notification.permission === 'denied') return 'blocked';
  const on = Notification.permission === 'granted' && !!(await AsyncStorage.getItem(KEY)) && (await mine(token));
  return on ? 'on' : 'off';
}

// Asks the browser for permission, then registers it with the server. Returns
// a line to show the player.
export async function enablePush(token: string): Promise<string> {
  if (!supported) return pushHint();
  try {
    // Asked before anything else, while this is still the player's tap.
    const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (perm === 'denied') return 'Notifications are blocked for this site. Allow them in your browser settings.';
    if (perm !== 'granted') return 'Notifications were not allowed';
    return (await register(token)) ? 'Notifications are on' : 'Notifications are not set up yet';
  } catch {
    return 'Could not turn notifications on. Try again later.';
  }
}

// A browser can renew or drop a subscription by itself, and the server forgets
// one that its push service refuses, so it is said again each time the app
// opens.
export async function refreshPush(token: string): Promise<void> {
  if ((await pushState(token)) !== 'on') return;
  try {
    await register(token);
  } catch {
    // With nothing left to send to, the switch reads as off.
    if (!(await current())) await forget();
  }
}

// Called on log out, so the next person in this browser does not get this
// account's pushes. Without a token, for a saved login the server has refused.
export async function disablePush(token: string | null): Promise<void> {
  stops++;
  // A server that has refused a login may be signing with a new key now.
  serverKey = undefined;
  const endpoint = await AsyncStorage.getItem(KEY);
  if (!endpoint || (token && !(await mine(token)))) return;
  await forget();
  await unsubscribe().catch(() => {});
  // Not waited for: a stalled network must not hold up logging out.
  if (token) api('/api/push/unregister', { token: endpoint }, token).catch(() => {});
}

// The Notifications switch. Unlike logging out, it says when it failed: if the
// server could not be told, this browser still gets pushes and must not read
// as off.
export async function turnPushOff(token: string): Promise<boolean> {
  stops++;
  const endpoint = await AsyncStorage.getItem(KEY);
  if (!endpoint || !(await mine(token))) return true;
  try {
    await within(api('/api/push/unregister', { token: endpoint }, token));
  } catch {
    return false;
  }
  await forget();
  await unsubscribe().catch(() => {});
  return true;
}

// Runs cb with the push's kind ("friends", "invite" or "ring") when the player
// taps one.
export function onPushTap(cb: (kind: string) => void): () => void {
  if (!supported) return () => {};
  // Opened by a tap while no window was up: sw.js says which in the address.
  const url = new URL(window.location.href);
  const opened = url.searchParams.get('open');
  if (opened) {
    url.searchParams.delete('open');
    window.history.replaceState(null, '', url);
    cb(opened);
  }
  const heard = (e: MessageEvent) => {
    if (e.data?.type === 'push-tap') cb(e.data.kind);
  };
  navigator.serviceWorker.addEventListener('message', heard);
  navigator.serviceWorker.startMessages();
  return () => navigator.serviceWorker.removeEventListener('message', heard);
}
