import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { DominantHand } from '../analysis/types';

// The few choices the app remembers between launches. Stored only on this
// device; losing them is harmless, so storage errors fall back to the defaults.
export type Preferences = {
  dominantHand: DominantHand;
  // "Don't show again" on the filming guide.
  hidesFilmingGuide: boolean;
};

const STORAGE_KEY = 'preferences.v1';

let current: Preferences = { dominantHand: 'right', hidesFilmingGuide: false };
// Fields changed before the stored values arrived must not be overwritten by them.
const changed = new Set<keyof Preferences>();
const listeners = new Set<() => void>();

function publish(next: Preferences) {
  current = next;
  listeners.forEach((listener) => listener());
}

async function load() {
  try {
    const stored: unknown = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}');
    if (!stored || typeof stored !== 'object') {
      return;
    }
    const { dominantHand, hidesFilmingGuide } = stored as Record<string, unknown>;
    const next = { ...current };
    if (!changed.has('dominantHand') && (dominantHand === 'left' || dominantHand === 'right')) {
      next.dominantHand = dominantHand;
    }
    if (!changed.has('hidesFilmingGuide') && typeof hidesFilmingGuide === 'boolean') {
      next.hidesFilmingGuide = hidesFilmingGuide;
    }
    publish(next);
  } catch {
    // Keep the defaults.
  }
}

const loaded = load();

export function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
  changed.add(key);
  publish({ ...current, [key]: value });
  // After loading, so a quick tap cannot save defaults over stored choices.
  loaded.then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current))).catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, () => current);
}
