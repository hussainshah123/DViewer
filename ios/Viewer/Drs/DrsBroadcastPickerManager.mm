// <DrsBroadcastPicker>: the system's broadcast button (RPSystemBroadcastPickerView), aimed at this
// app's ViewerBroadcast extension. Tapping it opens iOS's own "Screen Broadcast" sheet, where the
// person starts or stops sharing — an app cannot start a broadcast by itself.
//
// The system button's glyph is cleared and the button stretched over the whole view, so the React
// Native content drawn underneath is what the person sees and taps.

#import <React/RCTViewManager.h>
#import <ReplayKit/ReplayKit.h>

#import "DrsBroadcastShared.h"

@interface DrsBroadcastPicker : RPSystemBroadcastPickerView
@end

@implementation DrsBroadcastPicker

- (instancetype)initWithFrame:(CGRect)frame {
  if ((self = [super initWithFrame:frame])) {
    self.preferredExtension = DrsBroadcastExtension;
    self.showsMicrophoneButton = NO;
    self.backgroundColor = UIColor.clearColor;
  }
  return self;
}

- (void)layoutSubviews {
  [super layoutSubviews];
  for (UIView* v in self.subviews) {
    if ([v isKindOfClass:[UIButton class]]) {
      UIButton* b = (UIButton*)v;
      b.frame = self.bounds;
      [b setImage:nil forState:UIControlStateNormal];
      [b setImage:nil forState:UIControlStateHighlighted];
      [b setImage:nil forState:UIControlStateSelected];
      b.accessibilityLabel = @"Share screen";
    }
  }
}

@end

@interface DrsBroadcastPickerManager : RCTViewManager
@end

@implementation DrsBroadcastPickerManager

RCT_EXPORT_MODULE(DrsBroadcastPicker)

- (UIView*)view {
  return [[DrsBroadcastPicker alloc] initWithFrame:CGRectZero];
}

@end
