// swift-tools-version: 6.0
import PackageDescription

// The shared Elevé engine for the native iPhone app: the same TypeScript the
// web app runs, bundled into Resources/engine.js and run in JavaScriptCore.
let package = Package(
    name: "EleveKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "EleveEngine", targets: ["EleveEngine"]),
    ],
    targets: [
        .target(name: "EleveEngine", resources: [.copy("Resources/engine.js")]),
        .testTarget(name: "EleveEngineTests", dependencies: ["EleveEngine"], resources: [.copy("Golden")]),
    ]
)
