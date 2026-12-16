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
        let id = try await store.createApplication(posting: posting)
        #expect(store.application(id)?.summary.job.title == "Platform Engineer")
        #expect(store.application(id)?.summary.step == .job)

        try await store.updateApplication(id, "goTo") { app, _ in [.raw(app), "matches"] }
        #expect(store.application(id)?.summary.step == .matches)

        let reopened = AppStore(directory: dir, legacy: nil)
        await reopened.load()
        #expect(reopened.applications.count == 1)
        #expect(reopened.application(id)?.summary.step == .matches)
        #expect(reopened.application(id)?.summary.furthest == .matches)

        try await reopened.deleteApplication(id)
        let again = AppStore(directory: dir, legacy: nil)
        await again.load()
        #expect(again.applications.isEmpty)
    }

    @Test func quickChangesRunInOrder() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        let id = try await store.createApplication(posting: posting)
        async let a: Void = store.updateApplication(id, "goTo") { app, _ in [.raw(app), "matches"] }
        async let b: Void = store.updateApplication(id, "goTo") { app, _ in [.raw(app), "story"] }
        _ = try await (a, b)
        #expect(store.application(id)?.summary.step == .story)
        #expect(store.application(id)?.summary.furthest == .story)
    }

    @Test func libraryAndFlowChanges() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        try await store.updateLibrary("addSkills") { lib in [.raw(lib), .value(["k8s", "Terraform"])] }
        #expect(store.librarySummary.skills.contains("Kubernetes"))
        let id = try await store.createApplication(posting: posting)
        try await store.updateApplication(id, "startResume") { app, lib in [.raw(app), .raw(lib)] }
        try await store.transition(id, "finishExport")
        #expect(store.application(id)?.summary.status == .saved)
    }

    @Test func olderStatusesAreConvertedOnLoad() async throws {
        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        let id = try await store.createApplication(posting: posting)
        let raw = try #require(store.application(id)).raw.text
        var object = try #require(try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])
        object["status"] = "closed"
        object["statusLog"] = [["status": "ready", "at": 1], ["status": "closed", "at": 2]]
        let old = String(decoding: try JSONSerialization.data(withJSONObject: object), as: UTF8.self)
        try await FileStore(root: dir).writeApplication(id: id, old)

        let again = AppStore(directory: dir, legacy: nil)
        await again.load()
        #expect(again.application(id)?.summary.status == .rejected)
        let saved = try #require(await FileStore(root: dir).readApplications().first)
        #expect(saved.contains("\"rejected\""))
        #expect(!saved.contains("\"closed\""))
        #expect(saved.contains("\"saved\""), "the status log is converted too")
    }

    @Test func olderStatusNamesDecode() throws {
        let decode = { (s: String) in try JSONDecoder().decode(AppStatus.self, from: Data("\"\(s)\"".utf8)) }
        #expect(try decode("draft") == .saved)
        #expect(try decode("ready") == .saved)
        #expect(try decode("closed") == .rejected)
        #expect(try decode("withdrawn") == .withdrawn)
        #expect(try decode("unheard-of") == .saved)
    }

    @Test func unknownApplicationIsAnError() async {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        await #expect(throws: StoreError.self) {
            try await store.updateApplication("nope", "goTo") { app, _ in [.raw(app), "story"] }
        }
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
        let id = try await store.createApplication(posting: posting)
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

    @Test func failedJournalWriteBlocksEraseUntilRecovery() async throws {
        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        let id = try await store.createApplication(posting: posting)
        try await store.goStep(id, .review)

        let fm = FileManager.default
        let appFile = dir.appending(path: "applications/\(id).json")
        let original = dir.appending(path: "original.json")
        try fm.moveItem(at: appFile, to: original)
        try fm.createDirectory(at: appFile, withIntermediateDirectories: false)
        await #expect(throws: (any Error).self) { try await store.finishExport(id, label: "Test") }
        let journal = await FileStore(root: dir).journalFile
        #expect(fm.fileExists(atPath: journal.path))
        await #expect(throws: StoreError.self) { try await store.startFresh() }

        try fm.removeItem(at: appFile)
        try fm.moveItem(at: original, to: appFile)
        await store.load()
        #expect(store.phase == .ready)
        #expect(!fm.fileExists(atPath: journal.path))
        try await store.startFresh()
        let next = AppStore(directory: dir, legacy: nil)
        await next.load()
        #expect(next.applications.isEmpty)
    }

    @Test func startingFreshErasesEverythingAndStaysErased() async throws {
        let engine = try Engine()
        let library = try engine.callRaw("sampleLibrary", [])
        let career = #"{"state":{"library":\#(library.text),"migrated":true,"migrationNote":null},"version":2}"#
        let legacy = try writeLegacy(["eleve:career:v2": career])

        let dir = tempDir()
        let store = AppStore(directory: dir, legacy: legacy)
        await store.load()
        _ = try await store.createApplication(posting: posting)
        _ = try await store.createApplication(posting: posting)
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
@Suite struct FlowActionTests {
    private func storeWithSample() async throws -> (AppStore, String) {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        let postings = try await store.engine.call("samplePostings", as: [String: String].self)
        let id = try await store.createApplication(posting: postings["sample"]!)
        return (store, id)
    }

    @Test func flowViewMatchesTheWeb() async throws {
        let (store, id) = try await storeWithSample()
        let view = try await store.flowView(id)
        #expect(view.job.title == "Senior Full-Stack Engineer")
        #expect(Int(view.score.alignment) == 56, "the web gives partial credit for the JavaScript and TypeScript tenure requirement")
        #expect(!view.libraryEmpty)
        #expect(view.report.matchingSkills.contains("React"))
        #expect(!view.examplesToCheck.isEmpty)
    }

    @Test func confirmingAndDismissingExamples() async throws {
        let (store, id) = try await storeWithSample()
        let before = try await store.flowView(id)
        let first = try #require(before.examplesToCheck.first)
        let revision = store.revision
        try await store.confirmEvidence(id, requirement: first.match.id, evidence: first.evidence.id)
        #expect(store.revision > revision)
        let afterConfirm = try await store.flowView(id)
        #expect(afterConfirm.detail.confirmed[first.match.id] == [first.evidence.id])
        #expect(!afterConfirm.examplesToCheck.contains(first))

        let next = try #require(afterConfirm.examplesToCheck.first)
        try await store.rejectEvidence(id, evidence: next.evidence.id)
        let afterReject = try await store.flowView(id)
        #expect(afterReject.hidden.map(\.id).contains(next.evidence.id))
        try await store.restoreEvidence(id, evidence: next.evidence.id)
        #expect(try await store.flowView(id).hidden.isEmpty)
    }

    @Test func editingTheJob() async throws {
        let (store, id) = try await storeWithSample()
        try await store.setJobField(id, .company, to: "Northwind Analytics")
        #expect(store.application(id)?.summary.job.company == "Northwind Analytics")
        let view = try await store.flowView(id)
        #expect(!view.detail.job.posting.isEmpty, "the rest of the job is kept")
        try await store.setIgnored(id, ["React"])
        let ignored = try await store.flowView(id)
        #expect(!ignored.job.requiredSkills.contains("React"))
        #expect(ignored.detail.ignored == ["React"])
    }

    @Test func emptyLibrary() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        let id = try await store.createApplication(posting: "Engineer at Acme\nRequirements:\n- 3+ years of Swift")
        #expect(try await store.flowView(id).libraryEmpty)
    }
}

