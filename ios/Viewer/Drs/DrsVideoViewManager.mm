// The remote desktop's picture on iOS: a plain UIView whose layer the native session draws into
// directly (drs_set_layer), so decoded frames never pass through JavaScript. The counterpart of
// android/app/src/main/java/com/viewer/drs/DrsVideoViewManager.kt, with the same name and the same
// one prop, so src/components/DrsVideoView.tsx works unchanged.

#import <React/RCTViewManager.h>
#import <UIKit/UIKit.h>

#include <DrsCore/drs_ios.h>

@interface DrsVideoView : UIView
@property(nonatomic, copy) NSString* session;
@end

@implementation DrsVideoView {
  int64_t _handle;
}

- (instancetype)initWithFrame:(CGRect)frame {
  if ((self = [super initWithFrame:frame])) {
    self.backgroundColor = UIColor.blackColor;
    self.layer.contentsGravity = kCAGravityResizeAspect;
    self.layer.magnificationFilter = kCAFilterLinear;
  }
  return self;
}

- (void)setSession:(NSString*)session {
  _session = [session copy];
  const int64_t next = session.longLongValue;
  if (next == _handle) {
    return;
  }
  if (_handle != 0) {
    drs_set_layer(_handle, nullptr);
  }
  _handle = next;
  [self attachIfOnScreen];
}

- (void)attachIfOnScreen {
  if (_handle != 0 && self.window != nil) {
    drs_set_layer(_handle, (__bridge void*)self.layer);
  }
}

- (void)didMoveToWindow {
  [super didMoveToWindow];
  if (self.window != nil) {
    [self attachIfOnScreen];
  } else if (_handle != 0) {
    drs_set_layer(_handle, nullptr); // off screen: the session keeps decoding, drawing pauses
  }
}

- (void)dealloc {
  if (_handle != 0) {
    drs_set_layer(_handle, nullptr);
  }
}

@end

@interface DrsVideoViewManager : RCTViewManager
@end

@implementation DrsVideoViewManager

RCT_EXPORT_MODULE()

- (UIView*)view {
  return [[DrsVideoView alloc] init];
}

RCT_EXPORT_VIEW_PROPERTY(session, NSString)

@end
