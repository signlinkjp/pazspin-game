import SwiftUI
import WebKit

@main
struct PazspinApp: App {
    var body: some Scene {
        WindowGroup {
            GameWebView()
                .preferredColorScheme(.dark)
                .ignoresSafeArea()
        }
    }
}

/// The game is the bundled web build in Pazspin/www. It is loaded from the app
/// bundle only: no request ever leaves the device.
struct GameWebView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        // The game's vibration setting posts its patterns to the native side
        // ("pazspinHaptic"); nothing else is bridged.
        let controller = WKUserContentController()
        controller.add(context.coordinator, name: "pazspinHaptic")
        config.userContentController = controller
        // Sound starts from the game's own tap; nothing plays before a gesture.
        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 0.067, green: 0.071, blue: 0.173, alpha: 1)
        view.scrollView.backgroundColor = view.backgroundColor
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        view.scrollView.isScrollEnabled = false
        view.navigationDelegate = context.coordinator
        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www") {
            view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        } else {
            view.loadHTMLString("<h1>Game resources missing</h1>", baseURL: nil)
        }
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            // Bundled game only. Do not let unexpected links navigate the game web view.
            let url = action.request.url
            decisionHandler(url?.isFileURL == true || url?.absoluteString == "about:blank" ? .allow : .cancel)
        }

        /// Haptic patterns from the game (app.js): match, chain, special, win,
        /// bonus, rare, jackpot, stop. Settings already filter them in the page.
        func userContentController(_ userContentController: WKUserContentController,
                                   didReceive message: WKScriptMessage) {
            guard message.name == "pazspinHaptic",
                  let kind = message.body as? String, kind != "stop" else { return }
            switch kind {
            case "match":
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            case "chain", "special":
                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            case "win":
                UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
            case "bonus", "rare":
                let generator = UIImpactFeedbackGenerator(style: .heavy)
                generator.impactOccurred()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.11) { generator.impactOccurred(intensity: 0.7) }
            case "jackpot":
                let generator = UIImpactFeedbackGenerator(style: .heavy)
                generator.impactOccurred()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { generator.impactOccurred(intensity: 0.85) }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) { UINotificationFeedbackGenerator().notificationOccurred(.success) }
            default:
                break
            }
        }
    }
}
