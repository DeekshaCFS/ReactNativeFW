// Photo stamp (Swift app: ImageWatermarkHelper) and the Google Maps SDK key.
#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>
#import <GoogleMaps/GoogleMaps.h>

@interface FWNative : NSObject <RCTBridgeModule>
@end

@implementation FWNative

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

/** Must run before the first Google map is shown. */
RCT_EXPORT_METHOD(provideMapsKey:(NSString *)key)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [GMSServices provideAPIKey:key];
  });
}

/** Writes white text with a black shadow over the bottom left of a photo. */
RCT_EXPORT_METHOD(stamp:(NSString *)uri
                  text:(NSString *)text
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSData *data = [NSData dataWithContentsOfURL:[NSURL URLWithString:uri]];
    UIImage *image = data ? [UIImage imageWithData:data] : nil;
    if (!image) {
      reject(@"stamp", @"Could not read the photo", nil);
      return;
    }

    UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat new];
    format.scale = 1;
    UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:image.size format:format];

    NSData *jpeg = [renderer JPEGDataWithCompressionQuality:0.7 actions:^(UIGraphicsImageRendererContext *context) {
      [image drawInRect:CGRectMake(0, 0, image.size.width, image.size.height)];

      NSShadow *shadow = [NSShadow new];
      shadow.shadowColor = UIColor.blackColor;
      shadow.shadowOffset = CGSizeMake(2, 2);
      shadow.shadowBlurRadius = 4;
      NSDictionary *attributes = @{
        NSFontAttributeName: [UIFont systemFontOfSize:image.size.width * 0.035 weight:UIFontWeightSemibold],
        NSForegroundColorAttributeName: UIColor.whiteColor,
        NSShadowAttributeName: shadow,
      };

      CGFloat maxWidth = image.size.width - 40;
      CGRect bounds = [text boundingRectWithSize:CGSizeMake(maxWidth, CGFLOAT_MAX)
                                         options:NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingUsesFontLeading
                                      attributes:attributes
                                         context:nil];
      [text drawInRect:CGRectMake(20, image.size.height - bounds.size.height - 30, maxWidth, bounds.size.height)
        withAttributes:attributes];
    }];

    NSString *name = [NSString stringWithFormat:@"stamp_%@.jpg", NSUUID.UUID.UUIDString];
    NSURL *file = [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:name]];
    if (![jpeg writeToURL:file atomically:YES]) {
      reject(@"stamp", @"Could not save the stamped photo", nil);
      return;
    }
    resolve(@{
      @"uri": file.absoluteString,
      @"base64": [jpeg base64EncodedStringWithOptions:0],
      @"fileName": name,
      @"fileSize": @(jpeg.length),
      @"type": @"image/jpeg",
    });
  });
}

@end
