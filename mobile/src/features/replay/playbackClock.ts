import { useSyncExternalStore } from 'react';

// The video's current time, kept outside React state.
//
// During playback the time changes on every display frame. Holding it in the
// replay screen's state would re-render the whole screen (video, controls,
// stroke list) 60 times a second. Instead, each piece that depends on time
// subscribes to just the slice it needs: the skeleton reads the exact time,
// the clock label only changes every tenth of a second, and the stroke
// indicator only changes when another stroke comes on screen.
export type PlaybackClock = {
  get: () => number;
  set: (timeMs: number) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createPlaybackClock(): PlaybackClock {
  let current = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (timeMs) => {
      if (timeMs === current) {
        return;
      }
      current = timeMs;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// Re-renders the caller only when `select(time)` changes. `select` must return
// a primitive (number, string, boolean or null) so equal values compare equal.
export function useClockValue<T extends number | string | boolean | null>(
  clock: PlaybackClock,
  select: (timeMs: number) => T,
): T {
  return useSyncExternalStore(clock.subscribe, () => select(clock.get()));
}
