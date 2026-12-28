import UIKit
import WebKit

/// The whole app is the website in a web view. The site's service worker opens it without a connection, which iOS
/// allows here because the address is in WKAppBoundDomains (Info.plist). `Bridge` adds what a page cannot do.
final class PageController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    static let site = URL(string: "https://travel.ondrejkutil.com")!

    private(set) var web: WKWebView!
    private(set) var lock: Lock!
    private var bridge: Bridge!
    private var path: String
    /// The page has loaded, so it can be told to go somewhere itself.
    private var ready = false
    private let trouble = Trouble()
    private var saved: URL?

    init(path: String) {
        self.path = path
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("not used") }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(.bg)
        bridge = Bridge(host: self)
        let config = WKWebViewConfiguration()
        config.limitsNavigationsToAppBoundDomains = true
        config.allowsInlineMediaPlayback = true
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "travel")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = view.backgroundColor
        web.scrollView.backgroundColor = view.backgroundColor
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = true
        #if DEBUG
        web.isInspectable = true
        #endif
        trouble.again = { [weak self] in self?.load() }
        for v in [web!, trouble] {
            v.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(v)
            NSLayoutConstraint.activate([
                v.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor), v.bottomAnchor.constraint(equalTo: view.bottomAnchor),
                v.leadingAnchor.constraint(equalTo: view.leadingAnchor), v.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            ])
        }
        trouble.isHidden = true
        lock = Lock(host: self)
        load()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        lock.appeared()
    }

    private func load() {
        trouble.isHidden = true
        web.load(URLRequest(url: URL(string: path, relativeTo: Self.site) ?? Self.site))
    }

    func open(_ path: String) {
        self.path = path
        guard ready else { return load() }
        web.callAsyncJavaScript("dispatchEvent(new CustomEvent('native-open', { detail: path }))", arguments: ["path": path], in: nil, in: .page)
    }

    // MARK: - Where the page may go

    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        if action.shouldPerformDownload { return .download }
        guard let url = action.request.url, action.targetFrame?.isMainFrame ?? true else { return .allow }
        if url.host == Self.site.host || url.scheme == "about" { return .allow }
        outside(url)
        return .cancel
    }

    /// Links with target=_blank: a maps app, a booking. The app they belong to opens, or Safari.
    func webView(_ web: WKWebView, createWebViewWith config: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { outside(url) }
        return nil
    }

    private func outside(_ url: URL) {
        guard ["https", "http", "mailto", "tel"].contains(url.scheme?.lowercased() ?? "") else { return }
        UIApplication.shared.open(url)
    }

    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        NSLog("TRAVEL opened")   // the build's checks look for these two
    }

    func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        // Left for a download, or another address was asked for meanwhile.
        if (error as NSError).code == NSURLErrorCancelled || (error as NSError).domain == "WebKitErrorDomain" { return }
        NSLog("TRAVEL did not open: %@", error.localizedDescription)
        ready = false
        trouble.isHidden = false
    }

    /// iOS took the page's memory while the app was away.
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
        ready = false
        path = web.url?.path ?? "/"
        load()
    }

    // MARK: - "Download your data"

    func webView(_ web: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename name: String) async -> URL? {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        saved = folder.appendingPathComponent(name)
        return saved
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let saved else { return }
        let sheet = UIActivityViewController(activityItems: [saved], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        present(sheet, animated: true)
    }
}

/// Shown when the site was never opened on this phone and there is no connection.
private final class Trouble: UIView {
    var again: (() -> Void)?

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(.bg)
        let title = UILabel(), text = UILabel()
        title.text = "Travel could not open"
        title.font = Look.font(26, .bold)
        text.text = "The first time needs a connection. After that it opens without one too."
        text.font = Look.font(17, .medium)
        text.textColor = UIColor(.muted)
        title.textColor = UIColor(.ink)
        for label in [title, text] { label.numberOfLines = 0; label.textAlignment = .center }
        let stack = UIStackView(arrangedSubviews: [title, text, Look.button("Try again") { [weak self] in self?.again?() }])
        stack.axis = .vertical
        stack.spacing = 14
        stack.setCustomSpacing(28, after: text)
        Look.center(stack, in: self)
    }
    required init?(coder: NSCoder) { fatalError("not used") }
}
