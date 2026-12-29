import { AppState } from 'react-native';
import { WS_URL } from './config';

type Handler = (msg: any) => void;

// One live connection to the backend. It reconnects by itself and walks back
// into the room it was in, which is also what happens when the server
// instance it was on is scaled down (the server sends "reconnect").
export class Conn {
  private ws: WebSocket | null = null;
  private stopped = false;
  private retry = 0;
  private rejoining = false;
  room: string | null = null;
  // A phone app in the background, or a browser tab nobody has in view, stays
  // connected for a while. The server is told, so that an invite also reaches
  // the player as a notification.
  private away = AppState.currentState === 'background';
  private watch = AppState.addEventListener('change', (state) => {
    // 'inactive' is passing: the iPhone's control centre, a call banner.
    if (state === 'inactive' || this.away === (state === 'background')) return;
    this.away = state === 'background';
    this.tellAway();
  });

  constructor(
    private token: string,
    private onMsg: Handler,
    private onStatus: (online: boolean) => void,
  ) {
    this.open();
  }

  private tellAway() {
    this.send({ t: this.away ? 'background' : 'foreground' });
  }

  private open() {
    if (this.stopped) return;
    const away = this.away;
    const ws = new WebSocket(`${WS_URL}/ws?token=${encodeURIComponent(this.token)}${away ? '&away=1' : ''}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.onStatus(true);
      if (this.away !== away) this.tellAway(); // it changed while connecting
      if (this.room) {
        this.rejoining = true;
        this.send({ t: 'join', room: this.room });
      }
    };
    ws.onmessage = (e) => {
      let m: any;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (m.t === 'reconnect') return ws.close();
      // The account was opened on another device, or deleted: stop, do not
      // fight over it.
      if (m.t === 'kicked' || m.t === 'deleted') this.stopped = true;
      if (m.t === 'joined') {
        this.room = m.room;
        this.rejoining = false;
      } else if (m.t === 'left') {
        this.room = null;
      } else if (m.t === 'error' && this.rejoining) {
        // The table went away while we were disconnected.
        this.rejoining = false;
        this.room = null;
        this.onMsg({ t: 'left' });
      }
      this.onMsg(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.onStatus(false);
      if (this.stopped) return;
      const wait = Math.min(5000, 300 * 2 ** this.retry++);
      setTimeout(() => this.open(), wait);
    };
    ws.onerror = () => ws.close();
  }

  send(m: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  // Leaves the table whether or not the line is up. With none, the server frees
  // the seat by itself, and nothing here walks back into it.
  leave() {
    this.send({ t: 'leave' });
    this.room = null;
    this.rejoining = false;
    this.onMsg({ t: 'left' });
  }

  close() {
    this.stopped = true;
    this.watch?.remove();
    // A connection closed on purpose reports nothing more. Its close event can
    // arrive after the connection that replaced it is already up, and would
    // otherwise mark the app as offline while it is online.
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}
