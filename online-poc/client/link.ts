/**
 * Proof of concept: the connection, with pretend internet trouble. `delay` is the whole round trip (what games call ping):
 * half is added on the way out and half on the way back.
 *
 * The real connection (a WebSocket) never drops a message: a lost one is sent again and everything behind it waits. So a "lost
 * message" here holds up its whole direction for one more round trip plus 100 ms, which is what a player would really feel.
 */
import { Client, type Room } from '@colyseus/sdk';
import { PORT, ROOM } from '../shared';

export const DELAYS = [0, 80, 150, 250];
export const LOSSES = [0, 1, 2];

export class Link {
  delay = 0;
  loss = 0;
  /** measured round trip, ms */
  ping = 0;
  private room!: Room;
  private free = { out: 0, in: 0 };

  async join(): Promise<void> {
    this.room = await new Client(`ws://${location.hostname}:${PORT}`).joinOrCreate(ROOM);
    this.on('pong', (at: number) => { this.ping = performance.now() - at; });
    setInterval(() => this.send('ping', performance.now()), 500);
  }
  onClose(cb: () => void): void { this.room.onLeave(cb); }

  private via(way: 'out' | 'in', go: () => void): void {
    const now = performance.now();
    const lost = Math.random() * 100 < this.loss ? this.delay + 100 : 0;
    const due = Math.max(this.free[way], now + this.delay / 2 + lost);
    this.free[way] = due;
    if (due <= now) go(); else setTimeout(go, due - now);
  }
  send(type: string, msg: unknown): void { this.via('out', () => this.room.send(type, msg)); }
  on<T>(type: string, cb: (m: T) => void): void { this.room.onMessage(type, (m: T) => this.via('in', () => cb(m))); }
}
