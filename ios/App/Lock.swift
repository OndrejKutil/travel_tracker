import LocalAuthentication
import SwiftUI
import UIKit

/// Face ID over the page, off until it is turned on in the profile. It asks when the app starts and after five
/// minutes away, and covers the page in the app switcher.
@MainActor
final class Lock {
    static var enabled: Bool {
        get { UserDefaults.standard.bool(forKey: "lock") }
        set { UserDefaults.standard.set(newValue, forKey: "lock") }
    }
    /// "Face ID", or empty when there is only the phone's code.
    static var face: String {
        let context = LAContext()
        _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        return context.biometryType == .faceID ? "Face ID" : context.biometryType == .touchID ? "Touch ID" : ""
    }

    private weak var host: UIViewController?
    private lazy var cover: UIView = makeCover()
    private var button: UIButton!
    private var locked = Lock.enabled
    private var asking = false
    /// Refused once: wait for the button instead of asking again and again.
    private var refused = false
    private var left: Date?

    init(host: UIViewController) {
        self.host = host
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(leaving), name: UIScene.willDeactivateNotification, object: nil)
        center.addObserver(self, selector: #selector(gone), name: UIScene.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(back), name: UIScene.didActivateNotification, object: nil)
        if locked { show() }
    }

    func appeared() {
        if locked, !refused, UIApplication.shared.applicationState == .active { unlock() }
    }

    // Face ID's own sheet also takes the focus from the app: `asking` keeps that from locking it again.
    @objc private func leaving() { if Lock.enabled, !asking { show() } }
    @objc private func gone() {
        guard Lock.enabled, !asking else { return }
        left = left ?? Date()
        refused = false
        show()
    }
    @objc private func back() {
        guard !asking else { return }
        if Lock.enabled, let left, Date().timeIntervalSince(left) >= 300 { locked = true }
        left = nil
        guard Lock.enabled, locked else {
            locked = false
            return hide()
        }
        show()
        if !refused { unlock() }
    }

    private func unlock() {
        guard !asking else { return }
        Task { @MainActor in
            if await check() {
                locked = false
                hide()
            } else {
                refused = true
                show()
            }
        }
    }

    /// Face ID or the phone's code. A phone without a code has nothing to check.
    @MainActor
    func check() async -> Bool {
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else { return true }
        asking = true
        defer { asking = false }
        return (try? await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Unlock Travel")) ?? false
    }

    private func show() {
        guard let view = host?.view else { return }
        cover.frame = view.bounds
        cover.alpha = 1
        button.isHidden = !locked
        if cover.superview == nil { view.addSubview(cover) }
        view.bringSubviewToFront(cover)
    }
    private func hide() {
        guard cover.superview != nil else { return }
        UIView.animate(withDuration: 0.2) { self.cover.alpha = 0 } completion: { _ in
            if self.cover.alpha == 0 { self.cover.removeFromSuperview() }
        }
    }

    private func makeCover() -> UIView {
        let cover = UIView()
        cover.backgroundColor = UIColor(.bg)
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        let mark = UIHostingController(rootView: Mark()).view!
        mark.backgroundColor = .clear
        let title = UILabel(), text = UILabel()
        title.text = "Travel is locked"
        title.font = Look.font(26, .bold)
        title.textColor = UIColor(.ink)
        text.text = "Booking codes and addresses stay hidden."
        text.font = Look.font(16, .medium)
        text.textColor = UIColor(.muted)
        text.numberOfLines = 0
        for label in [title, text] { label.textAlignment = .center }
        let stack = UIStackView(arrangedSubviews: [mark, title, text])
        stack.axis = .vertical
        stack.spacing = 8
        stack.setCustomSpacing(22, after: mark)
        Look.center(stack, in: cover)
        button = Look.button(Lock.face.isEmpty ? "Unlock" : "Unlock with \(Lock.face)") { [weak self] in self?.unlock() }
        button.translatesAutoresizingMaskIntoConstraints = false
        cover.addSubview(button)
        NSLayoutConstraint.activate([
            button.leadingAnchor.constraint(equalTo: cover.leadingAnchor, constant: 28), button.trailingAnchor.constraint(equalTo: cover.trailingAnchor, constant: -28),
            button.bottomAnchor.constraint(equalTo: cover.safeAreaLayoutGuide.bottomAnchor, constant: -24),
        ])
        return cover
    }
}
