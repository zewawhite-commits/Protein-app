import UIKit
import Capacitor

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        // A tapped reminder can start the app before its screens exist, and nobody is listening yet.
        // Hand it over as an address: Capacitor keeps those until the screens are up (src/lib/web.ts, screenFor).
        if let tapped = options.notificationResponse,
           let link = (tapped.notification.request.content.userInfo["cap_extra"] as? [String: Any])?["link"] as? String {
            var address = URLComponents()
            address.scheme = "com.nutivili.app"; address.host = "go"; address.queryItems = [URLQueryItem(name: "to", value: link)]
            if let url = address.url { SceneDelegateProxy.shared.handle(openURL: url) }
        }
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
