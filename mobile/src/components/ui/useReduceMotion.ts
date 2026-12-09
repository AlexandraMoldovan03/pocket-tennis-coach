import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// Follows the system Reduce Motion setting, including changes while the app is open.
export function useReduceMotion(): boolean {
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    let isActive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (isActive) {
        setIsEnabled(value);
      }
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setIsEnabled);
    return () => {
      isActive = false;
      subscription.remove();
    };
  }, []);

  return isEnabled;
}
