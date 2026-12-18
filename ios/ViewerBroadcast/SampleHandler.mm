// The iPhone's screen broadcast: a ReplayKit broadcast upload extension running the core's
// view-only host.
//
// The person starts it from the system's broadcast sheet (the app's "Share screen" button, or
// Control Center); iOS keeps its red recording indicator on for as long as it runs, and it stops
// from there too. While it runs, this registers the phone's address — the same one the app shows,
// because both keep their identity in the shared App Group container — and waits for viewers.
//
// CONSENT. Every viewer must be allowed by the person holding the phone. The core raises a consent
// request; this posts a notification with Allow (which needs the phone unlocked) and Deny. The
// app's notification handler writes the answer, tagged with this request's one-time nonce, into
// the App Group and wakes this process with a Darwin notification. Nothing else answers: no answer
// within kConsentTimeout is a refusal. View only — iOS lets no app control other apps.

#import <ReplayKit/ReplayKit.h>
#import <UserNotifications/UserNotifications.h>

#include <DrsCore/drs_ios.h>

#include <vector>

#include "../Viewer/Drs/DrsBroadcastShared.h"

@interface SampleHandler : RPBroadcastSampleHandler
@end

namespace {

constexpr NSTimeInterval kConsentTimeout = 60;

__weak SampleHandler* gHandler = nil;

// One line into the extension's diagnostic log (App Group: Library/Caches/broadcast.log).
void note(NSString* line) {
  drs_log(line.UTF8String);
}

} // namespace

@interface SampleHandler ()
- (void)onEvent:(NSString*)type json:(NSDictionary*)json;
- (void)readAnswer;
@end

static void drsOnEvent(void*, int64_t, const char* type, const char* json) {
  NSString* t = [NSString stringWithUTF8String:type ?: ""];
  NSData* data = [[NSString stringWithUTF8String:json ?: "{}"] dataUsingEncoding:NSUTF8StringEncoding];
  NSDictionary* d = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
  if (![d isKindOfClass:[NSDictionary class]]) {
    d = @{};
  }
  dispatch_async(dispatch_get_main_queue(), ^{
    [gHandler onEvent:t json:d];
  });
}

static void drsOnAnswer(CFNotificationCenterRef, void*, CFNotificationName, const void*, CFDictionaryRef) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [gHandler readAnswer];
  });
}

@implementation SampleHandler {
  int64_t _host;
  NSUserDefaults* _shared;
  NSString* _pendingNonce;   // the open consent request, if any
  NSString* _pendingAddress;
  NSString* _sharingWith;
  NSString* _error;
  dispatch_source_t _heartbeat;
  BOOL _starting; // between the start and the host registering: already claims the address
}

- (void)broadcastStartedWithSetupInfo:(NSDictionary<NSString*, NSObject*>*)setupInfo {
  gHandler = self;
  _shared = [[NSUserDefaults alloc] initWithSuiteName:DrsAppGroup];
  NSURL* container =
      [[NSFileManager defaultManager] containerURLForSecurityApplicationGroupIdentifier:DrsAppGroup];
  if (container == nil || _shared == nil) {
    [self fail:@"This build is missing its App Group, so the broadcast cannot share the app's address."];
    return;
  }
  NSString* ca = [[NSBundle mainBundle] pathForResource:@"cacert" ofType:@"pem"] ?: @"";
  char* identity = drs_init(container.path.fileSystemRepresentation, ca.UTF8String, drsOnEvent, nullptr);
  NSString* caches = [container.path stringByAppendingPathComponent:@"Library/Caches"];
  [[NSFileManager defaultManager] createDirectoryAtPath:caches withIntermediateDirectories:YES attributes:nil error:nil];
  drs_set_log_file([caches stringByAppendingPathComponent:@"broadcast.log"].fileSystemRepresentation);
  note([NSString stringWithFormat:@"broadcast started; identity %s", identity ?: "?"]);
  drs_free(identity);
  [[UNUserNotificationCenter currentNotificationCenter]
      getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings* st) {
        note([NSString stringWithFormat:@"notifications: authorization %ld, alerts %ld",
                                        (long)st.authorizationStatus, (long)st.alertSetting]);
      }];

  NSDictionary* cfg = [_shared dictionaryForKey:DrsBroadcastConfigKey] ?: @{};
  NSString* server = cfg[@"server"] ?: @"";
  if (server.length == 0) {
    [self fail:@"Fill in a rendezvous server in the app's Settings first."];
    return;
  }
  // Ask the app's lobby to let go of the address, and give it a moment to.
  _starting = YES;
  [self publish];
  CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                                       (__bridge CFStringRef)DrsBroadcastStartingNote, nullptr, nullptr,
                                       true);
  [NSThread sleepForTimeInterval:1.5];
  NSArray<NSString*>* ice = cfg[@"ice"] ?: @[];
  std::vector<const char*> iceC;
  for (NSString* s in ice) {
    iceC.push_back(s.UTF8String);
  }
  _host = drs_host_start(server.UTF8String, [cfg[@"serverName"] ?: @"" UTF8String], iceC.data(),
                         static_cast<int>(iceC.size()), [cfg[@"allowRelay"] boolValue]);
  _starting = NO;
  note([NSString stringWithFormat:@"host started: handle %lld, server %@", _host, server]);
  if (_host == 0) {
    [self fail:@"Sharing could not start. Check the rendezvous server in Settings."];
    return;
  }
  CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(), (__bridge void*)self,
                                  drsOnAnswer, (__bridge CFStringRef)DrsBroadcastAnswerNote, nullptr,
                                  CFNotificationSuspensionBehaviorDeliverImmediately);
  [_shared removeObjectForKey:DrsBroadcastAnswerKey];
  _heartbeat = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, dispatch_get_main_queue());
  dispatch_source_set_timer(_heartbeat, dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC),
                            5 * NSEC_PER_SEC, NSEC_PER_SEC);
  __weak SampleHandler* weakSelf = self;
  dispatch_source_set_event_handler(_heartbeat, ^{
    [weakSelf publish];
  });
  dispatch_resume(_heartbeat);
  [self publish];
}

