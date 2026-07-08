import AppKit
import WebKit

@MainActor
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

  @objc private func newDocument(_ sender: Any?) {
    dispatchAppCommand("new-document")
  }

  @objc private func openFile(_ sender: Any?) {
    dispatchAppCommand("open-file")
  }

  @objc private func exportDocument(_ sender: Any?) {
    dispatchAppCommand("export")
  }

  @objc private func undo(_ sender: Any?) {
    dispatchAppCommand("undo")
  }

  @objc private func redo(_ sender: Any?) {
    dispatchAppCommand("redo")
  }

  @objc private func zoomIn(_ sender: Any?) {
    dispatchAppCommand("zoom-in")
  }

  @objc private func zoomOut(_ sender: Any?) {
    dispatchAppCommand("zoom-out")
  }

  @objc private func fitToWindow(_ sender: Any?) {
    dispatchAppCommand("fit")
  }

  private func dispatchAppCommand(_ command: String) {
    let escaped = command.replacingOccurrences(of: "'", with: "\\'")
    let js = "window.dispatchEvent(new CustomEvent('pdf-forge:\(escaped)'))"
    webView.evaluateJavaScript(js, completionHandler: nil)
  }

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

    let fileMenuItem = NSMenuItem()
    let fileMenu = NSMenu(title: "File")
    fileMenu.addItem(menuItem("New", #selector(newDocument(_:)), "n"))
    fileMenu.addItem(menuItem("Open...", #selector(openFile(_:)), "o"))
    fileMenu.addItem(NSMenuItem.separator())
    fileMenu.addItem(menuItem("Export...", #selector(exportDocument(_:)), "e"))
    fileMenuItem.submenu = fileMenu
    mainMenu.addItem(fileMenuItem)

    let editMenuItem = NSMenuItem()
    let editMenu = NSMenu(title: "Edit")
    editMenu.addItem(menuItem("Undo", #selector(undo(_:)), "z"))
    let redoItem = menuItem("Redo", #selector(redo(_:)), "Z")
    redoItem.keyEquivalentModifierMask = [.command, .shift]
    editMenu.addItem(redoItem)
    editMenuItem.submenu = editMenu
    mainMenu.addItem(editMenuItem)

    let viewMenuItem = NSMenuItem()
    let viewMenu = NSMenu(title: "View")
    viewMenu.addItem(menuItem("Zoom In", #selector(zoomIn(_:)), "+"))
    viewMenu.addItem(menuItem("Zoom Out", #selector(zoomOut(_:)), "-"))
    viewMenu.addItem(menuItem("Fit to Window", #selector(fitToWindow(_:)), "0"))
    viewMenuItem.submenu = viewMenu
    mainMenu.addItem(viewMenuItem)

    NSApp.mainMenu = mainMenu
  }

  private func menuItem(_ title: String, _ action: Selector, _ key: String) -> NSMenuItem {
    let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
    item.target = self
    return item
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

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
