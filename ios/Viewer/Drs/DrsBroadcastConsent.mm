// The person's answer to the broadcast extension's "Someone wants to watch your screen".
//
// The extension posts the request as a notification; iOS delivers the person's response to this
// app (launching it in the background if need be), never to the extension. Allow needs the phone
// unlocked (the action's AuthenticationRequired). Tapping the notification itself opens the app,
// which asks again in an alert. And while the app is in front the alert comes up by itself, the
// moment the request opens (the extension's Darwin notification), and goes away when it closes. The answer goes back with the request's nonce, so it can only
// answer that one request. Anything other than an explicit Allow — Deny, a swipe away — is a no.

#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>

#import "DrsBroadcastShared.h"

@interface DrsBroadcastConsent : NSObject <UNUserNotificationCenterDelegate>
@end

static void drsOnConsentChanged(CFNotificationCenterRef, void*, CFNotificationName, const void*,
                                CFDictionaryRef);

@implementation DrsBroadcastConsent {
  UIAlertController* _alert; // the in-app alert on screen, if any
  NSString* _alertNonce;      // the request it answers
}

static DrsBroadcastConsent* gConsent = nil;

// Called from AppDelegate's didFinishLaunching: the delegate must be in place before launch ends,
// or a response that launched the app is lost.
+ (void)install {
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    gConsent = [DrsBroadcastConsent new];
    UNUserNotificationCenter* nc = [UNUserNotificationCenter currentNotificationCenter];
    nc.delegate = gConsent;
    [nc setNotificationCategories:[NSSet setWithObject:DrsConsentCategoryObject()]];
    CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(), nullptr,
                                    drsOnConsentChanged, (__bridge CFStringRef)DrsBroadcastConsentNote,
                                    nullptr, CFNotificationSuspensionBehaviorDeliverImmediately);
    [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationDidBecomeActiveNotification
                                                      object:nil
                                                       queue:[NSOperationQueue mainQueue]
                                                  usingBlock:^(NSNotification*) {
                                                    [gConsent syncAlert];
                                                  }];
  });
}

+ (void)answer:(NSString*)nonce allow:(BOOL)allow {
  if (nonce.length == 0) {
    return;
  }
  NSUserDefaults* shared = [[NSUserDefaults alloc] initWithSuiteName:DrsAppGroup];
  [shared setObject:@{@"nonce" : nonce, @"allow" : @(allow)} forKey:DrsBroadcastAnswerKey];
  CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                                       (__bridge CFStringRef)DrsBroadcastAnswerNote, nullptr, nullptr,
                                       true);
}

// Shown while the app is in front too: a consent request must never be silently swallowed.
- (void)userNotificationCenter:(UNUserNotificationCenter*)center
       willPresentNotification:(UNNotification*)notification
         withCompletionHandler:(void (^)(UNNotificationPresentationOptions))completionHandler {
  if (@available(iOS 14.0, *)) {
    completionHandler(UNNotificationPresentationOptionBanner | UNNotificationPresentationOptionList |
                      UNNotificationPresentationOptionSound);
  } else {
    completionHandler(UNNotificationPresentationOptionAlert | UNNotificationPresentationOptionSound);
  }
}

- (void)userNotificationCenter:(UNUserNotificationCenter*)center
    didReceiveNotificationResponse:(UNNotificationResponse*)response
             withCompletionHandler:(void (^)(void))completionHandler {
  UNNotificationContent* content = response.notification.request.content;
  if (![content.categoryIdentifier isEqualToString:DrsConsentCategory]) {
    completionHandler();
    return;
  }
  NSString* nonce = content.userInfo[@"nonce"];
  NSString* action = response.actionIdentifier;
  if ([action isEqualToString:DrsConsentAllow]) {
    [DrsBroadcastConsent answer:nonce allow:YES];
  } else if ([action isEqualToString:UNNotificationDefaultActionIdentifier]) {
    [self askInAppFor:nonce body:content.body];
  } else {
    [DrsBroadcastConsent answer:nonce allow:NO];
  }
  completionHandler();
}

// Main thread. Shows the alert for the open request while the app is in front; takes it down once
// the request is answered elsewhere or has timed out.
- (void)syncAlert {
  NSDictionary* pending = DrsBroadcastReadPending();
  NSString* nonce = pending[@"nonce"];
  if (_alert != nil && ![nonce isEqualToString:_alertNonce]) {
    [_alert dismissViewControllerAnimated:YES completion:nil];
    _alert = nil;
    _alertNonce = nil;
  }
  if (nonce == nil || _alert != nil ||
      UIApplication.sharedApplication.applicationState != UIApplicationStateActive) {
    return;
  }
  NSString* who = DrsGroupAddress(pending[@"address"]);
  [self askInAppFor:nonce
               body:[NSString stringWithFormat:@"%@ is asking to see this iPhone's screen (view "
                                               @"only). Allow only if you know who this is.",
                                               who]];
}

- (void)askInAppFor:(NSString*)nonce body:(NSString*)body {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_alert != nil) {
      return;
    }
    UIAlertController* alert =
        [UIAlertController alertControllerWithTitle:@"Someone wants to watch your screen"
                                            message:body
                                     preferredStyle:UIAlertControllerStyleAlert];
    [alert addAction:[UIAlertAction actionWithTitle:@"Deny"
                                              style:UIAlertActionStyleCancel
                                            handler:^(UIAlertAction*) {
                                              self->_alert = nil;
                                              self->_alertNonce = nil;
                                              [DrsBroadcastConsent answer:nonce allow:NO];
                                            }]];
    [alert addAction:[UIAlertAction actionWithTitle:@"Allow"
                                              style:UIAlertActionStyleDefault
                                            handler:^(UIAlertAction*) {
                                              self->_alert = nil;
                                              self->_alertNonce = nil;
                                              [DrsBroadcastConsent answer:nonce allow:YES];
                                            }]];
    UIViewController* top = [self topController];
    if (top != nil) {
      self->_alert = alert;
      self->_alertNonce = nonce;
      [top presentViewController:alert animated:YES completion:nil];
    }
  });
}

- (UIViewController*)topController {
  for (UIScene* scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) {
      continue;
    }
    for (UIWindow* w in ((UIWindowScene*)scene).windows) {
      if (w.isKeyWindow || w.rootViewController != nil) {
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

@end

static void drsOnConsentChanged(CFNotificationCenterRef, void*, CFNotificationName, const void*,
                                CFDictionaryRef) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [gConsent syncAlert];
  });
}
