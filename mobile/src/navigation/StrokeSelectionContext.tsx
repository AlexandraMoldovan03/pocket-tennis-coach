import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import type { StrokeSelection } from '../features/sessions/types';

// Strokes chosen for the key-moment comparison. They live above the navigator so
// the choice survives leaving the picker and moving between sessions; starting a
// new analysis clears them.
type StrokeSelectionValue = {
  selection: StrokeSelection[];
  setSelection: (selection: StrokeSelection[]) => void;
};

const StrokeSelectionContext = createContext<StrokeSelectionValue | null>(null);

export function StrokeSelectionProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<StrokeSelection[]>([]);
  const value = useMemo(() => ({ selection, setSelection }), [selection]);
  return <StrokeSelectionContext.Provider value={value}>{children}</StrokeSelectionContext.Provider>;
}

export function useStrokeSelection(): StrokeSelectionValue {
  const value = useContext(StrokeSelectionContext);
  if (!value) {
    throw new Error('useStrokeSelection must be used inside StrokeSelectionProvider');
  }
  return value;
}
