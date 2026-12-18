/**
 * DViewer for Android — the mobile viewer for Desktop Remote Solution.
 *
 * Screen switching follows the desktop's Main.qml: the brand tab is home, each open session is a
 * tab, and settings sit on their own screen. A live session goes full-bleed and hides the header;
 * its own toolbar has the way back.
 */

import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Header, type Screen } from './src/components/Header';
import { NetworkBackdrop } from './src/components/NetworkBackdrop';
import { SharingBar } from './src/components/SharingBar';
import { LauncherScreen } from './src/screens/LauncherScreen';
import { SessionScreen } from './src/screens/SessionScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { AppStateProvider, useApp } from './src/state/AppState';
import { palette } from './src/theme/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <AppStateProvider>
        <Shell />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const app = useApp();
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [screen, setScreen] = useState<Screen>({ kind: 'launcher' });

  const session =
    screen.kind === 'session'
      ? app.sessions.find(s => s.id === screen.id)
      : undefined;
  const live = session?.phase === 'connected';

  // A session tab that no longer exists (closed elsewhere) falls back to home.
  useEffect(() => {
    if (screen.kind === 'session' && !session) {
      setScreen({ kind: 'launcher' });
    }
  }, [screen, session]);

  // Android back: from a session or settings, go home; from home, leave the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen.kind !== 'launcher') {
        setScreen({ kind: 'launcher' });
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [screen]);

  const closeSession = (id: string) => {
    app.closeSession(id);
    if (screen.kind === 'session' && screen.id === id) {
      setScreen({ kind: 'launcher' });
    }
  };

  return (
    <View style={[styles.root, { paddingTop: live ? 0 : insets.top }]}>
      {!live && (
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={styles.radar}
        >
          <NetworkBackdrop
            width={win.width}
            height={win.height}
            active={app.discovery.listening || app.hosting.listening}
          />
        </View>
      )}
      <SharingBar />
      {!live && (
        <Header
          screen={screen}
          sessions={app.sessions}
          onSelect={setScreen}
          onCloseSession={closeSession}
        />
      )}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {screen.kind === 'launcher' && (
          <LauncherScreen
            onConnect={target => {
              // Reuse an open session to the same machine rather than dialling it twice.
              const open = app.sessions.find(
                s =>
                  s.target === target &&
                  s.phase !== 'ended' &&
                  s.phase !== 'failed',
              );
              setScreen({
                kind: 'session',
                id: open ? open.id : app.openSession(target),
              });
            }}
          />
        )}
        {screen.kind === 'settings' && (
          <SettingsScreen onDone={() => setScreen({ kind: 'launcher' })} />
        )}
        {screen.kind === 'session' && session && (
          <SessionScreen
            session={session}
            onClose={() => closeSession(session.id)}
            onHome={() => setScreen({ kind: 'launcher' })}
          />
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.canvas },
  // Behind everything, faint, so it reads as atmosphere and never competes with the cards.
  radar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.7,
  },
});
