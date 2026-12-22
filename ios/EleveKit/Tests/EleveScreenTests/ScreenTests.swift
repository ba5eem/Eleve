import Foundation
import Testing
@testable import EleveUI
import EleveCore
import EleveEngine

private let posting = """
Platform Engineer at Brightwave

Requirements
- 4+ years of experience with Kubernetes and Terraform
- Experience with CI/CD pipelines using GitHub Actions
"""

/// The screens' models, on the real engine and a store in a temporary folder.
@MainActor
@Suite(.serialized) struct ScreenTests {
    private func model() async throws -> NextModel {
        let store = AppStore(directory: FileManager.default.temporaryDirectory.appending(path: "eleve-screens-\(UUID().uuidString)", directoryHint: .isDirectory), legacy: nil)
        await store.load()
        try await store.useSampleLibrary()
        let model = NextModel(store: store)
        await model.refresh()
        return model
    }

    @Test func onlyPaperAndGlacierAreLight() {
        #expect(EvThemeID.allCases.filter { $0.palette.light } == [.paper, .glacier])
    }

    @Test func anEditDuringAScanIsKept() async throws {
        let model = try await model()
        await model.start(posting: posting)
        let resume = model.resume
        let line = try #require(resume.doc?.groups.first?.bullets.first)
        async let scan = resume.runScan(reduceMotion: false)
        try await Task.sleep(for: .milliseconds(200))
        await resume.saveEdit(line.id, "Edited while the scan ran")
        #expect(await scan != nil)
        let saved = try #require(model.openApp).raw.text
        #expect(saved.contains("Edited while the scan ran"))
        #expect(saved.contains(#""scans":{"resume":"#))
        #expect(resume.card?.stale == false, "it read the line as edited")
        #expect(!resume.scanning)
    }

    @Test func aScanDoesntFollowToAnotherOpportunity() async throws {
        let model = try await model()
        await model.start(posting: posting)
        let first = try #require(model.openID)
        async let scan = model.resume.runScan(reduceMotion: true)
        try await Task.sleep(for: .milliseconds(100))
        await model.start(posting: "Data Engineer at Quillmark\n\nRequirements\n- Strong SQL and Python skills for reporting")
        #expect(model.openID != first)
        #expect(await scan == nil)
        #expect(model.resume.card == nil)
        #expect(!model.resume.scanning)
        #expect(model.openApp?.raw.text.contains(#""scans":{"#) == false)
    }

    @Test func correctedDetailsReachTheLetter() async throws {
        let model = try await model()
        await model.start(posting: posting)
        let form = try #require(await model.detailsForm())
        #expect(form.fields.map(\.key) == ["title", "company", "url"])
        #expect(await model.saveDetails(["title": "Engineer", "company": "Quillmark", "url": "javascript:alert(1)"]) != nil)
        #expect(await model.saveDetails(["title": "Staff Engineer", "company": "Quillmark", "url": ""]) == nil)
        #expect(model.opportunity?.title == "Staff Engineer")
        #expect(model.letter.page?.greeting == "Dear Quillmark hiring team,")
    }

    @Test func theSummaryCanBeRemovedAndPutBack() async throws {
        let model = try await model()
        await model.start(posting: posting)
        let was = try #require(model.resume.doc?.text("summary"))
        await model.resume.openMenu("summary")
        await model.resume.act("remove")
        #expect(model.resume.doc?.text("summary") == "")
        await model.resume.undo()
        #expect(model.resume.doc?.text("summary") == was)
    }

    @Test func everythingFromAResumeCanBeMarkedReady() async throws {
        let model = try await model()
        let library = model.library
        await library.refresh()
        await library.eraseEverything()
        await library.readResume("Sam Example\nsam@example.com\n\nEXPERIENCE\nSenior Engineer, Northwind Analytics Mar 2022 – Present | Remote\nLed the rebuild of the customer dashboard in React and Node.js, cutting load time by 45%.\n\nSKILLS\nJavaScript, Node.js, React, PostgreSQL")
        await library.confirmImport()
        let waiting = { library.filters.first { $0.id == "review" }?.n ?? 0 }
        #expect(waiting() > 0)
        await library.markAllReady()
        #expect(waiting() == 0)
        await library.undo()
        #expect(waiting() > 0)
    }
}
