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
        app.launchArguments = args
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

    /// Paste a posting, go through every step, export, and mark it applied.
    func testCompletingAndExportingMarksTheApplication() {
        launch("-resetData", "-demoSample", "-demoPrefill")
        let start = app.buttons["Find my matches"]
        XCTAssertTrue(start.waitForExistence(timeout: 15))
        expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: start)
        waitForExpectations(timeout: 10)
        start.tap()

        expectText("Check the job")
        tap("Looks right, continue")
        expectText("Your matches")
        tap("Continue")
        expectText("Build your story")
        tap("Build my resume now")
        expectText("Refine your resume")

        // Summary, Experience, Skills, … then on to Review.
        for _ in 0..<6 {
            let next = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Next: '")).firstMatch
            if next.waitForExistence(timeout: 3) { next.tap() } else { break }
        }
        tap("Review my resume")
        expectText("Review and export")

        tap("Text")
        tap("Export Text")
        expectText("Ready to apply")
        // The share sheet opens by itself after exporting; on a busy CI
        // machine it can take well over 5 seconds to slide up.
        let close = app.buttons["Close"].firstMatch
        if close.waitForExistence(timeout: 20) {
            close.tap()
            XCTAssertTrue(close.waitForNonExistence(timeout: 10), "The share sheet didn't close")
        }
        tap("I applied")
        XCTAssertTrue(app.buttons["Marked as applied ✓"].waitForExistence(timeout: 10))

        tap("Back to home")
        tap("Applications")
        XCTAssertTrue(app.buttons["Status: Applied"].waitForExistence(timeout: 10))
    }

    /// No career information yet: add a role from the Matches step and come back.
    func testFirstTimeUserEntersExperienceMidFlow() {
        launch("-resetData", "-demoPrefill")
        let start = app.buttons["Find my matches"]
        XCTAssertTrue(start.waitForExistence(timeout: 15))
        expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: start)
        waitForExpectations(timeout: 10)
        start.tap()
        tap("Looks right, continue")
        tap("Enter it myself")

        tap("Add a role myself")
        let title = app.textFields["Job title, e.g. Operations Analyst"]
        XCTAssertTrue(title.waitForExistence(timeout: 10))
        title.tap()
        title.typeText("Platform Engineer")
        let company = app.textFields["Company, e.g. Summit Freight"]
        company.tap()
        company.typeText("Harbor Labs")
        let bullets = app.textFields["Reduced month-end reporting time from 3 days to 4 hours"]
        bullets.tap()
        bullets.typeText("Moved 40 services to Kubernetes with Terraform, cutting deploy time by 60%")
        // The form's own Add: on iPad the library's Add buttons stay on screen behind the sheet.
        let add = app.navigationBars["Add a role"].buttons["Add"]
        XCTAssertTrue(add.waitForExistence(timeout: 10), "No Add button on the form")
        add.tap()
        expectText("Platform Engineer, Harbor Labs")

        app.navigationBars.buttons.firstMatch.tap()
        expectText("Your matches")
        XCTAssertFalse(app.buttons["Enter it myself"].exists, "Matches should use the new role")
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

    /// Leave in the middle, open the app again, and pick up at the same step.
    func testLeavingMidwayAndResumingLater() {
        launch("-resetData", "-demoSample", "-demoPrefill")
        let start = app.buttons["Find my matches"]
        XCTAssertTrue(start.waitForExistence(timeout: 15))
        expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: start)
        waitForExpectations(timeout: 10)
        start.tap()
        tap("Looks right, continue")
        expectText("Your matches")

        // A cold relaunch on a busy CI machine can take a while.
        app.terminate()
        launch()
        expectText("PICK UP WHERE YOU LEFT OFF", timeout: 45)
        let resume = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Step 2 of 5'")).firstMatch
        XCTAssertTrue(resume.waitForExistence(timeout: 20), "No resume card for step 2")
        reveal(resume)
        resume.tap()
        expectText("Your matches")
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

    /// Every control on every step, and on the library and applications, has a name.
    func testEveryControlHasAName() {
        let screens: [(String, [String])] = [
            ("Check the job", ["-demo", "-demoSample"]),
            ("Your matches", ["-demo", "-demoSample", "-demoStep", "matches"]),
            ("Build your story", ["-demo", "-demoSample", "-demoStep", "story"]),
            ("Refine your resume", ["-demo", "-demoSample", "-demoStep", "resume"]),
            ("Review and export", ["-demo", "-demoSample", "-demoStep", "review"]),
            ("Contact details", ["-demo", "-demoSample", "-demoRoute", "library"]),
            ("Draft", ["-demo", "-demoSample", "-demoRoute", "applications"]),
        ]
        for (marker, args) in screens {
            app.launchArguments = ["-resetData"] + args
            app.launch()
            expectText(marker)
            for button in app.buttons.allElementsBoundByIndex where button.exists && button.isHittable {
                XCTAssertFalse(button.label.trimmingCharacters(in: .whitespaces).isEmpty, "A button on “\(marker)” has no name: \(button.debugDescription)")
            }
            app.terminate()
        }
    }
}
