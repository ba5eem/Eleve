import XCTest

/// The web app's journeys (tests/e2e/journeys.test.mjs) that apply to the
/// phone, driven through the real screens. Each test starts from nothing
/// (`-resetData`); `-demoSample` fills the library with the fictional sample
/// profile and `-demoPrefill` pastes the sample posting on Home.
@MainActor
final class JourneyTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        app = XCUIApplication()
    }

    private func launch(_ args: String...) {
        app.launchArguments = ["-classic"] + args
        app.launch()
    }

    private func tap(_ label: String, file: StaticString = #filePath, line: UInt = #line) {
        let button = app.buttons[label].firstMatch
        XCTAssertTrue(button.waitForExistence(timeout: 10), "No button “\(label)”", file: file, line: line)
        reveal(button)
        button.tap()
    }

    /// Scroll until the element can be tapped: at the largest text sizes
    /// buttons sit below the fold or under the bottom action bar. `isHittable`
    /// alone isn't enough: an element partly under the bar counts as hittable,
    /// and the tap lands on the bar's button instead.
    private func reveal(_ element: XCUIElement) {
        let bar = app.otherElements["BottomAction"].firstMatch
        for _ in 0..<40 {
            let window = app.windows.firstMatch.frame
            // A snapshot, not `exists` then `frame`: the bar can go away
            // between the two calls, and reading a gone element's frame fails.
            let barFrame = (try? bar.snapshot())?.frame
            let bottom = barFrame?.minY ?? window.maxY
            let mid = element.frame.midY
            // A button in the bar itself is always on screen.
            if let barFrame, barFrame.contains(CGPoint(x: element.frame.midX, y: mid)) { return }
            if element.isHittable && mid < bottom - 8 { return }
            // Far away (the library is many screens long at the largest
            // sizes): a quick flick. Close by: slow drags along the right
            // edge, with no momentum to overshoot, that start beside the
            // page's fields rather than inside a text editor.
            if element.frame.minY > window.maxY + window.height {
                app.swipeUp()
                continue
            }
            let edge = app.windows.firstMatch
            let upper = edge.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.3))
            let lower = edge.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.6))
            lower.press(forDuration: 0.05, thenDragTo: upper)
        }
    }

    private func expectText(_ text: String, timeout: TimeInterval = 10, file: StaticString = #filePath, line: UInt = #line) {
        let match = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
        XCTAssertTrue(match.waitForExistence(timeout: timeout), "Nothing shows “\(text)”", file: file, line: line)
    }

    /// Tap the button above the keyboard that puts it away, if the keyboard is up.
    private func hideKeyboard() {
        let hide = app.buttons["HideKeyboard"].firstMatch
        guard hide.waitForExistence(timeout: 3) else { return }
        hide.tap()
        _ = hide.waitForNonExistence(timeout: 5)
    }

    /// Wait for Generate on Home and tap it.
    private func generate(file: StaticString = #filePath, line: UInt = #line) {
        let go = app.buttons["Generate"].firstMatch
        XCTAssertTrue(go.waitForExistence(timeout: 15), "No Generate button", file: file, line: line)
        reveal(go)
        go.tap()
    }

    /// Paste a posting, generate the packet in one step, send it, and save it as applied.
    func testGeneratingAndSendingSavesTheApplication() {
        launch("-resetData", "-demoSample", "-demoPrefill")
        generate()
        expectText("Fit for this job", timeout: 20)
        expectText("Senior Full-Stack Engineer")

        tap("Copy letter")
        expectText("Save this application?")
        tap("Save as applied")
        expectText("frozen as it left", timeout: 15)
        XCTAssertTrue(app.buttons["Status: Applied"].waitForExistence(timeout: 10))

        tap("New job")
        tap("Applications")
        XCTAssertTrue(app.buttons["Status: Applied"].waitForExistence(timeout: 10))
    }

    /// Edit on the document: hide a role, see the fit explain itself, and undo.
    func testEditingTheResumeExplainsTheChangeAndUndoes() {
        launch("-resetData", "-demoSample", "-demoPrefill")
        generate()
        expectText("Fit for this job", timeout: 20)

        // The sample library's lines are all on the resume, so hide a role instead.
        let hide = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Hide '")).firstMatch
        XCTAssertTrue(hide.waitForExistence(timeout: 10), "No way to hide a role")
        reveal(hide)
        hide.tap()

        let undo = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Undo: Hid'")).firstMatch
        XCTAssertTrue(undo.waitForExistence(timeout: 10), "Undo doesn't name the edit")
        expectText("Show ")
        reveal(undo)
        undo.tap()
        expectText("Undid: Hid")
    }

    /// When the resume is done, Send shows the ATS scan's score, and tapping it shows the checks.
    func testSendShowsTheATSScan() {
        launch("-resetData", "-demo", "-demoSample", "-demoStage", "send")
        let summary = app.buttons["ScanSummary"].firstMatch
        XCTAssertTrue(summary.waitForExistence(timeout: 20), "Send shows no ATS scan")
        XCTAssertTrue(summary.label.hasPrefix("ATS scan "), summary.label)
        reveal(summary)
        summary.tap()
        XCTAssertTrue(app.descendants(matching: .any)["ScanScore"].firstMatch.waitForExistence(timeout: 10))
        expectText("Keyword match with the job posting")
    }

    /// The keyboard has a button that puts it away.
    func testKeyboardCanBeHidden() {
        launch("-resetData", "-demoSample")
        let posting = app.textViews["Posting"].firstMatch
        XCTAssertTrue(posting.waitForExistence(timeout: 10))
        posting.tap()
        // The bar above the keyboard shows even when the simulator uses the Mac's keyboard.
        let hide = app.buttons["HideKeyboard"].firstMatch
        XCTAssertTrue(hide.waitForExistence(timeout: 5), "No button to hide the keyboard")
        hide.tap()
        XCTAssertTrue(hide.waitForNonExistence(timeout: 5), "Typing didn't end")
        XCTAssertFalse(app.keyboards.firstMatch.exists, "The keyboard stayed up")
    }

    /// No career information yet: Generate asks for experience first, and the posting waits.
    func testFirstTimeUserAddsExperienceBeforeGenerating() {
        launch("-resetData", "-demoPrefill")
        generate()
        expectText("Add your experience first")
        tap("Add by hand")

        tap("Add a role myself")
        let title = app.textFields["Job title, e.g. Operations Analyst"]
        XCTAssertTrue(title.waitForExistence(timeout: 10))
        title.tap()
        title.typeText("Platform Engineer")
        let company = app.textFields["Company, e.g. Summit Freight"]
        company.tap()
        company.typeText("Harbor Labs")
        // Put the keyboard away first: the bar above it can cover the
        // achievements field, and the tap would land on the bar instead.
        hideKeyboard()
        let bullets = app.textFields["Reduced month-end reporting time from 3 days to 4 hours"]
        XCTAssertTrue(bullets.waitForExistence(timeout: 10), "No achievements field")
        bullets.tap()
        bullets.typeText("Moved 40 services to Kubernetes with Terraform, cutting deploy time by 60%")
        // The form's own Add: on iPad the library's Add buttons stay on screen behind the sheet.
        let add = app.navigationBars["Add a role"].buttons["Add"]
        XCTAssertTrue(add.waitForExistence(timeout: 10), "No Add button on the form")
        add.tap()
        expectText("Platform Engineer, Harbor Labs")

        app.navigationBars.buttons.firstMatch.tap()
        generate()
        expectText("Fit for this job", timeout: 20)
        expectText("Platform Engineer")
    }

    /// Paste an existing resume, check what was found, and add it to the library.
    func testFirstTimeUserImportsAResume() {
        launch("-resetData")
        tap("Career library")
        tap("Import my resume")
        tap("Paste text")
        let field = app.textFields["Paste the full text of your resume…"]
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.tap()
        field.typeText("""
        Sam Lee
        sam.lee@example.com

        EXPERIENCE
        Operations Analyst, Summit Freight
        Mar 2021 - Present
        - Reduced month-end reporting time from 3 days to 4 hours by automating reports in SQL
        - Built a shipment dashboard used by 40 managers every day

        SKILLS
        SQL, Excel, Tableau, Python

        EDUCATION
        BS Business Analytics, State University, 2020
        """)
        tap("Read my resume")
        expectText("Here's what we found")
        expectText("Operations Analyst")
        tap("Add to my career library")

        let ok = app.alerts.buttons["OK"]
        XCTAssertTrue(ok.waitForExistence(timeout: 10))
        ok.tap()
        expectText("Summit Freight")
    }

    /// Save a packet for later, open the app again, and find it frozen as it was saved.
    func testSavedPacketIsThereAfterRelaunch() {
        launch("-resetData", "-demoSample", "-demoPrefill")
        generate()
        expectText("Fit for this job", timeout: 20)
        tap("Copy resume")
        tap("Save, not sent yet")
        expectText("frozen as it left", timeout: 15)

        // A cold relaunch on a busy CI machine can take a while.
        app.terminate()
        launch()
        let saved = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Senior Full-Stack Engineer' AND label CONTAINS 'Saved'")).firstMatch
        XCTAssertTrue(saved.waitForExistence(timeout: 45), "The saved packet isn't on Home")
        reveal(saved)
        saved.tap()
        expectText("frozen as it left")
    }

    /// A new install has no sample data; Start fresh asks first, then erases everything.
    func testStartsEmptyAndStartFreshErasesEverything() {
        launch("-resetData")
        tap("Career library")
        expectText("Start with a resume you already have")
        XCTAssertFalse(app.staticTexts["Alex Rivera"].exists)
        app.terminate()

        launch("-resetData", "-demo", "-demoSample", "-demoRoute", "library")
        expectText("3 roles")
        let erase = app.buttons["Erase everything…"]
        reveal(erase)
        XCTAssertTrue(erase.isHittable, "Can't reach Erase everything")
        erase.tap()

        // Backing out keeps everything.
        let confirm = app.alerts.buttons["Erase everything"]
        XCTAssertTrue(confirm.waitForExistence(timeout: 10), "No confirmation")
        let cancel = app.alerts.buttons["Cancel"]
        cancel.tap()
        XCTAssertTrue(confirm.waitForNonExistence(timeout: 5), "The confirmation didn't close")
        expectText("3 roles")

        erase.tap()
        XCTAssertTrue(confirm.waitForExistence(timeout: 10), "No confirmation the second time")
        confirm.tap()
        let ok = app.alerts.buttons["OK"]
        XCTAssertTrue(ok.waitForExistence(timeout: 10), "No “starting fresh” message")
        ok.tap()
        expectText("Start with a resume you already have")

        app.terminate()
        launch()
        let library = app.buttons["Career library"].firstMatch
        XCTAssertTrue(library.waitForExistence(timeout: 45), "Home didn't load after relaunch")
        library.tap()
        expectText("Start with a resume you already have")
    }

    /// Every control on Home, every packet stage, the library and applications has a name.
    func testEveryControlHasAName() {
        let screens: [(String, [String])] = [
            ("Paste a job.", ["-demoSample"]),
            ("What they asked for", ["-demo", "-demoSample", "-demoStage", "posting"]),
            ("Never invented", ["-demo", "-demoSample", "-demoStage", "match"]),
            ("Tap any line to change it.", ["-demo", "-demoSample", "-demoStage", "resume"]),
            ("Cover letter", ["-demo", "-demoSample", "-demoStage", "letter"]),
            ("Send it", ["-demo", "-demoSample", "-demoStage", "send"]),
            ("Contact details", ["-demo", "-demoSample", "-demoRoute", "library"]),
            ("Saved", ["-demo", "-demoSample", "-demoRoute", "applications"]),
        ]
        for (marker, args) in screens {
            app.launchArguments = ["-classic", "-resetData"] + args
            app.launch()
            expectText(marker)
            for button in app.buttons.allElementsBoundByIndex where button.exists && button.isHittable {
                XCTAssertFalse(button.label.trimmingCharacters(in: .whitespaces).isEmpty, "A button on “\(marker)” has no name: \(button.debugDescription)")
            }
            app.terminate()
        }
    }
}
