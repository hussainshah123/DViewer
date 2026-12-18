// The contract between the React Native UI and the connection engine.
//
// The engine will be the desktop app's C++ core (drs_core), compiled for Android and exposed as a
// native module: the same rendezvous dial, Noise_XX handshake, ICE/relay transport and H.264 wire
// format the Windows and Mac apps use, so a phone talks to an existing host with no protocol
// change. Until that module exists, `previewCore` implements this interface with clearly labelled
// stand-in data so the UI can be built and reviewed.
//
// A phone is a VIEWER only (plan.md Phase 10): Android cannot inject input into other apps, so it
// controls other machines but never shares its own screen.

export type TransportMode = 'directLan' | 'direct' | 'relayed';

export type SessionPhase =
  | 'resolving' // asking the rendezvous server where the ID is
  | 'connecting' // ICE: finding a direct or relayed path
  | 'securing' // Noise_XX handshake
  | 'awaitingConsent' // the host's person has to press Allow
  | 'connected'
  | 'ended'
  | 'failed';

export interface SessionStats {
  fps: number;
  roundTripMs: number;
  bitrateKbps: number;
  width: number;
  height: number;
  mode: TransportMode;
}

export interface SessionSnapshot {
  id: string;
  target: string; // ten digits, or the invite link that was used
  hostName: string;
  phase: SessionPhase;
  viewOnly: boolean;
  // Present when phase is 'failed' or 'ended': plain words for the person holding the phone.
  reason?: string;
  stats?: SessionStats;
  // Short, human-comparable fingerprint of the host's key, shown so both people can compare it.
  fingerprint?: string;
}

export interface Peer {
  target: string; // ten digits
  hostName: string;
  os: 'windows' | 'mac' | 'linux';
  tile: 'navy' | 'magenta' | 'steel' | 'amber' | 'lavender' | 'rust';
  online: boolean;
  lastSeen?: number; // epoch ms, for Recent
}

export type PointerButton = 'left' | 'right' | 'middle';

export type ConnectionState = 'offline' | 'connecting' | 'online';

// Sharing THIS phone. It runs in an Android background service, so it keeps going after the app
// is swiped away; the UI only switches it and watches. A computer asks; the person answers on a
// native screen (it must work with no JavaScript running); Android then asks again before capture.
export interface HostingState {
  available: boolean; // this engine can share the phone at all
  enabled: boolean; // the person's switch, as the service holds it (the notification can turn it off)
  listening: boolean; // registered and waiting for a computer to ask
  pendingRequest: boolean; // a computer is waiting for the person's answer
  sharingWith?: string; // the computer that can see this phone right now
  control: boolean; // that computer may also control it
  pointerActive: boolean;
  keyboardActive: boolean;
  error?: string;
}

// What keeps sharing alive in the background — each a switch in Android's own Settings.
export interface BackgroundStatus {
  battery: boolean; // exempt from battery optimisation
  overlay: boolean; // may open the request screen over other apps
  notifications: boolean;
}

export interface CoreEvents {
  identity: { addressId: string; deviceName: string } | null;
  rendezvous: ConnectionState;
  discovery: { listening: boolean; peers: Peer[]; unavailableReason: string };
  session: SessionSnapshot;
  hosting: HostingState;
}

// Where the engine looks beyond this network — the Settings screen's Network section.
export interface NetworkSettings {
  rendezvousServer: string;
  rendezvousServerName: string;
  stunUrl: string;
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
  allowRelay: boolean;
}

export interface DrsCore {
  // True while the UI runs on stand-in data rather than the real engine. The UI shows a
  // "Preview" badge whenever this is true, because every claim on screen has to be true.
  readonly isPreview: boolean;

  start(): void;
  stop(): void;
  // Applied to the next connect; a session already running keeps what it started with.
  configure(network: NetworkSettings): void;

  on<K extends keyof CoreEvents>(event: K, cb: (value: CoreEvents[K]) => void): () => void;

  connect(target: string, opts: { viewOnly: boolean }): string; // returns a session id
  disconnect(sessionId: string): void;

  // Normalised 0..1 coordinates over the remote desktop, which is what the wire carries.
  pointerMove(sessionId: string, x: number, y: number): void;
  pointerButton(sessionId: string, button: PointerButton, down: boolean): void;
  scroll(sessionId: string, dx: number, dy: number): void;
  // HID usage codes, as the desktop app sends them; text goes through `typeText`.
  key(sessionId: string, hidUsage: number, down: boolean): void;
  typeText(sessionId: string, text: string): void;
  sendCtrlAltDel(sessionId: string): void;

  // ---- sharing this phone ----
  startHosting(opts: { offerControl: boolean }): void;
  stopHosting(): void;
  stopShare(): void; // ends the current share, keeps listening
  openConsent(): void; // brings the request screen back if one is waiting
  accessibilityEnabled(): boolean;
  openAccessibilitySettings(): void;
  backgroundStatus(): BackgroundStatus;
  requestBatteryExemption(): void;
  openOverlaySettings(): void;
}