- (void)broadcastPaused {}
- (void)broadcastResumed {}

- (void)broadcastFinished {
  note(@"broadcast finished by the system or the person");
  [self shutdown];
}

- (void)processSampleBuffer:(CMSampleBufferRef)sampleBuffer withType:(RPSampleBufferType)type {
  // Pushed even before the host is up: the bridge only measures until a viewer is let in, and the
  // host may wait on the first buffer's size.
  if (type != RPSampleBufferTypeVideo) {
    return;
  }
  CVImageBufferRef image = CMSampleBufferGetImageBuffer(sampleBuffer);
  if (image != nullptr) {
    drs_host_push_pixel_buffer(image);
  }
}

// ---- core events ---------------------------------------------------------------------------------

- (void)onEvent:(NSString*)type json:(NSDictionary*)d {
  if (![type isEqualToString:@"stats"]) {
    note([NSString stringWithFormat:@"event %@ %@", type, d]);
  }
  if ([type isEqualToString:@"consent"]) {
    [self askConsentFrom:d[@"address"] ?: @""];
  } else if ([type isEqualToString:@"indicator"]) {
    const BOOL active = [d[@"active"] boolValue];
    _sharingWith = active ? (d[@"address"] ?: @"") : nil;
    UNUserNotificationCenter* nc = [UNUserNotificationCenter currentNotificationCenter];
    if (active) {
      UNMutableNotificationContent* c = [UNMutableNotificationContent new];
      c.title = @"Your screen is being watched";
      c.body = [NSString stringWithFormat:@"%@ can see this iPhone's screen. Stop the broadcast from "
                                           @"the red indicator or Control Center to end it.",
                                          DrsGroupAddress(_sharingWith)];
      [nc addNotificationRequest:[UNNotificationRequest requestWithIdentifier:DrsWatchingNoteId
                                                                      content:c
                                                                      trigger:nil]
           withCompletionHandler:nil];
    } else {
      [nc removeDeliveredNotificationsWithIdentifiers:@[ DrsWatchingNoteId ]];
    }
    [self publish];
  } else if ([type isEqualToString:@"error"]) {
    _error = d[@"message"];
    [self publish];
  }
}

