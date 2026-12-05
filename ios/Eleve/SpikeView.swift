import SwiftUI
import EleveEngine

/// M0 spike: runs the shared engine on the sample profile against each sample
/// job and shows the results and timings. Not the real app.
///
/// Engine data the screen doesn't read stays as raw JSON strings, and the work
/// runs off the main thread, which is the pattern the real app will use.
struct SpikeView: View {
    struct Row: Identifiable, Sendable {
        let id: String
        let title: String
        let alignment: Double
        let readiness: Double
        let strong: Int
        let partial: Int
        let gaps: Int
        let questions: Int
        let engineMs: Double
        let totalMs: Double
        var warmEngineMs: Double = 0
    }

    struct Timings: Sendable {
        var create = 0.0
        var evaluate = 0.0
        var rows: [Row] = []
        var functions = 0
    }

    @State private var timings: Timings?
    @State private var error: String?

    var body: some View {
        NavigationStack {
            List {
                if let t = timings {
                    Section("Engine") {
                        LabeledContent("Start (total)", value: String(format: "%.1f ms", t.create))
                        LabeledContent("Evaluate engine.js", value: String(format: "%.1f ms", t.evaluate))
                        LabeledContent("Functions", value: "\(t.functions)")
                    }
                    ForEach(t.rows) { row in
                        Section(row.title) {
                            LabeledContent("Alignment", value: String(format: "%.0f", row.alignment))
                            LabeledContent("Readiness", value: String(format: "%.0f", row.readiness))
                            LabeledContent("Requirements", value: "\(row.strong) strong · \(row.partial) partial · \(row.gaps) gaps")
                            LabeledContent("Story questions", value: "\(row.questions)")
                            LabeledContent("Engine time", value: String(format: "%.0f ms", row.engineMs))
                            LabeledContent("Whole flow", value: String(format: "%.0f ms", row.totalMs))
                            LabeledContent("Engine time, second run", value: String(format: "%.0f ms", row.warmEngineMs))
                        }
                    }
                } else if error == nil {
                    ProgressView()
                }
                if let error {
                    Section("Error") { Text(error).font(.footnote.monospaced()) }
                }
            }
            .navigationTitle("Elevé engine")
            .toolbar { Button("Run again") { Task { await run() } } }
            .task { await run() }
        }
    }

    private func run() async {
        do {
            timings = try await Task.detached(priority: .userInitiated) { try Self.measure() }.value
            error = nil
        } catch {
            self.error = String(describing: error)
        }
    }

    nonisolated private static func ms(since start: UInt64) -> Double { Double(DispatchTime.now().uptimeNanoseconds - start) / 1_000_000 }

    nonisolated private static func measure() throws -> Timings {
        struct Score: Decodable { let alignment: Double; let readiness: Double }
        struct Report: Decodable {
            struct Match: Decodable { let coverage: String }
            let requirements: [Match]
        }
        struct Job: Decodable { let title: String }
        struct Count: Decodable { init(from decoder: Decoder) throws {} }
        struct DraftOnly: Decodable {}

        var t = Timings()
        let t0 = DispatchTime.now().uptimeNanoseconds
        let engine = try Engine()
        t.create = ms(since: t0)
        t.evaluate = engine.evaluateMilliseconds
        t.functions = try engine.functions().count

        var engineMs = 0.0
        func call(_ fn: String, _ args: String...) throws -> String {
            let start = DispatchTime.now().uptimeNanoseconds
            defer { engineMs += ms(since: start) }
            return try engine.callJSON(fn, argsJSON: "[\(args.joined(separator: ","))]")
        }
        func decode<T: Decodable>(_ json: String) throws -> T { try JSONDecoder().decode(T.self, from: Data(json.utf8)) }
        func quoted(_ s: String) throws -> String { String(decoding: try JSONEncoder().encode(s), as: UTF8.self) }

        let library = try call("sampleLibrary")
        let postings: [String: String] = try decode(try call("samplePostings"))
        for pass in 0..<2 {
        for (index, key) in ["sample", "platform", "lowMatch"].enumerated() {
            engineMs = 0
            let start = DispatchTime.now().uptimeNanoseconds
            let app = try call("createApplication", try quoted(postings[key]!), try quoted(key))
            let job = try call("analyze", app)
            let report = try call("match", app, library, job)
            let questions: [Count] = try decode(try call("storyQuestions", app, library, report))
            let started = try call("startResume", app, library)
            // Pull the draft out with the engine's own JSON, not a Swift model.
            let draft = try engine.callJSON("__pick", argsJSON: "[\(started),\"draft\"]")
            let score: Score = try decode(try call("scoreDraft", draft, library, started, job))
            let r: Report = try decode(report)
            let count = { (c: String) in r.requirements.filter { $0.coverage == c }.count }
            let title = (try? decode(job) as Job)?.title ?? key
            if pass == 1 { t.rows[index].warmEngineMs = engineMs; continue }
            t.rows.append(Row(id: key, title: title, alignment: score.alignment, readiness: score.readiness, strong: count("strong"), partial: count("partial"), gaps: count("gap"), questions: questions.count, engineMs: engineMs, totalMs: ms(since: start)))
        }
        }
        return t
    }
}

#Preview { SpikeView() }
