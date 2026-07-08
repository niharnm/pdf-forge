# PDF Forge for macOS

This is a native macOS wrapper for the shared PDF Forge web editor. It uses `WKWebView`
and loads the built web app from `dist/index.html`.

From the repository root:

```sh
npm run build
swift run --package-path macos/PDFForgeMac
```

If the built web app lives somewhere else, set:

```sh
PDF_FORGE_WEB_DIST=/path/to/dist swift run --package-path macos/PDFForgeMac
```

