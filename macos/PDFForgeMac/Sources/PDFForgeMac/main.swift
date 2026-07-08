import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
  private var window: NSWindow!
  private var webView: WKWebView!

  func applicationDidFinishLaunching(_ notification: Notification) {
    NSApp.setActivationPolicy(.regular)
    installMainMenu()

    let config = WKWebViewConfiguration()
    config.defaultWebpagePreferences.allowsContentJavaScript = true
    webView = WKWebView(frame: .zero, configuration: config)
    webView.navigationDelegate = self

    window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
      styleMask: [.titled, .closable, .miniaturizable, .resizable],
      backing: .buffered,
      defer: false
    )
    window.title = "PDF Forge"
    window.center()
    window.contentView = webView
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)

    if let indexURL = findWebAppIndex() {
      webView.loadFileURL(indexURL, allowingReadAccessTo: indexURL.deletingLastPathComponent())
    } else {
      webView.loadHTMLString(missingBuildHTML(), baseURL: nil)
    }
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
    true
  }
}

private func findWebAppIndex() -> URL? {
  let fm = FileManager.default
  let env = ProcessInfo.processInfo.environment["PDF_FORGE_WEB_DIST"]
  let candidates = [
    env.map { URL(fileURLWithPath: $0).appendingPathComponent("index.html") },
    URL(fileURLWithPath: fm.currentDirectoryPath).appendingPathComponent("../../dist/index.html"),
    URL(fileURLWithPath: fm.currentDirectoryPath).appendingPathComponent("dist/index.html"),
  ].compactMap { $0?.standardizedFileURL }

  return candidates.first { fm.fileExists(atPath: $0.path) }
}

private func missingBuildHTML() -> String {
  """
  <!doctype html>
  <html>
  <head>
    <meta charset="utf-8">
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #08080b; color: #f5f5f7; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
      main { max-width: 560px; padding: 32px; border: 1px solid #272733; border-radius: 14px; background: #15151c; }
      h1 { margin: 0 0 12px; font-size: 24px; }
      code { color: #ff9a76; }
      p { color: #b8b8c6; line-height: 1.5; }
    </style>
  </head>
  <body>
    <main>
      <h1>Build PDF Forge first</h1>
      <p>The macOS wrapper loads the shared web app from <code>dist/index.html</code>.</p>
      <p>From the repository root, run <code>npm run build</code>, then launch this app again. You can also set <code>PDF_FORGE_WEB_DIST</code> to a built app directory.</p>
    </main>
  </body>
  </html>
  """
}

@MainActor
private func installMainMenu() {
  let mainMenu = NSMenu()
  let appMenuItem = NSMenuItem()
  let appMenu = NSMenu()
  appMenu.addItem(
    NSMenuItem(
      title: "Quit PDF Forge",
      action: #selector(NSApplication.terminate(_:)),
      keyEquivalent: "q"
    )
  )
  appMenuItem.submenu = appMenu
  mainMenu.addItem(appMenuItem)
  NSApp.mainMenu = mainMenu
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
