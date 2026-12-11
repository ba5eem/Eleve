import XCTest

/// Release check: opens every screen with realistic data and keeps a
/// screenshot of each (scrolling to show long screens in full), so a person
/// can review layout on each device, appearance and text size the
/// `ios-release-tour` workflow runs. It also exports PDF, Word and text
/// files, which `-demoExport` copies to the app's Documents for checking.
///
/// TOUR_LANDSCAPE=1 in the test environment turns the device to landscape.
@MainActor
final class ReleaseTour: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = true
        app = XCUIApplication()
        if ProcessInfo.processInfo.environment["TOUR_LANDSCAPE"] == "1" {
            XCUIDevice.shared.orientation = .landscapeLeft
        }
    }

    private func open(_ args: [String], showing marker: String, timeout: TimeInterval = 30) -> Bool {
        app.terminate()
        app.launchArguments = args
        app.launch()
        let match = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", marker)).firstMatch
        let found = match.waitForExistence(timeout: timeout)
        XCTAssertTrue(found, "“\(marker)” didn't show for \(args)")
        return found
    }

    /// Screenshot the screen, then scroll and screenshot again until it stops moving (at most `pages`).
    private func capture(_ name: String, pages: Int = 4) {
        var last = Data()
        for page in 1...pages {
            let shot = XCUIScreen.main.screenshot()
            if shot.pngRepresentation == last { break }
            last = shot.pngRepresentation
            let attachment = XCTAttachment(screenshot: shot)
            attachment.name = String(format: "%@-%d", name, page)
            attachment.lifetime = .keepAlways
            add(attachment)
            app.swipeUp()
            Thread.sleep(forTimeInterval: 0.6)
        }
    }

    func testTourEveryScreen() {
        let screens: [(name: String, args: [String], marker: String)] = [
            ("01-home-empty", ["-resetData"], "Career library"),
            ("02-library-empty", ["-resetData", "-demo", "-demoRoute", "library"], "Start with a resume you already have"),
            ("03-import", ["-resetData", "-demo", "-demoRoute", "import"], "Paste text"),
            ("04-home-with-library", ["-resetData", "-demoSample", "-demoPrefill"], "Find my matches"),
            ("05-library-filled", ["-resetData", "-demo", "-demoSample", "-demoRoute", "library"], "3 roles"),
            ("06-job", ["-resetData", "-demo", "-demoSample"], "Check the job"),
            ("07-matches", ["-resetData", "-demo", "-demoSample", "-demoStep", "matches"], "Your matches"),
            ("08-story", ["-resetData", "-demo", "-demoSample", "-demoStep", "story"], "Build your story"),
            ("09-refine", ["-resetData", "-demo", "-demoSample", "-demoStep", "resume"], "Refine your resume"),
            ("10-review", ["-resetData", "-demo", "-demoSample", "-demoStep", "review"], "Review and export"),
            ("11-applications", ["-resetData", "-demo", "-demoSample", "-demoRoute", "applications"], "Draft"),
        ]
        for screen in screens where open(screen.args, showing: screen.marker) {
            capture(screen.name)
        }

        // Pasting a resume and the preview of what was read.
        if open(["-resetData", "-demo", "-demoRoute", "import"], showing: "Paste text") {
            app.buttons["Paste text"].firstMatch.tap()
            let field = app.textFields["Paste the full text of your resume…"]
            if field.waitForExistence(timeout: 10) {
                field.tap()
                field.typeText("José Müller\njose@example.com\n\nEXPERIENCE\nOperations Analyst, Summit Freight\nMar 2021 - Present\n- Cut month-end reporting from 3 days to 4 hours with SQL\nData Coordinator, Summit Freight\nJan 2017 - Feb 2019\n- Cleaned scheduling data across 5 depots\n\nSKILLS\nSQL, Excel, Tableau\n\nEDUCATION\nBS Business Analytics, State University, 2016")
                app.buttons["Read my resume"].firstMatch.tap()
                if app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Here's what we found")).firstMatch.waitForExistence(timeout: 15) {
                    capture("12-import-preview")
                }
            }
        }

        // Adding a role by hand: the form sheet.
        if open(["-resetData", "-demo", "-demoRoute", "library"], showing: "Add a role myself") {
            app.buttons["Add a role myself"].firstMatch.tap()
            if app.textFields["Job title, e.g. Operations Analyst"].waitForExistence(timeout: 10) {
                capture("13-role-form", pages: 2)
            }
        }

        // Each export format: the Done screen, with the file copied out for checking.
        for format in ["pdf", "docx", "txt"] {
            if open(["-resetData", "-demo", "-demoSample", "-demoStep", "review", "-demoExport", format], showing: "Ready to apply", timeout: 60) {
                let close = app.buttons["Close"].firstMatch
                if close.waitForExistence(timeout: 5) {
                    capture("14-share-\(format)", pages: 1)
                    close.tap()
                }
                capture("15-done-\(format)", pages: 2)
            }
        }
    }
}
