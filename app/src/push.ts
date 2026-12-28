// Push notifications are a phone feature; the web build has none.
export type PushState = 'on' | 'off' | 'unavailable';

export async function pushState(): Promise<PushState> {
  return 'unavailable';
}
export async function enablePush(_token: string): Promise<string> {
  return 'Notifications work in the phone app';
}
export async function disablePush(_token: string | null): Promise<void> {}
export async function turnPushOff(_token: string): Promise<boolean> {
  return true;
}
export function onPushTap(_cb: (kind: string) => void): () => void {
  return () => {};
}
