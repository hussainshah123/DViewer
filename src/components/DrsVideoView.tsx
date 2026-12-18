// The remote desktop's picture from the native engine: an Android SurfaceView the C++ session
// draws into directly. Frames never cross into JavaScript.

import { requireNativeComponent, type ViewProps } from 'react-native';

interface Props extends ViewProps {
  session: string;
}

export const DrsVideoView = requireNativeComponent<Props>('DrsVideoView');
