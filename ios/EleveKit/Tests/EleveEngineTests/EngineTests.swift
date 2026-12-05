import Foundation
import Testing
@testable import EleveEngine

@Suite struct DocxTests {
    @Test func wordExportRunsInJavaScriptCore() throws {
        let engine = try Engine()
        let lib = try engine.callRaw("sampleLibrary", [])
        let posting = try engine.call("samplePostings", as: [String: String].self)["sample"]!
        let app = try engine.callRaw("createApplication", [.value(posting)])
        let state = try engine.callRaw("__goStep", [.raw(RawJSON(#"{"app":\#(app.text),"lib":\#(lib.text)}"#)), "resume"])
        let resume = try engine.callRaw("__pick", [.raw(try engine.callRaw("__reviewView", [.raw(try engine.callRaw("__pick", [.raw(state), "app"])), .raw(lib)])), "resume"])
        let data = try DocxExporter().docx(resume: resume)
        #expect(data.prefix(2) == Data("PK".utf8), "a .docx is a zip file")
        #expect(data.count > 5_000)
    }
}
