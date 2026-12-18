import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';
import { core } from '../core';
import type { ConnectionState, CoreEvents, HostingState, Peer, SessionSnapshot } from '../core/types';

// One store for the whole app: persisted settings and recent machines, live engine state, and the
// open sessions. Screens read from here; only this file talks to the engine's event stream.

export type Scaling = 'fit' | 'actual' | 'stretch';
export type InputMode = 'touch' | 'trackpad';
export type ViewMode = 'tiles' | 'compact' | 'list';

export interface Settings {
  scaling: Scaling;
  showStatistics: boolean;
  requestControl: boolean;
  inputMode: InputMode;
  haptics: boolean;
  viewMode: ViewMode;
  rendezvousServer: string;
  rendezvousServerName: string;
  stunUrl: string;
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
  allowRelay: boolean;
  // Sharing this phone: whether a computer may ask for control. The on/off switch itself lives in
  // the Android service (HostingState.enabled), because its notification can turn it off too.
  offerControl: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  scaling: 'fit',
  showStatistics: false,
  requestControl: true,
  inputMode: 'trackpad',
  haptics: true,
  viewMode: 'tiles',
  rendezvousServer: 'wss://dveiwer.2-25-114-216.nip.io/drs-ws',
  rendezvousServerName: '',
  stunUrl: '',
  turnUrl: '',
  turnUsername: '',
  turnCredential: '',
  allowRelay: true,
  offerControl: true,
};

const SETTINGS_KEY = 'drs.settings.v2'; // v2: the rendezvous server is filled in by default
const RECENT_KEY = 'drs.recent.v1';

interface AppStateValue {
  isPreview: boolean;
  settings: Settings;
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  resetSettings: () => void;
  identity: CoreEvents['identity'];
  rendezvous: ConnectionState;
  discovery: CoreEvents['discovery'];
  recent: Peer[];
  forgetRecent: (target: string) => void;
  sessions: SessionSnapshot[];
  openSession: (target: string) => string;
  closeSession: (id: string) => void;
  hosting: HostingState;
  stopSharing: () => void;
  setSharing: (on: boolean, offerControl: boolean) => void;
}

const Ctx = createContext<AppStateValue | null>(null);

const TILES: Peer['tile'][] = ['navy', 'magenta', 'steel', 'amber', 'lavender', 'rust'];

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [recent, setRecent] = useState<Peer[]>([]);
  const [identity, setIdentity] = useState<CoreEvents['identity']>(null);
  const [rendezvous, setRendezvous] = useState<ConnectionState>('offline');
  const [discovery, setDiscovery] = useState<CoreEvents['discovery']>({
    listening: false,
    peers: [],
    unavailableReason: '',
  });
  const [sessions, setSessions] = useState<SessionSnapshot[]>([]);
  const [hosting, setHosting] = useState<HostingState>({
    available: !core.isPreview,
    enabled: false,
    listening: false,
    pendingRequest: false,
    control: false,
    pointerActive: false,
    keyboardActive: false,
  });
  const loaded = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const [s, r] = await Promise.all([AsyncStorage.getItem(SETTINGS_KEY), AsyncStorage.getItem(RECENT_KEY)]);
        if (s) {
          setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(s) });
        }
        if (r) {
          setRecent(JSON.parse(r));
        }
      } finally {
        loaded.current = true;
      }
    })();
  }, []);

  useEffect(() => {
    if (loaded.current) {
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }
  }, [settings]);
  useEffect(() => {
    if (loaded.current) {
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    }
  }, [recent]);

  useEffect(() => {
    core.configure({
      rendezvousServer: settings.rendezvousServer,
      rendezvousServerName: settings.rendezvousServerName,
      stunUrl: settings.stunUrl,
      turnUrl: settings.turnUrl,
      turnUsername: settings.turnUsername,
      turnCredential: settings.turnCredential,
      allowRelay: settings.allowRelay,
    });
  }, [settings]);

  useEffect(() => {
    const subs = [
      core.on('identity', setIdentity),
      core.on('rendezvous', setRendezvous),
      core.on('discovery', setDiscovery),
      core.on('hosting', setHosting),
      core.on('session', snap =>
        setSessions(prev => {
          const i = prev.findIndex(p => p.id === snap.id);
          if (i < 0) {
            return [...prev, snap];
          }
          const next = [...prev];
          next[i] = snap;
          return next;
        }),
      ),
    ];
    core.start();
    return () => {
      subs.forEach(u => u());
      core.stop();
    };
  }, []);

  // Record a machine as recent once a session to it actually connects.
  useEffect(() => {
    for (const s of sessions) {
      if (s.phase !== 'connected' || !/^\d{10}$/.test(s.target)) {
        continue;
      }
      setRecent(prev => {
        const existing = prev.find(p => p.target === s.target);
        const entry: Peer = {
          target: s.target,
          hostName: s.hostName,
          os: existing?.os ?? 'windows',
          tile: existing?.tile ?? TILES[parseInt(s.target.slice(-2), 10) % TILES.length],
          online: true,
          lastSeen: Date.now(),
        };
        if (existing && existing.lastSeen && Date.now() - existing.lastSeen < 5000) {
          return prev;
        }
        return [entry, ...prev.filter(p => p.target !== s.target)].slice(0, 30);
      });
    }
  }, [sessions]);

  const setSetting = useCallback(<K extends keyof Settings>(k: K, v: Settings[K]) => {
    setSettings(prev => ({ ...prev, [k]: v }));
  }, []);

  const value = useMemo<AppStateValue>(
    () => ({
      isPreview: core.isPreview,
      settings,
      setSetting,
      resetSettings: () => setSettings(DEFAULT_SETTINGS),
      identity,
      rendezvous,
      discovery,
      recent,
      forgetRecent: t => setRecent(prev => prev.filter(p => p.target !== t)),
      sessions,
      openSession: target => core.connect(target, { viewOnly: !settings.requestControl }),
      closeSession: id => {
        core.disconnect(id);
        setSessions(prev => prev.filter(s => s.id !== id));
      },
      hosting,
      // Ends the current share; the phone keeps listening (turn the switch off to stop that).
      stopSharing: () => core.stopShare(),
      setSharing: (on, offerControl) => {
        if (on) {
          if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
            // The sharing notification is how the phone keeps saying it is shared; ask to show it.
            PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never).catch(() => {});
          }
          core.startHosting({ offerControl });
        } else {
          core.stopHosting();
        }
      },
    }),
    [settings, setSetting, identity, rendezvous, discovery, recent, sessions, hosting],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppStateValue {
  const v = useContext(Ctx);
  if (!v) {
    throw new Error('useApp outside AppStateProvider');
  }
  return v;
}
