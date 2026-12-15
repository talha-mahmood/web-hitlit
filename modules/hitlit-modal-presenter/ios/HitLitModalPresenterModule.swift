import ExpoModulesCore
import ObjectiveC
import UIKit

// iOS shows a React Native <Modal> by asking the screen that owns it to
// present it (RCTModalHostViewComponentView -presentViewController:...).
// A screen can present only ONE view controller at a time, so a <Modal>
// opened while another popup is already up — e.g. the Date / Time /
// Location pickers of the Create Game sheet, or the app-wide custom alert
// (CustomAlertHost) shown over any open sheet — was silently refused
// ("already presenting") and nothing appeared, while Android (where every
// Modal is its own window) worked fine.
//
// This swaps in a presenter that walks up to the top-most view controller
// already on screen and presents from there instead. With no popup open the
// top-most controller is the owning screen itself, so behaviour is exactly
// the same as before. Dismissal is untouched (RN dismisses the modal's own
// view controller, which works wherever it was presented from).
public class HitLitModalPresenterModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HitLitModalPresenter")

    OnCreate {
      HitLitModalPresenterFix.install()
    }
  }
}

enum HitLitModalPresenterFix {
  private static var installed = false

  private typealias PresentFn = @convention(c) (
    AnyObject, Selector, UIViewController, Bool, (@convention(block) () -> Void)?
  ) -> Void

  static func install() {
    let run = {
      guard !installed else { return }
      installed = true

      guard
        let cls = NSClassFromString("RCTModalHostViewComponentView"),
        let method = class_getInstanceMethod(cls, NSSelectorFromString("presentViewController:animated:completion:"))
      else { return }

      let selector = method_getName(method)
      let original = unsafeBitCast(method_getImplementation(method), to: PresentFn.self)

      let replacement: @convention(block) (AnyObject, UIViewController, Bool, (@convention(block) () -> Void)?) -> Void = {
        hostView, modalViewController, animated, completion in
        guard let base = owningViewController(of: hostView) else {
          original(hostView, selector, modalViewController, animated, completion)
          return
        }
        var presenter = base
        while let next = presenter.presentedViewController,
              next !== modalViewController,
              !next.isBeingDismissed {
          presenter = next
        }
        presenter.present(modalViewController, animated: animated, completion: completion)
      }
      method_setImplementation(method, imp_implementationWithBlock(replacement))
    }
    if Thread.isMainThread { run() } else { DispatchQueue.main.async(execute: run) }
  }

  // The same controller RN would have used (UIView+React -reactViewController),
  // falling back to the window's root controller.
  private static func owningViewController(of hostView: AnyObject) -> UIViewController? {
    let reactSelector = NSSelectorFromString("reactViewController")
    if hostView.responds(to: reactSelector),
       let vc = hostView.perform(reactSelector)?.takeUnretainedValue() as? UIViewController {
      return vc
    }
    return (hostView as? UIView)?.window?.rootViewController
  }
}
