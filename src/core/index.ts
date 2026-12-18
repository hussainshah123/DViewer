// Picks the engine. When the native DrsCore module (the desktop C++ core, built for Android) is
// linked into the app it is used; otherwise the clearly labelled preview stands in.

import { makeNativeCore } from './nativeCore';
import { previewCore } from './previewCore';
import type { DrsCore } from './types';

export const core: DrsCore = makeNativeCore() ?? previewCore;
export type { DrsCore } from './types';
