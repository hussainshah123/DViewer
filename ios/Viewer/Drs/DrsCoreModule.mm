// The DrsCore native module on iOS: the same JavaScript surface as the Android module
// (android/app/src/main/java/com/viewer/drs/DrsModule.kt), backed by DrsCore.xcframework — the
// desktop's C++ core built for iPhone. This file only translates; the session, the handshake and the
// transport all live in the core.
//
// Viewer only. iOS lets no app share the whole screen or control other apps without a ReplayKit
// extension and its own consent sheet, which this build does not ship, so every hosting call is a
// no-op and hostState() reports sharing as unavailable.

#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <UIKit/UIKit.h>

#include <DrsCore/drs_ios.h>

#include <string>
#include <vector>

@interface DrsCoreModule : RCTEventEmitter <RCTBridgeModule>
@end

// The module the core's events go to. Core threads call drsOnEvent(); it hops to the main queue and
// forwards only while JavaScript is listening.
static __weak DrsCoreModule* gModule = nil;
static BOOL gHasListeners = NO;

static void drsOnEvent(void*, int64_t session, const char* type, const char* json) {
  NSString* s = [NSString stringWithFormat:@"%lld", session];
  NSString* t = [NSString stringWithUTF8String:type ?: ""];
  NSString* j = [NSString stringWithUTF8String:json ?: "{}"];
  dispatch_async(dispatch_get_main_queue(), ^{
    DrsCoreModule* m = gModule;
    if (m != nil && gHasListeners) {
      [m sendEventWithName:@"drsEvent" body:@{@"session" : s, @"type" : t, @"json" : j}];
    }
  });
}

static int64_t handleOf(NSString* session) {
  return session.longLongValue;
}

@implementation DrsCoreModule {
  dispatch_queue_t _queue;
}

RCT_EXPORT_MODULE(DrsCore)

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (instancetype)init {
  if ((self = [super init])) {
    // One serial queue: disconnect joins a render thread and must not block the JS thread.
    _queue = dispatch_queue_create("com.viewer.drs.module", DISPATCH_QUEUE_SERIAL);
    gModule = self;
  }
  return self;
}

- (dispatch_queue_t)methodQueue {
  return _queue;
}

- (NSArray<NSString*>*)supportedEvents {
  return @[ @"drsEvent" ];
}

- (void)startObserving {
  gHasListeners = YES;
}

- (void)stopObserving {
  gHasListeners = NO;
}

// ---- viewer ------------------------------------------------------------------------------------

RCT_EXPORT_METHOD(init : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject) {
  static NSString* identity = nil;
  if (identity == nil) {
    // The app's sandbox is HOME, so the device key and address live in its private storage. The
    // trusted roots ship in the bundle: OpenSSL cannot read the iOS trust store.
    NSString* ca = [[NSBundle mainBundle] pathForResource:@"cacert" ofType:@"pem"] ?: @"";
    char* json = drs_init(NSHomeDirectory().fileSystemRepresentation, ca.fileSystemRepresentation,
                          drsOnEvent, nullptr);
    identity = json != nullptr ? [NSString stringWithUTF8String:json] : @"{}";
    drs_free(json);
  }
  resolve(identity);
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(connect : (NSString*)target requestControl : (BOOL)requestControl server : (NSString*)server serverName : (NSString*)serverName ice : (NSArray<NSString*>*)ice allowRelay : (BOOL)allowRelay) {
  std::vector<std::string> keep;
  keep.reserve(ice.count);
  for (NSString* s in ice) {
    keep.emplace_back(s.UTF8String ?: "");
  }
  std::vector<const char*> flat;
  flat.reserve(keep.size());
  for (const std::string& s : keep) {
    flat.push_back(s.c_str());
  }
  const int64_t h = drs_connect(target.UTF8String ?: "", requestControl, server.UTF8String ?: "",
                                serverName.UTF8String ?: "", flat.data(),
                                static_cast<int>(flat.size()), allowRelay);
  return h > 0 ? [NSString stringWithFormat:@"%lld", h] : @"";
}

RCT_EXPORT_METHOD(disconnect : (NSString*)session) {
  drs_disconnect(handleOf(session));
}

RCT_EXPORT_METHOD(pointerMove : (NSString*)session x : (double)x y : (double)y) {
  drs_pointer_move(handleOf(session), x, y);
}

RCT_EXPORT_METHOD(pointerButton : (NSString*)session button : (NSInteger)button down : (BOOL)down) {
  drs_pointer_button(handleOf(session), static_cast<int>(button), down);
}

RCT_EXPORT_METHOD(scroll : (NSString*)session dx : (double)dx dy : (double)dy) {
  drs_scroll(handleOf(session), dx, dy);
}

RCT_EXPORT_METHOD(key : (NSString*)session usage : (NSInteger)usage down : (BOOL)down) {
  drs_key(handleOf(session), static_cast<int>(usage), down);
}

RCT_EXPORT_METHOD(typeText : (NSString*)session text : (NSString*)text) {
  drs_type_text(handleOf(session), text.UTF8String);
}

// ---- sharing this phone: not on iOS ------------------------------------------------------------

RCT_EXPORT_METHOD(hostEnable : (BOOL)offerControl server : (NSString*)server serverName : (NSString*)serverName ice : (NSArray*)ice allowRelay : (BOOL)allowRelay) {
}

RCT_EXPORT_METHOD(hostDisable) {
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(hostState) {
  return @"{\"available\":false,\"enabled\":false,\"listening\":false,\"sharingWith\":null,"
         @"\"control\":false,\"pointerActive\":false,\"keyboardActive\":false,\"error\":null,"
         @"\"pendingRequest\":false}";
}

RCT_EXPORT_METHOD(hostStopShare) {
}

RCT_EXPORT_METHOD(openConsent) {
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(accessibilityEnabled) {
  return @NO;
}

RCT_EXPORT_METHOD(openAccessibilitySettings) {
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(backgroundStatus) {
  return @"{\"battery\":true,\"overlay\":true,\"notifications\":true}";
}

RCT_EXPORT_METHOD(requestBatteryExemption) {
}

RCT_EXPORT_METHOD(openOverlaySettings) {
}

RCT_EXPORT_METHOD(openAppSettings) {
  dispatch_async(dispatch_get_main_queue(), ^{
    NSURL* url = [NSURL URLWithString:UIApplicationOpenSettingsURLString];
    [[UIApplication sharedApplication] openURL:url options:@{} completionHandler:nil];
  });
}

@end
