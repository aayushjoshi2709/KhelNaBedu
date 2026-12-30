import { PermissionsAndroid, Platform } from 'react-native';

// WebRTC on Android and iOS needs the react-native-webrtc native module,
// which exists in a development or release build but not in Expo Go.
let lib: any = null;
try {
  lib = require('react-native-webrtc');
} catch {
  lib = null;
}

export const rtc = {
  available: !!lib?.RTCPeerConnection,
  reason: 'Voice needs a development build of the app (it is not available in Expo Go).',
  newPeer: (config: { iceServers: any[] }): any => new lib.RTCPeerConnection(config),
  async getMic(): Promise<any> {
    if (Platform.OS === 'android') {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) throw new Error('Mic is blocked. Allow it in your phone settings.');
    }
    return lib.mediaDevices.getUserMedia({ audio: true, video: false });
  },
  description: (d: any): any => new lib.RTCSessionDescription(d),
  candidate: (c: any): any => new lib.RTCIceCandidate(c),
  // Remote audio plays by itself on native.
  play(_id: number, _stream: any) {},
  stop(_id: number) {},
};
