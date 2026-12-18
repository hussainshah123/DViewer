// The DrsCore native module on iOS: the same JavaScript surface as the Android module
// (android/app/src/main/java/com/viewer/drs/DrsModule.kt), backed by DrsCore.xcframework — the
// desktop's C++ core built for iPhone. This file only translates; the session, the handshake and the
// transport all live in the core.
//
// Sharing this iPhone is the ViewerBroadcast extension's job (ReplayKit, view only: iOS lets no app
// control other apps). This module only hands it the network settings and relays its state, both
// through the App Group (DrsBroadcastShared.h). Its consent requests are answered by the person, in
// DrsBroadcastConsent.mm — never here.
//
// THE LOBBY. A broadcast cannot be started by an app, only by the person, so when somebody dials
// this iPhone while it is not broadcasting there is nothing to show them. While the app is open and
// no broadcast runs, the lobby holds the address instead; a viewer who dials it raises an alert here
// offering to start the broadcast. The lobby NEVER lets anyone in — it has no screen to show, and it
// never calls drs_host_answer(…, true). It refuses every request: with "Not now", or with "the
// iPhone is starting its broadcast, connect again", after which the viewer dials the extension and
// is asked about once more. iOS suspends a backgrounded app, so the lobby only runs while the app is
// in front.

#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <ReplayKit/ReplayKit.h>
#import <UIKit/UIKit.h>

#include <DrsCore/drs_ios.h>

#import "DrsBroadcastShared.h"

#include <atomic>
#include <string>
#include <vector>

@interface DrsCoreModule : RCTEventEmitter <RCTBridgeModule>
@end

// The module the core's events go to. Core threads call drsOnEvent(); it hops to the main queue and
// forwards only while JavaScript is listening.
static __weak DrsCoreModule* gModule = nil;
static BOOL gHasListeners = NO;

static std::atomic<int64_t> gLobby{0}; // the lobby's host handle, 0 when not holding the address
static void lobbyEvent(int64_t handle, NSString* type, NSString* json);
static void lobbyUpdate(void);

static void drsOnEvent(void*, int64_t session, const char* type, const char* json) {
  NSString* s = [NSString stringWithFormat:@"%lld", session];
  NSString* t = [NSString stringWithUTF8String:type ?: ""];
  NSString* j = [NSString stringWithUTF8String:json ?: "{}"];
  if (session != 0 && session == gLobby.load()) {
    dispatch_async(dispatch_get_main_queue(), ^{
      lobbyEvent(session, t, j);
    });
    return;
  }
  dispatch_async(dispatch_get_main_queue(), ^{
    DrsCoreModule* m = gModule;
    if (m != nil && gHasListeners) {
      [m sendEventWithName:@"drsEvent" body:@{@"session" : s, @"type" : t, @"json" : j}];
    }
  });
}

static NSString* broadcastState(void) {
  NSString* s = [[[NSUserDefaults alloc] initWithSuiteName:DrsAppGroup] stringForKey:DrsBroadcastStateKey];
  if (s != nil && [s containsString:@"\"listening\":true"] && !DrsBroadcastAlive()) {
    s = nil; // left behind by an extension that was killed: not live
  }
  return s ?: @"{\"enabled\":false,\"listening\":false,\"sharingWith\":null,\"control\":false,"
              @"\"pointerActive\":false,\"keyboardActive\":false,\"error\":null,"
              @"\"pendingRequest\":false}";
}

// The extension published new state: pass it on as the "host" session, as Android's service does.
static void drsOnBroadcastState(CFNotificationCenterRef, void*, CFNotificationName, const void*,
                                CFDictionaryRef) {
  dispatch_async(dispatch_get_main_queue(), ^{
    lobbyUpdate();
    DrsCoreModule* m = gModule;
    if (m != nil && gHasListeners) {
      [m sendEventWithName:@"drsEvent"
                      body:@{@"session" : @"host", @"type" : @"state", @"json" : broadcastState()}];
    }
  });
}

// ---- core start-up, shared by the module and the lobby ---------------------------------------------

static NSString* ensureInit(void) {
  static NSString* identity = nil;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    // HOME is the App Group container, so the device key and address are the ones the broadcast
    // extension registers with — the address shown here is the one viewers dial. It is still
    // private to this app and its extension. The trusted roots ship in the bundle: OpenSSL cannot
    // read the iOS trust store.
    NSURL* group =
        [[NSFileManager defaultManager] containerURLForSecurityApplicationGroupIdentifier:DrsAppGroup];
    NSString* home = group.path ?: NSHomeDirectory();
    NSString* ca = [[NSBundle mainBundle] pathForResource:@"cacert" ofType:@"pem"] ?: @"";
    char* json = drs_init(home.fileSystemRepresentation, ca.fileSystemRepresentation, drsOnEvent,
                          nullptr);
    identity = json != nullptr ? [NSString stringWithUTF8String:json] : @"{}";
    drs_free(json);
    if (group != nil) {
      NSString* caches = [group.path stringByAppendingPathComponent:@"Library/Caches"];
      [[NSFileManager defaultManager] createDirectoryAtPath:caches withIntermediateDirectories:YES attributes:nil error:nil];
      drs_set_log_file([caches stringByAppendingPathComponent:@"app.log"].fileSystemRepresentation);
    }
  });
  return identity;
}

