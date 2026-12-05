import Foundation
import Testing
@testable import EleveEngine

/// Replays the cases written by `npm run ios:golden` (computed in Node from the
/// TypeScript source) through the bundled engine in JavaScriptCore, and expects
/// byte-identical JSON.
struct GoldenFile: Decodable {
    struct Case: Decodable {
        let name: String
        let fn: String
        let argsJson: String
        let expected: String
    }
    let now: Double
    let seed: Int
    let cases: [Case]

    static func load() throws -> GoldenFile {
        guard let url = Bundle.module.url(forResource: "cases", withExtension: "json", subdirectory: "Golden") else {
            throw EngineError.load("Golden/cases.json is missing: run `npm run ios:golden` from the repository root")
        }
        return try JSONDecoder().decode(GoldenFile.self, from: Data(contentsOf: url))
    }
}

@Suite struct EngineTests {
    let engine: Engine
    init() throws { engine = try Engine() }

    @Test func goldenCasesMatchNode() throws {
        let golden = try GoldenFile.load()
        #expect(golden.cases.count > 0)
        var timings: [(String, Double)] = []
        for c in golden.cases {
            _ = try engine.callJSON("__setDeterministic", argsJSON: "[\(Int(golden.now)),\(golden.seed)]")
            let start = DispatchTime.now().uptimeNanoseconds
            let result = try engine.callJSON(c.fn, argsJSON: c.argsJson)
            timings.append((c.name, Double(DispatchTime.now().uptimeNanoseconds - start) / 1_000_000))
            _ = try engine.callJSON("__setDeterministic", argsJSON: "[null,null]")
            #expect(result == c.expected, "\(c.name): JavaScriptCore result differs from Node")
        }
        let slowest = timings.sorted { $0.1 > $1.1 }.prefix(5)
        print("Golden cases: \(golden.cases.count). Slowest calls:")
        for (name, ms) in slowest { print(String(format: "  %7.2f ms  %@", ms, name)) }
        print(String(format: "Total: %.1f ms", timings.reduce(0) { $0 + $1.1 }))
    }

    @Test func typedCallsDecode() throws {
        struct Postings: Decodable { let platform: String }
        struct Score: Decodable { let alignment: Double; let readiness: Double }
        let library: JSON = try engine.call("sampleLibrary")
        let postings: Postings = try engine.call("samplePostings")
        var app: JSON = try engine.call("createApplication", postings.platform, "typed")
        app = try engine.call("startResume", app, library)
        let score: Score = try engine.call("scoreDraft", app["draft"]!, library, app)
        #expect(score.alignment > 0 && score.alignment <= 100)
        #expect(score.readiness > 0 && score.readiness <= 100)
    }

    @Test func errorsCarryTheEngineMessage() throws {
        #expect(throws: EngineError.self) { try engine.callJSON("noSuchFunction", argsJSON: "[]") }
        #expect(throws: EngineError.self) { try engine.callJSON("parseJob", argsJSON: "not json") }
        // The engine still works after an error.
        let job: JSON = try engine.call("parseJob", "Engineer at Acme\nRequirements:\n- 3+ years of Swift")
        #expect(job["title"] != nil)
    }

    @Test func coldStartAndMatchAreFast() throws {
        let start = Date()
        let fresh = try Engine()
        let load = Date().timeIntervalSince(start) * 1000
        let library: JSON = try fresh.call("sampleLibrary")
        let postings: [String: String] = try fresh.call("samplePostings")
        let app: JSON = try fresh.call("createApplication", postings["platform"]!, "timing")
        let t0 = Date()
        let _: JSON = try fresh.call("match", app, library)
        let firstMatch = Date().timeIntervalSince(t0) * 1000
        print(String(format: "Engine load: %.1f ms, first match: %.1f ms", load, firstMatch))
        #expect(load < 500)
        #expect(firstMatch < 200)
    }
}