@MainActor
@Suite struct StoryRefineTests {
    private func store() async throws -> (AppStore, String) {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        let postings = try await store.engine.call("samplePostings", as: [String: String].self)
        let id = try await store.createApplication(posting: postings["sample"]!)
        return (store, id)
    }

    @Test func storyQuestionsAndAnswers() async throws {
        let (store, id) = try await store()
        try await store.goStep(id, .story)
        #expect(try await store.flowView(id).detail.baseline != nil, "reaching Story records the starting score")
        let story = try await store.storyView(id)
        let q = try #require(story.questions.first)
        #expect(story.questionNumber == 1)
        #expect(story.targets.last?.target.kind == "loose")

        try await store.skipRequirement(id, q.requirementId)
        let skipped = try await store.storyView(id)
        #expect(skipped.skipped.map(\.id) == [q.requirementId])
        try await store.unskipRequirement(id, q.requirementId)

        let text = "Built a GraphQL gateway for 12 services used by 3 product teams"
        let help = try await store.exampleHelp(text, skills: q.skills)
        #expect(help.hasNumber)
        let roles = store.librarySummary.roles.count
        try await store.answerWithNew(id, requirement: q.requirementId, text: text, target: story.targets[0].target, saveToLibrary: true, skills: help.mentioned)
        #expect(try await store.storyView(id).questions.count == story.questions.count - 1)
        #expect(store.librarySummary.roles.count == roles)
        #expect(store.library.text.contains("GraphQL gateway"), "saved to the career library")
    }

