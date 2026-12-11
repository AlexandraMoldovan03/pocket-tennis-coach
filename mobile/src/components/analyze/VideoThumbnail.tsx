import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, View } from 'react-native';

import { colors } from '../../theme/colors';
import { radius } from '../../theme/spacing';

type VideoThumbnailProps = {
  uri: string;
  width: number;
  height: number;
};

// A still of the clip's first frame: the player loads the local file but never plays.
export function VideoThumbnail({ uri, width, height }: VideoThumbnailProps) {
  const player = useVideoPlayer(uri, (newPlayer) => {
    newPlayer.muted = true;
  });
  return (
    <View style={[styles.frame, { width, height }]} accessibilityElementsHidden>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    borderRadius: radius.sm,
    backgroundColor: colors.videoBackground,
  },
});
