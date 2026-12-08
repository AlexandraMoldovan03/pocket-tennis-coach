import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { KeyMoment } from '../features/analysis/types';
import { keyFrameUrl } from '../features/sessions/sessionsClient';
import { colors } from '../theme/colors';
import { radius } from '../theme/spacing';

type KeyFrameImageProps = {
  sessionId: string;
  strokeNumber: number;
  moment: KeyMoment;
  // Sets the size; the image keeps the server's 4:5 portrait aspect.
  style?: StyleProp<ViewStyle>;
  borderColor?: string;
};

// One key-moment still (video crop with the detected skeleton), served by the
// local analysis server. Shows a placeholder when there is no image.
export function KeyFrameImage({ sessionId, strokeNumber, moment, style, borderColor }: KeyFrameImageProps) {
  const [failed, setFailed] = useState(false);
  const uri = moment.hasImage ? keyFrameUrl(sessionId, strokeNumber, moment.moment) : null;

  return (
    <View
      style={[styles.frame, borderColor ? { borderColor, borderWidth: 2 } : null, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${moment.label}, stroke ${strokeNumber}`}
    >
      {uri && !failed ? (
        <Image source={{ uri }} style={styles.image} resizeMode="cover" onError={() => setFailed(true)} />
      ) : (
        <View style={styles.placeholder}>
          <Feather name="image" size={20} color={colors.textTertiary} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    aspectRatio: 4 / 5,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