    @Test func keepingAnExampleForThisApplicationOnly() async throws {
        let (store, id) = try await store()
        try await store.goStep(id, .story)
        let q = try #require(try await store.storyView(id).questions.first)
        let loose = ExampleTarget.Ref(kind: "loose", id: nil)
        try await store.answerWithNew(id, requirement: q.requirementId, text: "Ran a study group on distributed systems for 20 people", target: loose, saveToLibrary: false, skills: [])
        #expect(!store.library.text.contains("study group"))
        #expect(store.application(id)!.raw.text.contains("study group"))
    }

    @Test func refineEditsTheDraft() async throws {
        let (store, id) = try await store()
        #expect(try await store.resumeView(id) == nil, "no draft before Refine")
        try await store.goStep(id, .resume)
        let view = try #require(try await store.resumeView(id))
        #expect(view.sections.first == .summary)
        let bullet = try #require(view.draft.roles.first?.bullets.first)

        try await store.editDraft(id, [
            .set(["headline"], value: .string("Full-Stack Engineer")),
            .set(["roles", 0, "bullets", .id(bullet.id), "text"], value: .string("Rewrote the dashboard in React, 40% faster")),
            .move(["roles", 0, "bullets", .id(bullet.id)], by: 1),
            .pushBullet(["roles", 0, "bullets"], text: "A new bullet", sourceId: nil),
        ])
        let edited = try #require(try await store.resumeView(id))
        #expect(edited.draft.headline == "Full-Stack Engineer")
        let bullets = edited.draft.roles[0].bullets
        #expect(bullets[1].text == "Rewrote the dashboard in React, 40% faster")
        #expect(bullets.last?.text == "A new bullet")
        #expect(bullets.last?.id.isEmpty == false)
        #expect(edited.roles[0].bullets[1].canSaveWording)

        try await store.saveBulletToLibrary(id, role: edited.draft.roles[0].roleId, bullet: bullets.last!.id)
        #expect(try await store.resumeView(id)?.draft.roles[0].bullets.last?.sourceId != nil)

        try await store.addSkill(id, "rust")
        #expect(try await store.resumeView(id)?.draft.skills.last == "Rust")
        try await store.addCredential(id, kind: "certification", title: "CKA", org: "CNCF", year: "2024")
        #expect(try await store.resumeView(id)?.draft.credentials.last?.title == "CKA")

        try await store.goSection(id, .experience, markDone: true)
        let moved = try #require(try await store.resumeView(id))
        #expect(moved.section == .experience)
        #expect(moved.reviewed == [.summary])

        try await store.rebuildDraft(id)
        let rebuilt = try #require(try await store.resumeView(id))
        #expect(rebuilt.reviewed.isEmpty)
        #expect(rebuilt.draft.headline != "Full-Stack Engineer")
    }

    @Test func improvementsApplyOnlyWhenAccepted() async throws {
        let (store, id) = try await store()
        try await store.goStep(id, .resume)
        for section in ResumeSection.allCases {
            guard let (imp, draft) = try await store.suggestImprovement(id, section) else { continue }
            #expect(imp.after.alignment >= imp.before.alignment)
            let before = try await store.resumeView(id)?.draft
            try await store.applyDraft(id, draft, label: "Improved \(section.rawValue)")
            #expect(try await store.resumeView(id)?.draft != before)
            return
        }
    }
}

