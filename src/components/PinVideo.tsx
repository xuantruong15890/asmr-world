import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet } from 'react-native';

import { VIDEO_FRAME_ASPECT, VIDEO_FRAME_MAX_WIDTH } from '@/constants/interests';
import { theme } from '@/theme';

/** The big video on a pin page. Starts muted (spec), viewers can unmute with the controls. */
export function PinVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={pinMediaStyle.frame} contentFit="cover" nativeControls />;
}

export const pinMediaStyle = StyleSheet.create({
  frame: {
    // One frame size for every video: 3:4 portrait, filled edge to edge (no purple bars).
    width: '100%',
    maxWidth: VIDEO_FRAME_MAX_WIDTH,
    alignSelf: 'center',
    aspectRatio: VIDEO_FRAME_ASPECT,
    borderRadius: theme.radii.card,
    backgroundColor: theme.colors.plum,
    overflow: 'hidden',
  },
});
