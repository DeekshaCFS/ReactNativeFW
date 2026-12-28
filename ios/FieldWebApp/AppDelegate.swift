import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import FirebaseCore

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  private let caretTapPlacer = CaretTapPlacer()

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    FirebaseApp.configure()

    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)
    // Same off-white as the launch screen / splash video, so there is no black flash while JS loads.
    window?.backgroundColor = UIColor(white: 253.0 / 255.0, alpha: 1.0)

    factory.startReactNative(
      withModuleName: "FieldWebApp",
      in: window,
      launchOptions: launchOptions
    )

    return true
  }
}

/// Puts the cursor where the user taps, in every text field of the app.
/// iOS on its own snaps a tap to the start or end of a word, and a phone number is one
/// word, so a digit in the middle could not be reached by tapping (Android allows it).
final class CaretTapPlacer: NSObject, UIGestureRecognizerDelegate {
  private final class CaretTap: UITapGestureRecognizer {}

  override init() {
    super.init()
    for name in [UITextField.textDidBeginEditingNotification, UITextView.textDidBeginEditingNotification] {
      NotificationCenter.default.addObserver(self, selector: #selector(attach(_:)), name: name, object: nil)
    }
  }

  @objc private func attach(_ notification: Notification) {
    guard let view = notification.object as? UIView,
          view is UITextInput,
          !(view.gestureRecognizers ?? []).contains(where: { $0 is CaretTap })
    else { return }

    let singleTap = CaretTap(target: self, action: #selector(placeCaret(_:)))
    // Lets a double tap keep selecting the word instead of being collapsed to a cursor.
    let doubleTap = UITapGestureRecognizer(target: nil, action: nil)
    doubleTap.numberOfTapsRequired = 2
    singleTap.require(toFail: doubleTap)

    for tap in [singleTap, doubleTap] {
      tap.cancelsTouchesInView = false
      tap.delaysTouchesEnded = false
      tap.delegate = self
      view.addGestureRecognizer(tap)
    }
  }

  @objc private func placeCaret(_ tap: UITapGestureRecognizer) {
    guard let view = tap.view, view.isFirstResponder, let input = view as? UITextInput,
          let position = input.closestPosition(to: tap.location(in: view)),
          let caret = input.textRange(from: position, to: position)
    else { return }

    // Already there: leave the selection alone so the Paste / Select menu stays open.
    if let current = input.selectedTextRange, current.isEmpty,
       input.compare(current.start, to: position) == .orderedSame {
      return
    }
    input.selectedTextRange = caret
  }

  /// Work alongside the system's own text gestures (magnifier, selection, edit menu).
  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
  ) -> Bool {
    true
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