// ---- the lobby -------------------------------------------------------------------------------------

static dispatch_queue_t lobbyQueue(void) {
  static dispatch_queue_t q;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    q = dispatch_queue_create("com.viewer.drs.lobby", DISPATCH_QUEUE_SERIAL);
  });
  return q;
}

static BOOL gAppActive = NO;                // main thread
// Main thread. After "Share screen" the lobby stays away while the broadcast starts, so it cannot
// grab the address back in the gap between the sheet closing and the extension registering.
static CFAbsoluteTime gLobbyQuietUntil = 0;
static UIAlertController* gLobbyAlert = nil; // main thread: the open "wants to watch" alert

static void lobbyStop(void) {
  dispatch_async(lobbyQueue(), ^{
    if (gLobby.exchange(0) != 0) {
      drs_log("lobby: letting go of the address");
      drs_host_stop();
    }
  });
}

static void lobbyStart(void) {
  dispatch_async(lobbyQueue(), ^{
    if (gLobby.load() != 0 || DrsBroadcastAlive()) {
      return; // already holding it, or the broadcast is: never take the address from it
    }
    NSDictionary* cfg =
        [[[NSUserDefaults alloc] initWithSuiteName:DrsAppGroup] dictionaryForKey:DrsBroadcastConfigKey];
    NSString* server = cfg[@"server"] ?: @"";
    if (server.length == 0) {
      return; // nowhere to register: viewers could not find the lobby anyway
    }
    ensureInit();
    std::vector<std::string> keep;
    for (NSString* s in (NSArray*)(cfg[@"ice"] ?: @[])) {
      keep.emplace_back(s.UTF8String ?: "");
    }
    std::vector<const char*> flat;
    for (const std::string& s : keep) {
      flat.push_back(s.c_str());
    }
    drs_log("lobby: holding the address while the app is open and nothing is broadcast");
    gLobby.store(drs_host_start(server.UTF8String, [cfg[@"serverName"] ?: @"" UTF8String],
                                flat.data(), static_cast<int>(flat.size()),
                                [cfg[@"allowRelay"] boolValue]));
  });
}

// Main thread. Holds the address exactly while the app is in front and no broadcast holds it.
static void lobbyUpdate(void) {
  if (gAppActive && !DrsBroadcastAlive() && CFAbsoluteTimeGetCurrent() >= gLobbyQuietUntil) {
    lobbyStart();
  } else {
    lobbyStop();
  }
}

static UIViewController* topController(void) {
  for (UIScene* scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) {
      continue;
    }
    for (UIWindow* w in ((UIWindowScene*)scene).windows) {
      if (w.rootViewController != nil) {
        UIViewController* vc = w.rootViewController;
        while (vc.presentedViewController != nil) {
          vc = vc.presentedViewController;
        }
        return vc;
      }
    }
  }
  return nil;
}

// Opens iOS's "Screen Broadcast" sheet with this app's extension chosen: the person still has to
// press Start Broadcast there.
static void openBroadcastSheet(void) {
  UIViewController* top = topController();
  if (top == nil) {
    return;
  }
  RPSystemBroadcastPickerView* picker =
      [[RPSystemBroadcastPickerView alloc] initWithFrame:CGRectMake(0, 0, 1, 1)];
  picker.preferredExtension = DrsBroadcastExtension;
  picker.showsMicrophoneButton = NO;
  picker.alpha = 0.011;
  [top.view addSubview:picker];
  for (UIView* v in picker.subviews) {
    if ([v isKindOfClass:[UIButton class]]) {
      [(UIButton*)v sendActionsForControlEvents:UIControlEventTouchUpInside];
    }
  }
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 30 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    [picker removeFromSuperview];
  });
}

