import Foundation
import Testing
@testable import EleveCore
import EleveEngine
import CoreText
import CoreGraphics

private let posting = """
Platform Engineer at Brightwave

Requirements
- 4+ years of experience with Kubernetes and Terraform
- Experience with CI/CD pipelines using GitHub Actions
"""

private func tempDir() -> URL {
    let url = FileManager.default.temporaryDirectory.appending(path: "eleve-tests-\(UUID().uuidString)", directoryHint: .isDirectory)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
}

@MainActor
@Suite struct StoreTests {
    @Test func startsEmptyAndReady() async {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        #expect(store.phase == .ready)
        #expect(store.applications.isEmpty)
        #expect(store.librarySummary.isEmpty)
        #expect(!store.library.isNull, "an empty library, not null")
    }

    @Test func applicationsAreSavedAndReloaded() async throws {
        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        let id = try await store.startOpportunity(posting: posting, url: "https://example.com/job")
        #expect(store.application(id)?.summary.job.title == "Platform Engineer")
        #expect(try await store.startOpportunity(posting: posting) == id, "the same posting opens the saved one")

        let renamed = try await store.engine.call("__setIn", [.raw(try #require(store.application(id)).raw), .value(["job", "company"]), .value("Brightwave Labs")])
        try await store.putApplication(renamed)

        let reopened = AppStore(directory: dir, legacy: nil)
        await reopened.load()
        #expect(reopened.applications.count == 1)
        #expect(reopened.application(id)?.summary.job.company == "Brightwave Labs")

        try await reopened.deleteApplication(id)
        let again = AppStore(directory: dir, legacy: nil)
        await again.load()
        #expect(again.applications.isEmpty)
    }

    @Test func quickChangesRunInOrder() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        let id = try await store.startOpportunity(posting: posting)
        let raw = try #require(store.application(id)).raw
        let first = try await store.engine.call("__setIn", [.raw(raw), .value(["job", "title"]), .value("First")])
        let second = try await store.engine.call("__setIn", [.raw(raw), .value(["job", "title"]), .value("Second")])
        async let a: Void = store.putApplication(first)
        async let b: Void = store.putApplication(second)
        _ = try await (a, b)
        #expect(store.application(id)?.summary.job.title == "Second")
    }

    @Test func olderStatusesAreConvertedOnLoad() async throws {
        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        let id = try await store.startOpportunity(posting: posting)
        let raw = try #require(store.application(id)).raw.text
        var object = try #require(try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])
        object["status"] = "closed"
        object["statusLog"] = [["status": "ready", "at": 1], ["status": "closed", "at": 2]]
        let old = String(decoding: try JSONSerialization.data(withJSONObject: object), as: UTF8.self)
        try await FileStore(root: dir).writeApplication(id: id, old)

        let again = AppStore(directory: dir, legacy: nil)
        await again.load()
        #expect(again.application(id) != nil)
        let saved = try #require(await FileStore(root: dir).readApplications().texts.first)
        #expect(saved.contains("\"rejected\""))
        #expect(!saved.contains("\"closed\""))
        #expect(saved.contains("\"saved\""), "the status log is converted too")
    }
}

@MainActor
@Suite struct LegacyImportTests {
    /// Writes an AsyncStorage folder the way the Expo app does: small values in
    /// the manifest, large ones in a file named after the key's MD5.
    private func writeLegacy(_ values: [String: String]) throws -> LegacyStorage {
        let dir = tempDir().appending(path: "RCTAsyncLocalStorage_V1", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var manifest: [String: Any] = [:]
        for (key, value) in values {
            if value.utf8.count <= 1024 {
                manifest[key] = value
            } else {
                manifest[key] = NSNull()
                try Data(value.utf8).write(to: dir.appending(path: LegacyStorage.md5(key)))
            }
        }
        try JSONSerialization.data(withJSONObject: manifest).write(to: dir.appending(path: "manifest.json"))
        return LegacyStorage(directory: dir)
    }

    @Test func md5MatchesReactNative() {
        // RFC 1321 test vectors; React Native names files with the same lowercase hex.
        #expect(LegacyStorage.md5("abc") == "900150983cd24fb0d6963f7d28e17f72")
        #expect(LegacyStorage.md5("") == "d41d8cd98f00b204e9800998ecf8427e")
    }

    @Test func importsTheExpoStores() async throws {
        let engine = try Engine()
        let library = try engine.callRaw("sampleLibrary", [])
        let postings: [String: String] = try engine.callRaw("samplePostings", []).decode()
        let app = try engine.callRaw("createApplication", [.value(postings["platform"]!), "legacy-1"])
        let career = #"{"state":{"library":\#(library.text),"migrated":true,"migrationNote":null},"version":2}"#
        let apps = #"{"state":{"apps":[\#(app.text)]},"version":2}"#
        let legacy = try writeLegacy(["eleve:career:v2": career, "eleve:applications:v2": apps, "other": "x"])
        #expect(career.utf8.count > 1024, "exercises the separate-file path")

        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: legacy)
        await store.load()
        #expect(store.phase == .ready)
        #expect(store.librarySummary.roles.count > 0)
        #expect(store.application("legacy-1")?.summary.job.title == "Platform Engineer")
        #expect(store.importNote?.contains("1 application") == true)

        // Imported once: the second launch reads the native files and leaves the old data alone.
        let again = AppStore(directory: dir, legacy: legacy)
        await again.load()
        #expect(again.importNote == nil)
        #expect(again.applications.count == 1)
        #expect(legacy.value(forKey: "eleve:applications:v2") != nil, "old data is never deleted")
    }

    @Test func anImportCutShortFinishesOnTheNextLaunch() async throws {
        let engine = try Engine()
        let library = try engine.callRaw("sampleLibrary", [])
        let postings: [String: String] = try engine.callRaw("samplePostings", []).decode()
        let first = try engine.callRaw("createApplication", [.value(postings["platform"]!), "legacy-1"])
        let second = try engine.callRaw("createApplication", [.value(postings["sample"]!), "legacy-2"])
        let career = #"{"state":{"library":\#(library.text),"migrated":true,"migrationNote":null},"version":2}"#
        let apps = #"{"state":{"apps":[\#(first.text),\#(second.text)]},"version":2}"#
        let legacy = try writeLegacy(["eleve:career:v2": career, "eleve:applications:v2": apps])

        // The app stopped after writing the library and one application.
        let dir = tempDir()
        let files = FileStore(root: dir)
        try await files.setImportState(.started)
        try await files.writeCareer(library.text)
        try await files.writeApplication(id: "legacy-1", first.text)

        let store = AppStore(directory: dir, legacy: legacy)
        await store.load()
        #expect(store.phase == .ready)
        #expect(Set(store.applications.map(\.id)) == ["legacy-1", "legacy-2"], "the rest is imported, nothing twice")
        let state = await files.importState()
        #expect(state == .complete)

        // Once complete, it isn't imported again.
        try await store.startFresh()
        let again = AppStore(directory: dir, legacy: legacy)
        await again.load()
        #expect(again.applications.isEmpty)
    }

    @Test func installsThatImportedBeforeTheMarkAreNotImportedAgain() async throws {
        let engine = try Engine()
        let library = try engine.callRaw("sampleLibrary", [])
        let career = #"{"state":{"library":\#(library.text),"migrated":true,"migrationNote":null},"version":2}"#
        let legacy = try writeLegacy(["eleve:career:v2": career])
        let dir = tempDir()
        let files = FileStore(root: dir)
        try await files.writeCareer(try engine.callRaw("emptyLibrary", []).text)

        let store = AppStore(directory: dir, legacy: legacy)
        await store.load()
        #expect(store.librarySummary.isEmpty, "existing native data wins")
        #expect(store.importNote == nil)
        let state = await files.importState()
        #expect(state == .complete)
    }

    @Test func aChangeCutShortBetweenItsTwoFilesIsFinishedOnLaunch() async throws {
        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        let id = try await store.startOpportunity(posting: posting)
        let app = try #require(store.application(id)).raw
        let changedApp = try await store.engine.call("__setIn", [.raw(app), .value(["job", "title"]), .value("Renamed in the journal")])
        let changedLibrary = try await store.engine.call("addSkills", [.raw(store.library), .value(["Rust"])])

        // The journal was written, then the app stopped before either file.
        let files = FileStore(root: dir)
        try await files.beginChange(applicationID: id, application: changedApp.text, career: changedLibrary.text)

        let next = AppStore(directory: dir, legacy: nil)
        await next.load()
        #expect(next.phase == .ready)
        #expect(next.library.text.contains("Rust"))
        #expect(next.application(id)?.summary.job.title == "Renamed in the journal")
        let journal = await files.journalFile
        #expect(!FileManager.default.fileExists(atPath: journal.path))
    }

    @Test func startingFreshErasesEverythingAndStaysErased() async throws {
        let engine = try Engine()
        let library = try engine.callRaw("sampleLibrary", [])
        let career = #"{"state":{"library":\#(library.text),"migrated":true,"migrationNote":null},"version":2}"#
        let legacy = try writeLegacy(["eleve:career:v2": career])

        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: legacy)
        await store.load()
        _ = try await store.startOpportunity(posting: posting)
        _ = try await store.startOpportunity(posting: posting + "\n- Go")
        #expect(!store.librarySummary.isEmpty)
        #expect(store.applications.count == 2)

        try await store.startFresh()
        #expect(store.librarySummary.isEmpty)
        #expect(store.applications.isEmpty)
        #expect(store.importNote == nil)

        // The next launch stays empty: the Expo app's data is not imported again.
        let again = AppStore(directory: dir, legacy: legacy)
        await again.load()
        #expect(again.phase == .ready)
        #expect(again.librarySummary.isEmpty)
        #expect(again.applications.isEmpty)
        #expect(again.importNote == nil)
    }

    @Test func importsFirstVersionResumes() async throws {
        let resume = #"{"id":"r1","label":"My resume","basics":{"name":"Sam Example","email":"sam@example.com","headline":"","phone":"","location":"","links":[],"summary":""},"experience":[{"id":"e1","role":"Engineer","company":"Acme","location":"","start":"2019","end":"Present","bullets":["Built things"]}],"skills":[],"education":[],"sections":[],"job":{"title":"","company":"","url":"","posting":"","ignored":[]},"createdAt":1,"updatedAt":2}"#
        let legacy = try writeLegacy(["eleve:v1": #"{"state":{"resumes":[\#(resume)]},"version":1}"#])
        let store = AppStore(directory: tempDir(), legacy: legacy)
        await store.load()
        #expect(store.librarySummary.roles.first?.company == "Acme")
        #expect(store.importNote != nil)
    }

    @Test func nothingToImport() async throws {
        let legacy = try writeLegacy(["unrelated": "1"])
        let store = AppStore(directory: tempDir(), legacy: legacy)
        await store.load()
        #expect(store.importNote == nil)
        #expect(store.phase == .ready)
    }
}

@MainActor
@Suite struct LibraryAndImportTests {
    private func sampleStore() async throws -> AppStore {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        return store
    }

    @Test func importingFromTextWordAndPDF() async throws {
        let source = try await sampleStore()
        let postings = try await source.engine.call("samplePostings", as: [String: String].self)
        let made = try await source.engine.call("generate", [.value(postings["sample"]!), .raw(source.library)])
        let resume = try await source.engine.call("__pick", [.raw(made), "resume"])
        let text = try await source.resumeText(resume)
        #expect(text.localizedCaseInsensitiveContains("Alex Rivera"))
        #expect(try await source.resumeHTML(resume).contains("<h1>"))

        let docx = try DocxExporter().docx(resume: resume)
        let docxURL = tempDir().appending(path: "resume.docx")
        try FileManager.default.createDirectory(at: docxURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try docx.write(to: docxURL)
        let pdfURL = docxURL.deletingLastPathComponent().appending(path: "resume.pdf")
        try makePDF(text: text, at: pdfURL)

        for file in [docxURL, pdfURL] {
            let extracted = try ResumeText.extract(from: file)
            let read = try await source.engine.call("readResumeText", [.value(extracted)])
            let incoming = try await source.engine.call("__pick", [.raw(read), "library"])
            let summary = try incoming.decode(LibrarySummary.self)
            #expect(summary.roles.count == 3, "\(file.pathExtension): \(summary.roles.map(\.company))")
            #expect(summary.skills.count > 10)
        }
    }

    @Test func shortFilesAreRefused() throws {
        let url = tempDir().appending(path: "note.txt")
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try "Just a few words".write(to: url, atomically: true, encoding: .utf8)
        #expect(throws: ResumeText.Failure.self) { try ResumeText.extract(from: url) }
    }

    @Test func filesTooBigForAResumeAreRefused() throws {
        let dir = tempDir()
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let wordy = dir.appending(path: "wordy.txt")
        try String(repeating: "word ", count: 60_000).write(to: wordy, atomically: true, encoding: .utf8)
        #expect(throws: ResumeText.Failure.tooMuchText) { try ResumeText.extract(from: wordy) }

        let huge = dir.appending(path: "huge.txt")
        try Data(count: ResumeText.maxBytes + 1).write(to: huge)
        #expect(throws: ResumeText.Failure.tooBig(bytes: ResumeText.maxBytes + 1)) { try ResumeText.extract(from: huge) }
    }

    @Test func undoingARestorePutsEverythingBack() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        let mine = try await store.startOpportunity(posting: posting)
        let empty = store.library
        let before = store.applicationList

        let other = try await sampleStore()
        let came = try await other.startOpportunity(posting: posting + "\n- Go")
        try await store.applyRestore(library: other.library, changed: other.applications.map(\.raw))
        #expect(store.applications.count == 2)

        try await store.undoRestore(library: empty, before: before, restored: other.applicationList)
        #expect(store.applications.map(\.id) == [mine])
        #expect(store.library == empty)

        // One worked on after the restore stays.
        try await store.applyRestore(library: other.library, changed: other.applications.map(\.raw))
        let edited = try await store.engine.call("__merge", [.raw(try #require(store.application(came)).raw), .value(["updatedAt": 9_999_999_999_999])])
        try await store.putApplication(edited)
        try await store.undoRestore(library: empty, before: before, restored: other.applicationList)
        #expect(Set(store.applications.map(\.id)) == [mine, came])
    }

    @Test func aScoreIsSavedOntoTheApplicationAsItIsNow() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        let id = try await store.startOpportunity(posting: posting)
        let renamed = try await store.engine.call("__setIn", [.raw(try #require(store.application(id)).raw), .value(["job", "title"]), .value("Edited meanwhile")])
        try await store.putApplication(renamed)
        try await store.setInApplication(id, path: ["scans", "resume"], value: 81)
        let now = try #require(store.application(id))
        #expect(now.summary.job.title == "Edited meanwhile")
        #expect(now.raw.text.contains(#""scans":{"resume":81}"#))
    }

    @Test func copiesFromEarlierVersionsAreRemoved() async throws {
        let dir = tempDir()
        let old = dir.appending(path: "snapshots.json")
        try "[]".write(to: old, atomically: true, encoding: .utf8)
        await AppStore(directory: dir, legacy: nil).load()
        #expect(!FileManager.default.fileExists(atPath: old.path))
    }
}

@MainActor
@Suite struct DamagedFileTests {
    /// A library that isn't text, is cut short, is empty, or is some other JSON never counts as an empty library.
    @Test(arguments: [Data([0xFF, 0xFE, 0x00, 0xD8]), Data(#"{"version":2,"roles":[{"#.utf8), Data(), Data("[1,2]".utf8)])
    func aDamagedLibraryIsNeverSavedOver(_ bytes: Data) async throws {
        let dir = tempDir()
        let good = AppStore(directory: dir, legacy: nil)
        await good.load()
        let id = try await good.startOpportunity(posting: posting)
        let career = dir.appending(path: "career.json")
        try bytes.write(to: career)

        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        guard case .failed = store.phase else { Issue.record("loaded a damaged library"); return }
        #expect(store.damaged?.lastPathComponent == "career.json")
        await #expect(throws: StoreError.self) { try await store.useSampleLibrary() }
        #expect(try Data(contentsOf: career) == bytes)

        // Starting without it keeps the file and the opportunities.
        await store.startWithoutDamagedFile()
        #expect(store.phase == .ready)
        #expect(store.damaged == nil)
        #expect(store.librarySummary.isEmpty)
        #expect(store.application(id) != nil)
        let aside = dir.appending(path: "unreadable")
        let kept = try #require(try FileManager.default.contentsOfDirectory(at: aside, includingPropertiesForKeys: nil).first)
        #expect(try Data(contentsOf: kept) == bytes)

        // Erase everything takes it too.
        try await store.startFresh()
        #expect(!FileManager.default.fileExists(atPath: aside.path))
    }

    @Test func applicationsThatCantBeReadAreCountedAndLeftAlone() async throws {
        let dir = tempDir()
        let good = AppStore(directory: dir, legacy: nil)
        await good.load()
        _ = try await good.startOpportunity(posting: posting)
        let folder = dir.appending(path: "applications")
        let names = ["bytes.json": Data([0xFF, 0xD8]), "cut.json": Data(#"{"id":"x""#.utf8)]
        for (name, data) in names { try data.write(to: folder.appending(path: name)) }

        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        #expect(store.phase == .ready)
        #expect(store.applications.count == 1)
        #expect(store.unreadableApplications == 2)
        for (name, data) in names { #expect(try Data(contentsOf: folder.appending(path: name)) == data) }

        try await store.startFresh()
        #expect(store.unreadableApplications == 0)
        #expect(!FileManager.default.fileExists(atPath: folder.appending(path: "bytes.json").path))
    }

    @Test func aDamagedPendingChangeDoesntLockTheApp() async throws {
        let dir = tempDir()
        try "{".write(to: dir.appending(path: "pending-change.json"), atomically: true, encoding: .utf8)
        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        #expect(store.damaged?.lastPathComponent == "pending-change.json")
        await store.startWithoutDamagedFile()
        #expect(store.phase == .ready)
    }

    @Test func sharedFilesAreRemoved() throws {
        let url = try SharedFiles.write(Data("x".utf8), name: "a.txt")
        #expect(FileManager.default.fileExists(atPath: url.path))
        SharedFiles.clear()
        #expect(!FileManager.default.fileExists(atPath: SharedFiles.folder.path))
    }
}

/// A plain PDF of some text, for testing import.
private func makePDF(text: String, at url: URL) throws {
    var box = CGRect(x: 0, y: 0, width: 612, height: 792)
    guard let context = CGContext(url as CFURL, mediaBox: &box, nil) else { throw CocoaError(.fileWriteUnknown) }
    let attributed = NSAttributedString(string: text, attributes: [.font: CTFontCreateWithName("Helvetica" as CFString, 9, nil)])
    let setter = CTFramesetterCreateWithAttributedString(attributed)
    var start = 0
    while start < attributed.length {
        context.beginPDFPage(nil)
        let path = CGPath(rect: box.insetBy(dx: 40, dy: 40), transform: nil)
        let frame = CTFramesetterCreateFrame(setter, CFRange(location: start, length: 0), path, nil)
        CTFrameDraw(frame, context)
        let visible = CTFrameGetVisibleStringRange(frame)
        context.endPDFPage()
        guard visible.length > 0 else { break }
        start += visible.length
    }
    context.closePDF()
}
