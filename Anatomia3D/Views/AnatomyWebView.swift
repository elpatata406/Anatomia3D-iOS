import SwiftUI
import WebKit

fileprivate final class AnatomySchemeHandler: NSObject, WKURLSchemeHandler {
    private let bundleRoot: URL?
    private var activeTasks = Set<ObjectIdentifier>()

    private let mimeTypes: [String: String] = [
        "html": "text/html; charset=utf-8",
        "js": "text/javascript; charset=utf-8",
        "mjs": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "svg": "image/svg+xml",
        "png": "image/png",
        "jpg": "image/jpeg",
        "webp": "image/webp",
        "glb": "model/gltf-binary",
        "gltf": "model/gltf+json",
        "obj": "text/plain; charset=utf-8",
        "bin": "application/octet-stream",
    ]

    override init() {
        self.bundleRoot = Bundle.main.resourceURL?.appendingPathComponent("WebBundle", isDirectory: true)
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let taskID = ObjectIdentifier(urlSchemeTask)
        activeTasks.insert(taskID)

        guard let requestURL = urlSchemeTask.request.url,
              let root = bundleRoot else {
            respondNotFound(urlSchemeTask, url: urlSchemeTask.request.url ?? URL(string: "anatomia://app/")!)
            return
        }

        let rawPath = requestURL.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let relativePath = rawPath.isEmpty ? "index.html" : rawPath
        let fileURL = root.appendingPathComponent(relativePath).standardizedFileURL
        let rootPath = root.standardizedFileURL.path

        guard fileURL.path == rootPath || fileURL.path.hasPrefix(rootPath + "/"),
              FileManager.default.fileExists(atPath: fileURL.path) else {
            respondNotFound(urlSchemeTask, url: requestURL)
            return
        }

        let isHead = (urlSchemeTask.request.httpMethod ?? "GET").uppercased() == "HEAD"
        let ext = fileURL.pathExtension.lowercased()
        let mime = mimeTypes[ext] ?? "application/octet-stream"

        do {
            let data = isHead ? Data() : try Data(contentsOf: fileURL)
            guard activeTasks.contains(taskID) else { return }
            let headers: [String: String] = [
                "Content-Type": mime,
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "no-cache",
            ]
            if let response = HTTPURLResponse(
                url: requestURL,
                statusCode: 200,
                httpVersion: "HTTP/1.1",
                headerFields: headers
            ) {
                urlSchemeTask.didReceive(response)
                if !isHead {
                    urlSchemeTask.didReceive(data)
                }
                urlSchemeTask.didFinish()
            }
        } catch {
            if activeTasks.contains(taskID) {
                urlSchemeTask.didFailWithError(error)
            }
        }
        activeTasks.remove(taskID)
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        activeTasks.remove(ObjectIdentifier(urlSchemeTask))
    }

    private func respondNotFound(_ task: WKURLSchemeTask, url: URL) {
        let taskID = ObjectIdentifier(task)
        guard activeTasks.contains(taskID) else { return }
        if let response = HTTPURLResponse(
            url: url,
            statusCode: 404,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": "text/plain"]
        ) {
            task.didReceive(response)
            task.didFinish()
        }
        activeTasks.remove(taskID)
    }
}

struct AnatomyWebView: UIViewRepresentable {
    @ObservedObject var viewModel: AnatomyViewModel

    func makeCoordinator() -> Coordinator {
        Coordinator(viewModel: viewModel)
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(context.coordinator.schemeHandler, forURLScheme: "anatomia")
        config.allowsInlineMediaPlayback = true
        config.userContentController.add(context.coordinator, name: "anatomyBridge")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        context.coordinator.webView = webView

        viewModel.onBridgeCommand = { [weak webView] command in
            DispatchQueue.main.async {
                webView?.evaluateJavaScript(command.javaScript, completionHandler: nil)
            }
        }

        let initialURLString = "anatomia://app/index.html?embedded=ios&system=\(viewModel.system.rawValue)&lang=\(viewModel.language.rawValue)"
        if let url = URL(string: initialURLString) {
            webView.load(URLRequest(url: url))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Commands are pushed directly through viewModel.onBridgeCommand
    }

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "anatomyBridge")
    }

    final class Coordinator: NSObject, WKScriptMessageHandler {
        let viewModel: AnatomyViewModel
        fileprivate let schemeHandler = AnatomySchemeHandler()
        weak var webView: WKWebView?

        init(viewModel: AnatomyViewModel) {
            self.viewModel = viewModel
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "anatomyBridge",
                  let body = message.body as? [String: Any] else { return }
            Task { @MainActor in
                viewModel.handleBridgeEvent(body)
            }
        }
    }
}
