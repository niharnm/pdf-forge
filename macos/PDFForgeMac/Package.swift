// swift-tools-version: 6.0

import PackageDescription

let package = Package(
  name: "PDFForgeMac",
  platforms: [.macOS(.v14)],
  products: [
    .executable(name: "PDFForgeMac", targets: ["PDFForgeMac"]),
  ],
  targets: [
    .executableTarget(name: "PDFForgeMac"),
  ]
)
