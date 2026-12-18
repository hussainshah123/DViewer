// Stand-in engine for building the UI before the native C++ module exists. It walks a session
// through the same phases the real core reports, with timings in the right ballpark, and never
// pretends to be real: `isPreview` is true and the UI badges every screen with it.

import { extractDigits } from './address';
import type { CoreEvents, DrsCore, HostingState, Peer, SessionSnapshot } from './types';

type Listener<K extends keyof CoreEvents> = (v: CoreEvents[K]) => void;

const SAMPLE_PEERS: Peer[] = [
  { target: '8031676961', hostName: 'Studio iMac', os: 'mac', tile: 'steel', online: true },
  { target: '4120583394', hostName: 'Front desk PC', os: 'windows', tile: 'magenta', online: true },
];

const IDLE_HOSTING: HostingState = {
  available: false,
  enabled: false,
  listening: false,
  pendingRequest: false,
  control: false,
  pointerActive: false,
  keyboardActive: false,
};

class PreviewCore implements DrsCore {
  readonly isPreview = true;

  private listeners: { [K in keyof CoreEvents]?: Set<Listener<K>> } = {};
  private last: Partial<CoreEvents> = {};
  private timers: ReturnType<typeof setTimeout>[] = [];
  private sessions = new Map<string, SessionSnapshot>();
  private statsTimer?: ReturnType<typeof setInterval>;

  start() {
    this.emit('identity', null);
    this.emit('rendezvous', 'connecting');
    this.emit('discovery', { listening: true, peers: [], unavailableReason: '' });
    this.later(700, () => this.emit('identity', { addressId: '5307182649', deviceName: 'This phone' }));
    this.later(1100, () => this.emit('rendezvous', 'online'));
    // Peers "answer" after a while, so the radar empty state is visible first.
    this.later(6000, () =>
      this.emit('discovery', { listening: true, peers: SAMPLE_PEERS, unavailableReason: '' }),
    );
  }

  stop() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
    }
  }

  configure() {}

  on<K extends keyof CoreEvents>(event: K, cb: Listener<K>) {
    const all = this.listeners as Record<string, Set<Listener<K>> | undefined>;
    const set = (all[event] ??= new Set<Listener<K>>());
    set.add(cb);
    if (event in this.last) {
      cb(this.last[event] as CoreEvents[K]);
    }
    return () => {
      set.delete(cb);
    };
  }

  connect(target: string, opts: { viewOnly: boolean }) {
    const id = `s${Date.now()}`;
    const digits = extractDigits(target).digits;
    const known = SAMPLE_PEERS.find(p => p.target === digits);
    const snap: SessionSnapshot = {
      id,
      target: digits || target,
      hostName: known?.hostName ?? `Machine ${digits.slice(-3)}`,
      phase: 'resolving',
      viewOnly: opts.viewOnly,
    };
    this.sessions.set(id, snap);
    this.update(id, {});
    const steps: [number, Partial<SessionSnapshot>][] = [
      [600, { phase: 'connecting' }],
      [1300, { phase: 'securing' }],
      [1700, { phase: 'awaitingConsent', fingerprint: 'K7QF 2M9X' }],
      [3600, { phase: 'connected' }],
    ];
    for (const [ms, patch] of steps) {
      this.later(ms, () => this.update(id, patch));
    }
    this.later(3600, () => this.startStats(id));
    return id;
  }

  disconnect(sessionId: string) {
    this.update(sessionId, { phase: 'ended', reason: 'You ended the session.' });
    this.sessions.delete(sessionId);
  }

  pointerMove() {}
  pointerButton() {}
  scroll() {}
  key() {}
  typeText() {}
  sendCtrlAltDel() {}

  // The preview engine cannot share anything, and says so rather than pretending to listen.
  startHosting() {
    this.emit('hosting', { ...IDLE_HOSTING, error: 'Sharing needs the real engine.' });
  }
  stopHosting() {
    this.emit('hosting', IDLE_HOSTING);
  }
  stopShare() {}
  openConsent() {}
  accessibilityEnabled() {
    return false;
  }
  openAccessibilitySettings() {}
  backgroundStatus() {
    return { battery: false, overlay: false, notifications: false };
  }
  requestBatteryExemption() {}
  openOverlaySettings() {}

  private startStats(id: string) {
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
    }
    const tick = () => {
      if (!this.sessions.has(id)) {
        return;
      }
      this.update(id, {
        stats: {
          fps: 28 + Math.round(Math.random() * 3),
          roundTripMs: 18 + Math.round(Math.random() * 9),
          bitrateKbps: 4200 + Math.round(Math.random() * 900),
          width: 1920,
          height: 1080,
          mode: 'direct',
        },
      });
    };
    tick();
    this.statsTimer = setInterval(tick, 1000);
  }

  private update(id: string, patch: Partial<SessionSnapshot>) {
    const cur = this.sessions.get(id);
    if (!cur) {
      return;
    }
    const next = { ...cur, ...patch };
    this.sessions.set(id, next);
    this.emit('session', next);
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms));
  }

  private emit<K extends keyof CoreEvents>(event: K, value: CoreEvents[K]) {
    (this.last as Record<string, unknown>)[event] = value;
    (this.listeners[event] as Set<Listener<K>> | undefined)?.forEach(cb => cb(value));
  }
}

export const previewCore: DrsCore = new PreviewCore();
