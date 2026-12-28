import AuthenticationServices
import UIKit
import UserNotifications
import WebKit
import WidgetKit

/// What the page may ask of the phone: `webkit.messageHandlers.travel.postMessage({ do, with })`.
/// The other side is frontend/src/lib/native.ts and phone.ts.
final class Bridge: NSObject, WKScriptMessageHandlerWithReply, ASWebAuthenticationPresentationContextProviding {
    private struct Refused: LocalizedError {
        let errorDescription: String?
    }

    private weak var host: PageController?
    private var signIn: ASWebAuthenticationSession?

    init(host: PageController) { self.host = host }

    @MainActor
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        // Only the site itself, never something shown inside it.
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == PageController.site.host,
              let body = message.body as? [String: Any], let what = body["do"] as? String else { return (nil, "Not allowed") }
        do { return (try await answer(what, body["with"]) ?? NSNull(), nil) } catch { return (nil, error.localizedDescription) }
    }

    @MainActor
    private func answer(_ what: String, _ data: Any?) async throws -> Any? {
        switch what {
        case "info": return await info()
        case "lock": return try await setLock(data as? Bool ?? false)
        case "signIn": return try await openSignIn(data as? String ?? "")
        case "reminders": return try await schedule(data as? [[String: String]] ?? [])
        case "widgets":
            let given = data.flatMap { $0 is NSNull ? nil : $0 }
            try Store.save(given.map { try JSONSerialization.data(withJSONObject: $0) })
            WidgetCenter.shared.reloadAllTimelines()
        case "ticks":
            let ticks = Store.ticks
            Store.ticks = [:]
            return ticks
        case "settings":
            if let url = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(url) }
        default: throw Refused(errorDescription: "The app does not know “\(what)”")
        }
        return nil
    }

    @MainActor
    private func info() async -> [String: Any] {
        let notes: String
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .notDetermined: notes = "ask"
        case .denied: notes = "no"
        default: notes = "yes"
        }
        return ["version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "", "lock": Lock.enabled, "face": Lock.face, "notes": notes]
    }

    /// Whoever turns the lock off has to pass it.
    @MainActor
    private func setLock(_ on: Bool) async throws -> Any? {
        guard on != Lock.enabled else { return nil }
        guard await host?.lock.check() == true else { throw Refused(errorDescription: "Not unlocked") }
        Lock.enabled = on
        return nil
    }

    // MARK: - Google

    /// Google's page in the phone's own sheet, which knows the accounts from Safari. Answers with the address it came
    /// back to, or nothing when it was closed.
    @MainActor
    private func openSignIn(_ address: String) async throws -> Any? {
        guard signIn == nil, let url = URL(string: address), url.scheme == "https", url.host?.hasSuffix(".supabase.co") == true || url.host == "accounts.google.com" else {
            throw Refused(errorDescription: "That is not a sign-in page")
        }
        defer { signIn = nil }
        return try await withCheckedThrowingContinuation { done in
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: Link.scheme) { back, error in
                if let back { done.resume(returning: back.absoluteString) }
                else if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin { done.resume(returning: nil) }
                else { done.resume(throwing: error ?? Refused(errorDescription: "No answer")) }
            }
            session.presentationContextProvider = self
            signIn = session
            session.start()
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        host?.view.window ?? ASPresentationAnchor()
    }

    // MARK: - Reminders

    /// Replaces all of them. The phone asks whether it may the first time there is something to remind of.
    private func schedule(_ list: [[String: String]]) async throws -> Any? {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        guard !list.isEmpty, try await center.requestAuthorization(options: [.alert, .sound]) else { return nil }
        for x in list {
            guard let id = x["id"], let at = x["at"], let day = at.split(separator: "T").first, let date = Days.date(String(day), String(at.suffix(5))) else { continue }
            let content = UNMutableNotificationContent()
            content.title = x["title"] ?? ""
            content.body = x["text"] ?? ""
            content.sound = .default
            content.userInfo = ["open": x["open"] ?? "/"]
            // Without a time zone: 9:00 stays 9:00 wherever the phone is.
            let when = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day, .hour, .minute], from: date)
            try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)))
        }
        return nil
    }
}
