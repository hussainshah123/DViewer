// What the app and its broadcast extension (ViewerBroadcast) share: the App Group, the keys in its
// defaults, and the Darwin notification names each side wakes the other with. Header-only, so both
// targets compile it without sharing a source file.

#pragma once

#import <Foundation/Foundation.h>
#import <UserNotifications/UserNotifications.h>

static NSString* const DrsAppGroup = @"group.org.reactjs.native.example.Viewer";

// Written by the app (Settings): {server, serverName, ice[], allowRelay}.
static NSString* const DrsBroadcastConfigKey = @"drs.broadcast.config";
// Written by the extension: the hosting state as JSON, in the shape the JS HostingState reads, plus
// "at" (seconds since 1970), refreshed every few seconds while it runs — a killed extension leaves a
// state that goes stale rather than one that claims to be live forever.
static NSString* const DrsBroadcastStateKey = @"drs.broadcast.state";
// Written by the extension: the open consent request, {nonce, address}.
static NSString* const DrsBroadcastPendingKey = @"drs.broadcast.pending";
// Written by the app: the person's answer, {nonce, allow}.
static NSString* const DrsBroadcastAnswerKey = @"drs.broadcast.answer";

static NSString* const DrsBroadcastStateNote = @"org.reactjs.native.example.Viewer.broadcast.state";
// Posted by the extension before it registers: the app's lobby must let go of the address first,
// or the rendezvous server would hand the broadcast a different one.
static NSString* const DrsBroadcastStartingNote = @"org.reactjs.native.example.Viewer.broadcast.starting";
// Posted by the extension when a consent request opens or closes: the app, if it is in front,
// shows (or takes down) its own Allow / Deny alert for it.
static NSString* const DrsBroadcastConsentNote = @"org.reactjs.native.example.Viewer.broadcast.consent";
static NSString* const DrsBroadcastAnswerNote = @"org.reactjs.native.example.Viewer.broadcast.answer";

static NSString* const DrsBroadcastExtension = @"org.reactjs.native.example.Viewer.Broadcast";

static NSString* const DrsConsentCategory = @"DRS_BROADCAST_CONSENT";
static NSString* const DrsConsentAllow = @"DRS_ALLOW";
static NSString* const DrsConsentDeny = @"DRS_DENY";
static NSString* const DrsWatchingNoteId = @"drs.broadcast.watching";

// Allow needs the phone unlocked: a locked phone on a desk must not be able to say yes.
static inline UNNotificationCategory* DrsConsentCategoryObject(void) {
  UNNotificationAction* allow =
      [UNNotificationAction actionWithIdentifier:DrsConsentAllow
                                           title:@"Allow"
                                         options:UNNotificationActionOptionAuthenticationRequired];
  UNNotificationAction* deny =
      [UNNotificationAction actionWithIdentifier:DrsConsentDeny
                                           title:@"Deny"
                                         options:UNNotificationActionOptionDestructive];
  return [UNNotificationCategory categoryWithIdentifier:DrsConsentCategory
                                                actions:@[ allow, deny ]
                                      intentIdentifiers:@[]
                                                options:UNNotificationCategoryOptionCustomDismissAction];
}

// 1234567890 -> "123 456 7890", as the app shows addresses.
static inline NSString* DrsGroupAddress(NSString* a) {
  if (a.length != 10) {
    return a.length ? a : @"A device";
  }
  return [NSString stringWithFormat:@"%@ %@ %@", [a substringToIndex:3],
                                    [a substringWithRange:NSMakeRange(3, 3)], [a substringFromIndex:6]];
}

// How old the extension's state may be and still count as a live broadcast.
static const NSTimeInterval DrsBroadcastStaleAfter = 15;

// The extension's heartbeat: a file in the App Group holding the time it last wrote it, every few
// seconds while the broadcast runs. A FILE, not a defaults key: another process's defaults reach
// this one late (cfprefsd caches them), and a broadcast read as dead lets the app's lobby take the
// address from under it — after which every viewer lands in the lobby instead of the broadcast.
static inline NSString* DrsBroadcastAlivePath(void) {
  NSURL* c = [[NSFileManager defaultManager] containerURLForSecurityApplicationGroupIdentifier:DrsAppGroup];
  return c ? [c.path stringByAppendingPathComponent:@"Library/Caches/broadcast.alive"] : nil;
}

static inline void DrsBroadcastTouch(BOOL alive) {
  NSString* path = DrsBroadcastAlivePath();
  if (path == nil) {
    return;
  }
  if (!alive) {
    [[NSFileManager defaultManager] removeItemAtPath:path error:nil];
    return;
  }
  [[NSFileManager defaultManager] createDirectoryAtPath:[path stringByDeletingLastPathComponent]
                            withIntermediateDirectories:YES
                                             attributes:nil
                                                  error:nil];
  NSString* now = [NSString stringWithFormat:@"%f", [NSDate date].timeIntervalSince1970];
  [now writeToFile:path atomically:YES encoding:NSUTF8StringEncoding error:nil];
}

static inline BOOL DrsBroadcastAlive(void) {
  NSString* path = DrsBroadcastAlivePath();
  NSString* t = path ? [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:nil] : nil;
  return t != nil && [NSDate date].timeIntervalSince1970 - t.doubleValue < DrsBroadcastStaleAfter;
}

// The open consent request, {nonce, address}, as a file for the same reason as the heartbeat.
static inline NSString* DrsBroadcastPendingPath(void) {
  NSURL* c = [[NSFileManager defaultManager] containerURLForSecurityApplicationGroupIdentifier:DrsAppGroup];
  return c ? [c.path stringByAppendingPathComponent:@"Library/Caches/broadcast.pending"] : nil;
}

static inline void DrsBroadcastWritePending(NSDictionary* pending) {
  NSString* path = DrsBroadcastPendingPath();
  if (path == nil) {
    return;
  }
  if (pending == nil) {
    [[NSFileManager defaultManager] removeItemAtPath:path error:nil];
    return;
  }
  [[NSJSONSerialization dataWithJSONObject:pending options:0 error:nil] writeToFile:path atomically:YES];
}

static inline NSDictionary* DrsBroadcastReadPending(void) {
  NSString* path = DrsBroadcastPendingPath();
  NSData* data = path ? [NSData dataWithContentsOfFile:path] : nil;
  NSDictionary* d = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
  return [d isKindOfClass:[NSDictionary class]] && [d[@"nonce"] isKindOfClass:[NSString class]] ? d : nil;
}
