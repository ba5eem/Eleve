// swift-tools-version: 6.0
import PackageDescription

// The native iPhone app's shared code:
// - EleveEngine: the web app's TypeScript engine (Resources/engine.js) run in JavaScriptCore
// - EleveCore:   the on-device store, built on the engine
// - EleveUI:     colours and components shared by every screen
let package = Package(
    name: "EleveKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "EleveEngine", targets: ["EleveEngine"]),
        .library(name: "EleveCore", targets: ["EleveCore"]),
        .library(name: "EleveUI", targets: ["EleveUI"]),
    ],
    targets: [
        .target(name: "EleveEngine", resources: [.copy("Resources/engine.js"), .copy("Resources/docx.js")]),
        .target(name: "EleveCore", dependencies: ["EleveEngine"]),
        .target(name: "EleveUI", dependencies: ["EleveCore", "EleveEngine"], resources: [.copy("Resources/InstrumentSans.ttf"), .copy("Resources/OFL-instrumentsans.txt")]),
        .testTarget(name: "EleveEngineTests", dependencies: ["EleveEngine"], resources: [.copy("Golden")]),
        .testTarget(name: "EleveCoreTests", dependencies: ["EleveCore"]),
        .testTarget(name: "EleveScreenTests", dependencies: ["EleveUI", "EleveCore", "EleveEngine"]),
    ]
)
