import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// The system's "remove animations" setting. Under it the radar's ambient loops stop entirely and
// every interaction duration drops to zero, as on the desktop.
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(v => alive && setReduced(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
