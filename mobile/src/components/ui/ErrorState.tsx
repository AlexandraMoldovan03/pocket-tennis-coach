import Feather from '@expo/vector-icons/Feather';

import { Button } from './Button';
import { EmptyState } from './EmptyState';

type ErrorStateProps = {
  message: string;
  title?: string;
  icon?: keyof typeof Feather.glyphMap;
  onRetry?: () => void;
  retryLabel?: string;
  layout?: 'inline' | 'centered';
};

// A failed load, with a retry action when one makes sense. The message comes
// from the client layer and already says what went wrong.
export function ErrorState({
  message,
  title,
  icon = 'wifi-off',
  onRetry,
  retryLabel = 'Try Again',
  layout = 'centered',
}: ErrorStateProps) {
  return (
    <EmptyState
      title={title}
      message={message}
      icon={icon}
      layout={layout}
      action={onRetry ? <Button variant="secondary" label={retryLabel} icon="refresh-cw" onPress={onRetry} /> : undefined}
    />
  );
}