- (void)askConsentFrom:(NSString*)address {
  if (_pendingNonce != nil) {
    drs_host_answer(_host, false); // a second request while one is open: refuse the newer one
    return;
  }
  NSString* nonce = [NSUUID UUID].UUIDString;
  _pendingNonce = nonce;
  _pendingAddress = address;
  [_shared setObject:@{@"nonce" : nonce, @"address" : address} forKey:DrsBroadcastPendingKey];
  DrsBroadcastWritePending(@{@"nonce" : nonce, @"address" : address});
  CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                                       (__bridge CFStringRef)DrsBroadcastConsentNote, nullptr, nullptr,
                                       true);

  UNMutableNotificationContent* c = [UNMutableNotificationContent new];
  c.title = @"Someone wants to watch your screen";
  c.body = [NSString stringWithFormat:@"%@ is asking to see this iPhone's screen (view only). Allow "
                                       @"only if you know who this is.",
                                      DrsGroupAddress(address)];
  c.categoryIdentifier = DrsConsentCategory;
  c.userInfo = @{@"nonce" : nonce};
  c.sound = [UNNotificationSound defaultSound];
  if (@available(iOS 15.0, *)) {
    c.interruptionLevel = UNNotificationInterruptionLevelTimeSensitive;
  }
  UNUserNotificationCenter* nc = [UNUserNotificationCenter currentNotificationCenter];
  [nc setNotificationCategories:[NSSet setWithObject:DrsConsentCategoryObject()]];
  [nc addNotificationRequest:[UNNotificationRequest requestWithIdentifier:nonce content:c trigger:nil]
       withCompletionHandler:^(NSError* err) {
         note([NSString stringWithFormat:@"consent notification posted: %@",
                                         err ? err.localizedDescription : @"ok"]);
       }];
  [self publish];

  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(kConsentTimeout * NSEC_PER_SEC)),
                 dispatch_get_main_queue(), ^{
                   if ([self->_pendingNonce isEqualToString:nonce]) {
                     [self settle:NO];
                   }
                 });
}

// The app wrote an answer. Only one carrying the open request's nonce counts.
- (void)readAnswer {
  NSDictionary* a = [_shared dictionaryForKey:DrsBroadcastAnswerKey];
  [_shared removeObjectForKey:DrsBroadcastAnswerKey];
  note([NSString stringWithFormat:@"answer received: %@", a[@"allow"]]);
  if (_pendingNonce == nil || ![a[@"nonce"] isEqual:_pendingNonce]) {
    return;
  }
  [self settle:[a[@"allow"] boolValue]];
}

- (void)settle:(BOOL)allow {
  note([NSString stringWithFormat:@"consent settled: %@", allow ? @"allowed" : @"refused"]);
  NSString* nonce = _pendingNonce;
  _pendingNonce = nil;
  _pendingAddress = nil;
  [_shared removeObjectForKey:DrsBroadcastPendingKey];
  DrsBroadcastWritePending(nil);
  CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                                       (__bridge CFStringRef)DrsBroadcastConsentNote, nullptr, nullptr,
                                       true);
  if (nonce != nil) {
    [[UNUserNotificationCenter currentNotificationCenter]
        removeDeliveredNotificationsWithIdentifiers:@[ nonce ]];
  }
  drs_host_answer(_host, allow);
  [self publish];
}

// ---- state for the app ---------------------------------------------------------------------------

- (void)publish {
  NSMutableDictionary* s = [@{
    @"enabled" : @(_host != 0),
    @"listening" : @(_host != 0 || _starting),
    @"control" : @NO,
    @"pointerActive" : @NO,
    @"keyboardActive" : @NO,
    @"pendingRequest" : @(_pendingNonce != nil),
  } mutableCopy];
  s[@"sharingWith"] = _sharingWith ?: [NSNull null];
  s[@"error"] = _error ?: [NSNull null];
  s[@"at"] = @([NSDate date].timeIntervalSince1970);
  DrsBroadcastTouch(_host != 0 || _starting);
  NSData* data = [NSJSONSerialization dataWithJSONObject:s options:0 error:nil];
  [_shared setObject:[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]
              forKey:DrsBroadcastStateKey];
  CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                                       (__bridge CFStringRef)DrsBroadcastStateNote, nullptr, nullptr,
                                       true);
}

- (void)shutdown {
  if (_heartbeat != nil) {
    dispatch_source_cancel(_heartbeat);
    _heartbeat = nil;
  }
  if (_pendingNonce != nil) {
    [self settle:NO];
  }
  CFNotificationCenterRemoveObserver(CFNotificationCenterGetDarwinNotifyCenter(), (__bridge void*)self,
                                     (__bridge CFStringRef)DrsBroadcastAnswerNote, nullptr);
  if (_host != 0) {
    drs_host_stop();
    _host = 0;
  }
  _sharingWith = nil;
  [[UNUserNotificationCenter currentNotificationCenter]
      removeDeliveredNotificationsWithIdentifiers:@[ DrsWatchingNoteId ]];
  [self publish];
}

- (void)fail:(NSString*)message {
  note([@"failed: " stringByAppendingString:message]);
  _error = message;
  [self shutdown];
  [self finishBroadcastWithError:[NSError errorWithDomain:@"com.viewer.drs"
                                                     code:1
                                                 userInfo:@{NSLocalizedDescriptionKey : message}]];
}

@end
