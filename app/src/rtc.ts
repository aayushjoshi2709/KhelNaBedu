// WebRTC for the browser. Metro picks rtc.native.ts on Android and iOS.
const players = new Map<number, HTMLAudioElement>();

export const rtc = {
  available: typeof RTCPeerConnection !== 'undefined' && !!globalThis.navigator?.mediaDevices,
  reason: 'No voice chat in this browser. Try Chrome or Safari.',
  newPeer: (config: { iceServers: any[] }): any => new RTCPeerConnection(config),
  getMic: (): Promise<any> => navigator.mediaDevices.getUserMedia({ audio: true }),
  description: (d: any): any => d,
  candidate: (c: any): any => c,
  // Browsers only play a remote stream once it is attached to an element.
  play(id: number, stream: any) {
    const el = players.get(id) ?? new Audio();
    el.srcObject = stream;
    el.autoplay = true;
    el.play().catch(() => {});
    players.set(id, el);
  },
  stop(id: number) {
    const el = players.get(id);
    if (el) {
      el.srcObject = null;
      players.delete(id);
    }
  },
};
