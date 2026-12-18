import Foundation
import Testing
@testable import EleveEngine

@Suite struct DocxTests {
    @Test func wordExportRunsInJavaScriptCore() throws {
        let engine = try Engine()
        let lib = try engine.callRaw("sampleLibrary", [])
        let posting = try engine.call("samplePostings", as: [String: String].self)["sample"]!
        let made = try engine.callRaw("generate", [.value(posting), .raw(lib)])
        let resume = try engine.callRaw("__pick", [.raw(made), "resume"])
        let data = try DocxExporter().docx(resume: resume)
        #expect(data.prefix(2) == Data("PK".utf8), "a .docx is a zip file")
        #expect(data.count > 5_000)
    }
}