static void lobbyEvent(int64_t handle, NSString* type, NSString* json) {
  if (![type isEqualToString:@"stats"]) {
    drs_log([NSString stringWithFormat:@"lobby event %@ %@", type, json].UTF8String);
  }
  if (![type isEqualToString:@"consent"]) {
    return;
  }
  if (gLobbyAlert != nil) {
    drs_host_decline(handle, "The iPhone is answering another request. Try again in a moment.");
    return;
  }
  NSDictionary* d = [NSJSONSerialization JSONObjectWithData:[json dataUsingEncoding:NSUTF8StringEncoding]
                                                    options:0
                                                      error:nil];
  NSString* who = DrsGroupAddress([d isKindOfClass:[NSDictionary class]] ? d[@"address"] : nil);
  UIAlertController* alert = [UIAlertController
      alertControllerWithTitle:@"Someone wants to watch your screen"
                       message:[NSString stringWithFormat:@"%@ is asking to see this iPhone (view only). "
                                                          @"Share your screen to let them in — they "
                                                          @"connect again and you allow them once more.",
                                                          who]
                preferredStyle:UIAlertControllerStyleAlert];
  [alert addAction:[UIAlertAction actionWithTitle:@"Not now"
                                            style:UIAlertActionStyleCancel
                                          handler:^(UIAlertAction*) {
                                            gLobbyAlert = nil;
                                            drs_host_answer(handle, false);
                                          }]];
  [alert addAction:[UIAlertAction
                       actionWithTitle:@"Share screen"
                                 style:UIAlertActionStyleDefault
                               handler:^(UIAlertAction*) {
                                 gLobbyAlert = nil;
                                 gLobbyQuietUntil = CFAbsoluteTimeGetCurrent() + 20;
                                 dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 21 * NSEC_PER_SEC),
                                                dispatch_get_main_queue(), ^{
                                                  lobbyUpdate();
                                                });
                                 drs_host_decline(handle,
                                                  "The iPhone is starting its screen broadcast. "
                                                  "Connect again in a few seconds.");
                                 // Give the refusal a moment on the wire, then free the address
                                 // for the broadcast.
                                 dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC),
                                                dispatch_get_main_queue(), ^{
                                                  lobbyStop();
                                                });
                                 openBroadcastSheet();
                               }]];
  gLobbyAlert = alert;
  [topController() presentViewController:alert animated:YES completion:nil];
  // Unanswered is a no, as everywhere else.
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 60 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    if (gLobbyAlert == alert) {
      gLobbyAlert = nil;
      [alert dismissViewControllerAnimated:YES completion:nil];
      drs_host_answer(handle, false);
    }
  });
}

static void drsOnBroadcastStarting(CFNotificationCenterRef, void*, CFNotificationName, const void*,
                                   CFDictionaryRef) {
  lobbyStop();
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
    static dispatch_once_t once;
    dispatch_once(&once, ^{
      CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(), nullptr,
                                      drsOnBroadcastState,
                                      (__bridge CFStringRef)DrsBroadcastStateNote, nullptr,
                                      CFNotificationSuspensionBehaviorDeliverImmediately);
      CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(), nullptr,
                                      drsOnBroadcastStarting,
                                      (__bridge CFStringRef)DrsBroadcastStartingNote, nullptr,
                                      CFNotificationSuspensionBehaviorDeliverImmediately);
      NSNotificationCenter* nc = [NSNotificationCenter defaultCenter];
      [nc addObserverForName:UIApplicationDidBecomeActiveNotification
                      object:nil
                       queue:[NSOperationQueue mainQueue]
                  usingBlock:^(NSNotification*) {
                    gAppActive = YES;
                    lobbyUpdate();
                  }];
      [nc addObserverForName:UIApplicationDidEnterBackgroundNotification
                      object:nil
                       queue:[NSOperationQueue mainQueue]
                  usingBlock:^(NSNotification*) {
                    gAppActive = NO;
                    lobbyUpdate();
                  }];
      dispatch_async(dispatch_get_main_queue(), ^{
        gAppActive = UIApplication.sharedApplication.applicationState == UIApplicationStateActive;
        lobbyUpdate();
      });
    });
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
  NSString* identity = ensureInit();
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

// ---- sharing this iPhone: the broadcast extension ------------------------------------------------

// The settings the extension reads when a broadcast starts. Also asks, once, to show notifications:
// without them nobody could be asked for consent and every viewer would time out refused.
RCT_EXPORT_METHOD(broadcastConfigure : (NSString*)server serverName : (NSString*)serverName ice : (NSArray<NSString*>*)ice allowRelay : (BOOL)allowRelay) {
  NSUserDefaults* shared = [[NSUserDefaults alloc] initWithSuiteName:DrsAppGroup];
  [shared setObject:@{
    @"server" : server ?: @"",
    @"serverName" : serverName ?: @"",
    @"ice" : ice ?: @[],
    @"allowRelay" : @(allowRelay),
  }
             forKey:DrsBroadcastConfigKey];
  UNUserNotificationCenter* nc = [UNUserNotificationCenter currentNotificationCenter];
  [nc requestAuthorizationWithOptions:(UNAuthorizationOptionAlert | UNAuthorizationOptionSound)
                    completionHandler:^(BOOL, NSError*){
                    }];
  dispatch_async(dispatch_get_main_queue(), ^{
    lobbyUpdate(); // the server may only now be known
  });
}

RCT_EXPORT_METHOD(hostEnable : (BOOL)offerControl server : (NSString*)server serverName : (NSString*)serverName ice : (NSArray*)ice allowRelay : (BOOL)allowRelay) {
}

RCT_EXPORT_METHOD(hostDisable) {
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(hostState) {
  return broadcastState();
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
