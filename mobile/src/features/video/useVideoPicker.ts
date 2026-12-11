import { useCallback, useRef, useState } from 'react';

import type { LocalVideo } from './types';
import { pickVideo } from './videoPicker';

// Opens the system video picker once at a time. Resolves to the chosen video, or
// null when the user canceled or picking failed (the error is kept for display).
export function useVideoPicker() {
  const [isPicking, setIsPicking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Guards against a second tap opening the library twice before state updates.
  const isPickingRef = useRef(false);

  const pick = useCallback(async (): Promise<LocalVideo | null> => {
    if (isPickingRef.current) {
      return null;
    }
    isPickingRef.current = true;
    setIsPicking(true);
    setErrorMessage(null);

    const result = await pickVideo();

    isPickingRef.current = false;
    setIsPicking(false);
    if (result.status === 'error') {
      setErrorMessage(result.message);
    }
    return result.status === 'selected' ? result.video : null;
  }, []);

  return { pick, isPicking, errorMessage };
}
