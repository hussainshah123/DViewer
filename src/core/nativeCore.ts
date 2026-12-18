// The real engine: the desktop app's C++ core through the DrsCore native module — libdrsviewer.so
// on Android, DrsCore.xcframework on iOS.
// This file only translates — the session, the handshake, consent and the transport all live in
// native code, exactly as they do on the desktop.

import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { extractDigits } from './address';
import type {
  BackgroundStatus,
  CoreEvents,
  DrsCore,
  HostingState,
  NetworkSettings,
  PointerButton,
  SessionPhase,
  SessionSnapshot,
} from './types';

type Listener<K extends keyof CoreEvents> = (v: CoreEvents[K]) => void;

interface DrsNativeModule {
  init(): Promise<string>;
  connect(
    target: string,
    requestControl: boolean,
    server: string,
    serverName: string,
    ice: string[],
    allowRelay: boolean,
  ): string;
  disconnect(session: string): void;
  pointerMove(session: string, x: number, y: number): void;
  pointerButton(session: string, button: number, down: boolean): void;
  scroll(session: string, dx: number, dy: number): void;
  key(session: string, usage: number, down: boolean): void;
  typeText(session: string, text: string): void;
  broadcastConfigure?(server: string, serverName: string, ice: string[], allowRelay: boolean): void;
  hostEnable(offerControl: boolean, server: string, serverName: string, ice: string[], allowRelay: boolean): void;
  hostDisable(): void;
  hostState(): string;
  hostStopShare(): void;
  openConsent(): void;
  accessibilityEnabled(): boolean;
  openAccessibilitySettings(): void;
  backgroundStatus(): string;
  requestBatteryExemption(): void;
  openOverlaySettings(): void;
}

// Sharing this phone needs MediaProjection and an AccessibilityService: Android only. iOS lets no
// app share the whole screen or control other apps, so an iPhone is a viewer and the UI hides the
// sharing half.
const IDLE_HOSTING: HostingState = {
  available: Platform.OS === 'android',
  enabled: false,
  listening: false,
  pendingRequest: false,
  control: false,
  pointerActive: false,
  keyboardActive: false,
};

// The desktop's additional STUN servers (app/bridge/user_settings.cpp), so a phone traverses the
// same NATs the desktop does.
const FALLBACK_STUN = [
  'stun:stun.cloudflare.com:3478',
  'stun:stun1.l.google.com:19302',
  'stun:stun2.l.google.com:19302',
  'stun:stun.nextcloud.com:443',
];

const BUTTON: Record<PointerButton, number> = { left: 0, right: 1, middle: 2 };

// HID usages for Ctrl+Alt+Delete: Left Ctrl, Left Alt, Delete.
const CTRL_ALT_DEL = [0xe0, 0xe2, 0x4c];

function iceList(n: NetworkSettings): string[] {
  const out: string[] = [];
  const stun = n.stunUrl.trim();
  if (stun) {
    out.push(stun, '', '');
  }
  for (const extra of FALLBACK_STUN) {
    if (extra !== stun) {
      out.push(extra, '', '');
    }
  }
  const turn = n.turnUrl.trim();
  if (turn) {
    out.push(turn, n.turnUsername, n.turnCredential);
  }
  return out;
}

class NativeCore implements DrsCore {
  readonly isPreview = false;

  private listeners: { [K in keyof CoreEvents]?: Set<Listener<K>> } = {};
  private last: Partial<CoreEvents> = {};
  private sessions = new Map<string, SessionSnapshot>();
  private network: NetworkSettings = {
    rendezvousServer: '',
    rendezvousServerName: '',
    stunUrl: '',
    turnUrl: '',
    turnUsername: '',
    turnCredential: '',
    allowRelay: true,
  };
  private sub?: { remove(): void };
  private probeSeq = 0;
  private ready?: Promise<void>;

  // Sharing this phone: owned by the Android service; this only mirrors its state.
  private hosting: HostingState = IDLE_HOSTING;

  constructor(private readonly mod: DrsNativeModule) {}

