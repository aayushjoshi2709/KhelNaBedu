import { voiceChat } from './fx/sound';
import { rtc } from './rtc';
import type { IceServer } from './types';

type Peer = { pc: any; queued: any[]; ready: boolean };

// What /api/config says about reaching the others. turnTtl is how many seconds
// the relay login among iceServers lasts, left out when there is none.
export type IceConfig = { iceServers: IceServer[]; turnTtl?: number };

// Voice chat for one table: a direct audio connection to every other member
// who has voice on. The backend only relays the setup messages.
//
// Between any two members the one with the lower user id makes the offer, so
// both sides never call each other at once.
export class Voice {
  private peers = new Map<number, Peer>();
  private stream: any = null;
  // Moves on at every start and stop, so that one still waiting gives up.
  private run = 0;
  private renewal?: ReturnType<typeof setTimeout>;
  // Whether this call has the phone's audio; the game sounds are told.
  private held = false;
  on = false;

  constructor(
    private me: number,
    private ice: IceServer[], // used only while config has not answered
    private config: () => Promise<IceConfig>, // asked as this player
    private signal: (to: number, data: object) => void,
  ) {}

  async start() {
    if (!rtc.available) throw new Error(rtc.reason);
    const run = ++this.run;
    this.hold(true);
    const stream = await rtc.getMic().catch((err) => {
      if (run === this.run) this.hold(false);
      throw err;
    });
    await this.renew(run); // the relay login is in hand before anyone is called
    if (run !== this.run) {
      // Left while this was waiting: let the microphone go again.
      stream.getTracks().forEach((t: any) => t.stop());
      return;
    }
    this.stream = stream;
    this.on = true;
  }

  // Asks for the ICE servers, and again halfway through the life of the relay
  // login, for whoever joins the call later. Calls already up keep theirs.
  private async renew(run: number) {
    if (run !== this.run) return;
    clearTimeout(this.renewal);
    let wait = 30_000; // try again after a failure
    try {
      const c = await this.config();
      if (run !== this.run) return;
      this.ice = c.iceServers;
      if (!c.turnTtl) return; // no relay login to keep fresh
      wait = c.turnTtl * 500; // halfway, in milliseconds
    } catch {
      if (run !== this.run) return;
    }
    this.renewal = setTimeout(() => this.renew(run), wait);
  }

  setMuted(muted: boolean) {
    this.stream?.getAudioTracks().forEach((t: any) => (t.enabled = !muted));
  }

  stop() {
    this.run++;
    clearTimeout(this.renewal);
    this.on = false;
    for (const id of [...this.peers.keys()]) this.hangUp(id);
    this.stream?.getTracks().forEach((t: any) => t.stop());
    this.stream = null;
    this.hold(false);
  }

  private hold(on: boolean) {
    if (on === this.held) return;
    this.held = on;
    voiceChat(on);
  }

  // Call whenever the room changes, with the ids of members who have voice on.
  sync(talking: number[]) {
    if (!this.on) return;
    for (const id of talking) {
      if (id !== this.me && !this.peers.has(id) && this.me < id) this.call(id);
    }
    for (const id of [...this.peers.keys()]) {
      if (!talking.includes(id)) this.hangUp(id);
    }
  }

  async handle(from: number, data: any) {
    if (!this.on) return;
    try {
      const peer = this.peers.get(from) ?? this.connect(from);
      if (data.sdp) {
        await peer.pc.setRemoteDescription(rtc.description(data.sdp));
        peer.ready = true;
        for (const c of peer.queued.splice(0)) await peer.pc.addIceCandidate(rtc.candidate(c));
        if (data.sdp.type === 'offer') {
          const answer = await peer.pc.createAnswer();
          await peer.pc.setLocalDescription(answer);
          this.signal(from, { sdp: { type: answer.type, sdp: answer.sdp } });
        }
      } else if (data.ice) {
        if (peer.ready) await peer.pc.addIceCandidate(rtc.candidate(data.ice));
        else peer.queued.push(data.ice); // candidates can arrive before the offer
      }
    } catch (err) {
      console.warn('voice: could not connect to', from, err);
      this.hangUp(from);
    }
  }

  private connect(id: number): Peer {
    const pc = rtc.newPeer({ iceServers: this.ice });
    const peer: Peer = { pc, queued: [], ready: false };
    this.peers.set(id, peer);
    this.stream.getTracks().forEach((t: any) => pc.addTrack(t, this.stream));
    pc.addEventListener('icecandidate', (e: any) => {
      if (e.candidate) this.signal(id, { ice: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
    });
    pc.addEventListener('track', (e: any) => {
      if (e.streams?.[0]) rtc.play(id, e.streams[0]);
    });
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') this.hangUp(id);
    });
    return peer;
  }

  private async call(id: number) {
    try {
      const { pc } = this.connect(id);
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      this.signal(id, { sdp: { type: offer.type, sdp: offer.sdp } });
    } catch (err) {
      console.warn('voice: could not call', id, err);
      this.hangUp(id);
    }
  }

  private hangUp(id: number) {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    try {
      peer.pc.close();
    } catch {}
    rtc.stop(id);
  }
}
