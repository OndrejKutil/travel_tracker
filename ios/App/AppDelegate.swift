import UIKit
import UserNotifications

@main
final class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    /// A reminder was pressed.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard let path = response.notification.request.content.userInfo["open"] as? String else { return }
        await MainActor.run { SceneDelegate.open(path) }
    }

    /// Also shown while the app is open.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound, .list]
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private static var page: PageController?
    /// Asked for before there was a page to show it.
    private static var waiting: String?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        #if DEBUG
        // The pictures in the build's checks: -gallery before|during|travel, and -clear after it for a clear home screen
        if let which = UserDefaults.standard.string(forKey: "gallery") {
            window.rootViewController = Gallery.controller(which)
            window.makeKeyAndVisible()
            self.window = window
            return
        }
        #endif
        let page = PageController(path: options.urlContexts.first.flatMap { Link.path(of: $0.url) } ?? Self.waiting ?? "/")
        Self.page = page
        Self.waiting = nil
        window.rootViewController = page
        window.makeKeyAndVisible()
        self.window = window
    }

    /// A widget was pressed.
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
        if let path = contexts.first.flatMap({ Link.path(of: $0.url) }) { Self.open(path) }
    }

    static func open(_ path: String) {
        if let page { page.open(path) } else { waiting = path }
    }
}