@MainActor
@Suite struct ReviewTests {
    @Test func exportSavesAVersionAndMarksReady() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        let postings = try await store.engine.call("samplePostings", as: [String: String].self)
        let id = try await store.createApplication(posting: postings["sample"]!)
        #expect(try await store.reviewView(id) == nil)
        try await store.goStep(id, .review)
        let (view, resume) = try #require(try await store.reviewView(id))
        #expect(view.baseline != nil)
        #expect(!view.fileBase.isEmpty)
        #expect(view.versions.isEmpty)
        #expect(try await store.resumeHTML(resume).contains("<h1>"))
        #expect(try await store.resumeText(resume).localizedCaseInsensitiveContains("Alex Rivera"))

        try await store.finishExport(id, label: "PDF export")
        #expect(store.application(id)?.summary.status == .saved)
        let after = try #require(try await store.reviewView(id)).0
        #expect(after.versions.map(\.label) == ["PDF export"])
        #expect(store.library.text.contains("usedIn"), "the library remembers what was used")
        #expect(try await store.versionResume(id, version: after.versions[0].id).text.contains("Alex Rivera"))

        try await store.setStatus(id, .applied)
        #expect(store.application(id)?.summary.status == .applied)
    }

    @Test func revisitingEarlierSteps() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        let postings = try await store.engine.call("samplePostings", as: [String: String].self)
        let id = try await store.createApplication(posting: postings["sample"]!)
        try await store.goStep(id, .story)
        let q = try #require(try await store.storyView(id).questions.first)
        try await store.skipRequirement(id, q.requirementId)
        try await store.goStep(id, .review)
        try await store.revisit(id, step: .story, requirement: q.requirementId)
        #expect(store.application(id)?.summary.step == .story)
        #expect(try await store.storyView(id).skipped.isEmpty)
        try await store.revisit(id, step: .resume, section: .skills)
        #expect(try await store.resumeView(id)?.section == .skills)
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

    @Test func editingTheLibrary() async throws {
        let store = AppStore(directory: tempDir(), legacy: nil)
        await store.load()
        #expect(try await store.libraryView().empty)
        try await store.setProfile("name", "Sam Lee")
        try await store.setProfile("links", "linkedin.com/in/sam\n\ngithub.com/sam")
        try await store.saveRole(nil, RoleFields(title: "Analyst", company: "Summit", start: "2021", end: "Present"), lines: ["Cut reporting time from 3 days to 4 hours", ""])
        var view = try await store.libraryView()
        #expect(view.profile.name == "Sam Lee")
        #expect(view.profile.links == ["linkedin.com/in/sam", "github.com/sam"])
        let role = try #require(view.roles.first)
        #expect(role.achievements.count == 1)

        try await store.addAchievement(.role(role.id), "Trained 12 new staff on the reporting tools")
        try await store.saveRole(role.id, RoleFields(title: "Senior Analyst", company: "Summit", start: "2021", end: "Present"), lines: [])
        view = try await store.libraryView()
        #expect(view.roles[0].title == "Senior Analyst")
        #expect(view.roles[0].achievements.count == 2)
        let first = view.roles[0].achievements[0]
        try await store.updateAchievement(first.id, "Cut reporting time from 3 days to 2 hours")
        try await store.removeAchievement(view.roles[0].achievements[1].id)
        view = try await store.libraryView()
        #expect(view.roles[0].achievements.map(\.text) == ["Cut reporting time from 3 days to 2 hours"])

        try await store.addLibrarySkills("SQL, Excel ,  ")
        try await store.removeLibrarySkill("Excel")
        try await store.addProject()
        try await store.addLibraryCredential(kind: "education")
        view = try await store.libraryView()
        #expect(view.skills == ["SQL"])
        try await store.setInLibrary("projects", view.projects[0].id, "name", "Budget tool")
        try await store.setInLibrary("credentials", view.credentials[0].id, "title", "BA Economics")
        view = try await store.libraryView()
        #expect(view.projects[0].name == "Budget tool")
        #expect(view.credentials[0].title == "BA Economics")
        try await store.removeFromLibrary("roles", view.roles[0].id)
        #expect(try await store.libraryView().roles.isEmpty)
    }

    @Test func importingFromTextWordAndPDF() async throws {
        let source = try await sampleStore()
        let postings = try await source.engine.call("samplePostings", as: [String: String].self)
        let id = try await source.createApplication(posting: postings["sample"]!)
        try await source.goStep(id, .review)
        let (_, resume) = try #require(try await source.reviewView(id))
        let text = try await source.resumeText(resume)

        let docx = try DocxExporter().docx(resume: resume)
        let docxURL = tempDir().appending(path: "resume.docx")
        try FileManager.default.createDirectory(at: docxURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try docx.write(to: docxURL)
        let pdfURL = docxURL.deletingLastPathComponent().appending(path: "resume.pdf")
        try makePDF(text: text, at: pdfURL)

        for file in [docxURL, pdfURL] {
            let extracted = try ResumeText.extract(from: file)
            let store = AppStore(directory: tempDir(), legacy: nil)
            await store.load()
            let (preview, incoming) = try await store.importPreview(extracted)
            #expect(preview.counts.roles == 3, "\(file.pathExtension): \(preview.roles.map(\.label))")
            #expect(preview.counts.skills > 10)
            let message = try await store.importLibrary(incoming)
            #expect(message.hasPrefix("Added 3 roles"))
            #expect(try await store.importLibrary(incoming).hasPrefix("Everything in that resume was already"))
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

    @Test func snapshotsAreTakenBeforeBigChangesAndErasedWithEverything() async throws {
        let store = try await sampleStore()
        let backup = try await store.backupJSON()
        #expect(try await store.engine.call("__length", [.raw(try await store.snapshots())], as: Int.self) == 0)

        // Restoring keeps a copy of what was here first.
        _ = try #require(try await store.restoreBackup(backup))
        let first = try await store.snapshots()
        #expect(try await store.engine.call("__length", [.raw(first)], as: Int.self) == 1)

        // An empty device has nothing to keep.
        let empty = AppStore(directory: tempDir(), legacy: nil)
        await empty.load()
        _ = try #require(try await empty.restoreBackup(backup))
        #expect(try await empty.engine.call("__length", [.raw(try await empty.snapshots())], as: Int.self) == 0)

        // Starting fresh removes them with everything else.
        try await store.startFresh()
        #expect(try await store.engine.call("__length", [.raw(try await store.snapshots())], as: Int.self) == 0)
    }

    @Test func applicationsListAndBackup() async throws {
        let store = try await sampleStore()
        let postings = try await store.engine.call("samplePostings", as: [String: String].self)
        let a = try await store.createApplication(posting: postings["sample"]!)
        let b = try await store.createApplication(posting: postings["platform"]!)
        try await store.goStep(a, .story)
        let rows = try await store.applicationRows()
        #expect(rows.count == 2)
        #expect(rows.first { $0.id == a }?.detail.contains("not sent yet") == true)

        let backup = try await store.backupJSON()
        try await store.deleteApplication(b)
        #expect(store.applications.count == 1)

        // Restoring merges into what is already on the device, as on the web.
        let other = AppStore(directory: tempDir(), legacy: nil)
        await other.load()
        try await other.saveRole(nil, RoleFields(title: "Barista", company: "Corner Cafe", start: "2015", end: "2017"), lines: ["Trained 6 new staff"])
        #expect(try await other.restoreBackup("{\"nope\":1}") == nil)
        #expect(try await other.restoreBackup("not json") == nil)
        let message = try #require(try await other.restoreBackup(backup))
        #expect(message == "Restored your career library and added 2 applications.")
        #expect(other.applications.count == 2)
        let roles = try await other.libraryView().roles.map(\.label)
        #expect(roles.contains("Barista, Corner Cafe"), "the role already here is kept")
        #expect(roles.count == 4, "plus the backup's 3 roles")
        #expect(try await other.restoreBackup(backup) == "Restored your career library.", "nothing is added twice")

        // A more recently changed copy replaces the one here; an older one doesn't.
        try await store.goStep(a, .resume)
        let newer = try await store.backupJSON()
        #expect(try await other.restoreBackup(newer) == "Restored your career library and updated 1 application.")
        #expect(other.application(a)?.summary.step == .resume)
        #expect(try await other.restoreBackup(backup) == "Restored your career library.")
        #expect(other.application(a)?.summary.step == .resume)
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
