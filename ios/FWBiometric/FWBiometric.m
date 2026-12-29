// iOS counterpart of android BiometricAuthModule.kt (Java BiometricAuthHelper):
// Face ID / Touch ID or the device passcode. The app shows its own chooser (BiometricChooserHost)
// and then asks for exactly the one the user picked.
#import <React/RCTBridgeModule.h>
#import <LocalAuthentication/LocalAuthentication.h>
#import <Security/Security.h>

static void FWFinishAuth(BOOL success, NSError *error,
                         RCTPromiseResolveBlock resolve, RCTPromiseRejectBlock reject)
{
  if (success) {
    resolve(@YES);
    return;
  }
  BOOL canceled = error.code == LAErrorUserCancel || error.code == LAErrorSystemCancel ||
                  error.code == LAErrorAppCancel;
  reject(canceled ? @"CANCELED" : @"ERROR", error.localizedDescription, error);
}

@interface FWBiometric : NSObject <RCTBridgeModule>
@end

@implementation FWBiometric

RCT_EXPORT_MODULE(FWBiometric)

+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_EXPORT_METHOD(isAvailable:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  LAContext *context = [[LAContext alloc] init];
  NSError *error = nil;
  BOOL ok = [context canEvaluatePolicy:LAPolicyDeviceOwnerAuthentication error:&error];
  resolve(@(ok));
}

RCT_EXPORT_METHOD(authenticate:(NSString *)title
                  subtitle:(NSString *)subtitle
                  description:(NSString *)description
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  LAContext *context = [[LAContext alloc] init];
  [context evaluatePolicy:LAPolicyDeviceOwnerAuthentication
          localizedReason:(description.length ? description : title)
                    reply:^(BOOL success, NSError *error) {
    FWFinishAuth(success, error, resolve, reject);
  }];
}

// "face", "touch" or "none" (not set up, or the user refused Face ID for this app).
RCT_EXPORT_METHOD(getBiometry:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  LAContext *context = [[LAContext alloc] init];
  NSError *error = nil;
  BOOL ok = [context canEvaluatePolicy:LAPolicyDeviceOwnerAuthenticationWithBiometrics error:&error];
  // Locked out after failed attempts is still offered; entering the passcode unlocks it.
  if (!ok && error.code != LAErrorBiometryLockout) {
    resolve(@"none");
    return;
  }
  if (context.biometryType == LABiometryTypeFaceID) {
    resolve(@"face");
  } else if (context.biometryType == LABiometryTypeTouchID) {
    resolve(@"touch");
  } else {
    resolve(@"none");
  }
}

// Face ID / Touch ID only.
RCT_EXPORT_METHOD(authenticateBiometric:(NSString *)reason
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  LAContext *context = [[LAContext alloc] init];
  context.localizedFallbackTitle = @""; // the passcode has its own button in the app
  [context evaluatePolicy:LAPolicyDeviceOwnerAuthenticationWithBiometrics
          localizedReason:reason
                    reply:^(BOOL success, NSError *error) {
    FWFinishAuth(success, error, resolve, reject);
    [context invalidate];
  }];
}

// Device passcode only, without scanning first.
RCT_EXPORT_METHOD(authenticatePasscode:(NSString *)reason
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  SecAccessControlRef access = SecAccessControlCreateWithFlags(
      kCFAllocatorDefault, kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
      kSecAccessControlDevicePasscode, NULL);
  if (access == NULL) {
    reject(@"ERROR", @"Passcode is not available", nil);
    return;
  }
  LAContext *context = [[LAContext alloc] init];
  [context evaluateAccessControl:access
                       operation:LAAccessControlOperationUseItem
                 localizedReason:reason
                           reply:^(BOOL success, NSError *error) {
    FWFinishAuth(success, error, resolve, reject);
    [context invalidate];
  }];
  CFRelease(access);
}

@end