  start() {
    this.sub ??= new NativeEventEmitter(NativeModules.DrsCore).addListener('drsEvent', e =>
      this.onNative(e as { session: string; type: string; json: string }),
    );
    this.emit('identity', null);
    // There is no LAN discovery on the phone yet; say so rather than show an empty radar spinning.
    this.emit('discovery', {
      listening: false,
      peers: [],
      unavailableReason: 'Discovery is not available on the phone yet. Connect with an address.',
    });
    this.ready = this.mod
      .init()
      .then(json => {
        const id = JSON.parse(json) as { addressId: string; problem: string };
        this.emit('identity', id.addressId ? { addressId: id.addressId, deviceName: 'This phone' } : null);
      })
      .catch(() => this.emit('identity', null));
    this.readHostState(this.mod.hostState());
    this.probe();
  }

  stop() {
    // Not stopHosting(): sharing deliberately outlives the UI.
    this.sub?.remove();
    this.sub = undefined;
    for (const id of this.sessions.keys()) {
      this.mod.disconnect(id);
    }
    this.sessions.clear();
  }

  configure(network: NetworkSettings) {
    const changed = JSON.stringify(network) !== JSON.stringify(this.network);
    this.network = { ...network };
    // The iPhone's broadcast extension reads these when a broadcast starts; it has no other way to
    // learn the rendezvous server.
    this.mod.broadcastConfigure?.(
      network.rendezvousServer.trim(),
      network.rendezvousServerName.trim(),
      iceList(network),
      network.allowRelay,
    );
    if (changed) {
      this.probe();
    }
  }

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
    const n = this.network;
    const typed = target.trim();
    const id = this.mod.connect(
      typed,
      !opts.viewOnly,
      n.rendezvousServer.trim(),
      n.rendezvousServerName.trim(),
      iceList(n),
      n.allowRelay,
    );
    const digits = extractDigits(typed).digits;
    const sid = id || `failed-${Date.now()}`;
    const snap: SessionSnapshot = {
      id: sid,
      target: digits || typed,
      hostName: digits ? `Machine ${digits.slice(-3)}` : 'Invited machine',
      phase: id ? 'resolving' : 'failed',
      viewOnly: opts.viewOnly,
      reason: id ? undefined : 'This build cannot start a session.',
    };
    this.sessions.set(sid, snap);
    this.emit('session', snap);
    return sid;
  }

  disconnect(sessionId: string) {
    const cur = this.sessions.get(sessionId);
    if (cur && cur.phase !== 'failed' && cur.phase !== 'ended') {
      this.update(sessionId, { phase: 'ended', reason: 'You ended the session.' });
    }
    this.sessions.delete(sessionId);
    this.mod.disconnect(sessionId);
  }

  pointerMove(id: string, x: number, y: number) {
    this.mod.pointerMove(id, x, y);
  }
  pointerButton(id: string, button: PointerButton, down: boolean) {
    this.mod.pointerButton(id, BUTTON[button], down);
  }
  scroll(id: string, dx: number, dy: number) {
    this.mod.scroll(id, dx, dy);
  }
  key(id: string, usage: number, down: boolean) {
    this.mod.key(id, usage, down);
  }
  typeText(id: string, text: string) {
    this.mod.typeText(id, text);
  }
  sendCtrlAltDel(id: string) {
    CTRL_ALT_DEL.forEach(k => this.mod.key(id, k, true));
    [...CTRL_ALT_DEL].reverse().forEach(k => this.mod.key(id, k, false));
  }

  // ---- sharing this phone ----------------------------------------------------------------------

  startHosting(opts: { offerControl: boolean }) {
    const n = this.network;
    if (!n.rendezvousServer.trim()) {
      this.setHosting({ error: 'Fill in a rendezvous server in Settings to be reachable.' });
      return;
    }
    this.mod.hostEnable(opts.offerControl, n.rendezvousServer.trim(), n.rendezvousServerName.trim(), iceList(n), n.allowRelay);
  }

  stopHosting() {
    this.mod.hostDisable();
  }

  stopShare() {
    this.mod.hostStopShare();
  }

  openConsent() {
    this.mod.openConsent();
  }

  accessibilityEnabled() {
    return this.mod.accessibilityEnabled();
  }

  openAccessibilitySettings() {
    this.mod.openAccessibilitySettings();
  }

  backgroundStatus(): BackgroundStatus {
    try {
      return JSON.parse(this.mod.backgroundStatus()) as BackgroundStatus;
    } catch {
      return { battery: false, overlay: false, notifications: false };
    }
  }

  requestBatteryExemption() {
    this.mod.requestBatteryExemption();
  }

  openOverlaySettings() {
    this.mod.openOverlaySettings();
  }

  private readHostState(json: string) {
    try {
      const d = JSON.parse(json) as {
        enabled: boolean;
        listening: boolean;
        sharingWith: string | null;
        control: boolean;
        pointerActive: boolean;
        keyboardActive: boolean;
        error: string | null;
        pendingRequest: boolean;
      };
      this.setHosting({
        enabled: d.enabled,
        listening: d.listening,
        sharingWith: d.sharingWith ?? undefined,
        control: d.control,
        pointerActive: d.pointerActive,
        keyboardActive: d.keyboardActive,
        error: d.error ?? undefined,
        pendingRequest: d.pendingRequest,
      });
    } catch {
      this.emit('hosting', this.hosting);
    }
  }

  private setHosting(patch: Partial<HostingState>) {
    this.hosting = { ...this.hosting, ...patch };
    this.emit('hosting', this.hosting);
  }

  // ---- events from native ----------------------------------------------------------------------

  private onNative(e: { session: string; type: string; json: string }) {
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(e.json);
    } catch {
      return;
    }
    if (e.session === 'host') {
      this.readHostState(e.json);
      return;
    }
    if (!this.sessions.has(e.session)) {
      return;
    }
    switch (e.type) {
      case 'state': {
        const phase = data.phase as SessionPhase;
        const cur = this.sessions.get(e.session);
        // An error already explained why it ended; keep that reason rather than a generic one.
        const reason =
          phase === 'ended' && !cur?.reason ? 'The session ended.' : cur?.reason;
        this.update(e.session, { phase, reason });
        if (phase === 'securing' || phase === 'awaitingConsent' || phase === 'connected') {
          if (this.network.rendezvousServer.trim()) {
            this.emit('rendezvous', 'online');
          }
        }
        break;
      }
      case 'stats':
        this.update(e.session, {
          stats: {
            fps: Number(data.fps) || 0,
            roundTripMs: Number(data.roundTripMs) || 0,
            bitrateKbps: Number(data.bitrateKbps) || 0,
            width: Number(data.width) || 1920,
            height: Number(data.height) || 1080,
            mode: (data.mode as 'directLan' | 'direct' | 'relayed') ?? 'direct',
          },
        });
        break;
      case 'error':
        this.update(e.session, { reason: String(data.message ?? 'Something went wrong with the session.') });
        break;
      case 'permissions':
        this.update(e.session, { viewOnly: data.control !== true });
        break;
    }
  }

  // "Network: online · secure" is a claim, so it is checked: a TLS request to the rendezvous host
  // that gets ANY HTTP answer proves the host is reachable and its certificate is trusted.
  private probe() {
    const server = this.network.rendezvousServer.trim();
    const seq = ++this.probeSeq;
    if (!server) {
      this.emit('rendezvous', 'offline');
      return;
    }
    const url = server.replace(/^wss:\/\//, 'https://').replace(/^ws:\/\//, 'http://');
    if (!/^https?:\/\//.test(url)) {
      this.emit('rendezvous', 'offline');
      return;
    }
    this.emit('rendezvous', 'connecting');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    fetch(url, { method: 'GET', signal: ctl.signal })
      .then(() => seq === this.probeSeq && this.emit('rendezvous', url.startsWith('https') ? 'online' : 'connecting'))
      .catch(() => seq === this.probeSeq && this.emit('rendezvous', 'offline'))
      .finally(() => clearTimeout(timer));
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

  private emit<K extends keyof CoreEvents>(event: K, value: CoreEvents[K]) {
    (this.last as Record<string, unknown>)[event] = value;
    (this.listeners[event] as Set<Listener<K>> | undefined)?.forEach(cb => cb(value));
  }
}

export function makeNativeCore(): DrsCore | null {
  const mod = NativeModules.DrsCore as DrsNativeModule | undefined;
  if ((Platform.OS !== 'android' && Platform.OS !== 'ios') || !mod) {
    return null;
  }
  return new NativeCore(mod);
}

