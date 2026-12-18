import XCTest

/// Release check: opens every screen with realistic data and keeps a
/// screenshot of each (scrolling to show long screens in full), so a person
/// can review layout on each device, appearance and text size the
/// `ios-release-tour` workflow runs.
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
        app.launchArguments = ["-classic"] + args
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
            ("01-home-empty", ["-resetData"], "Paste a job."),
            ("02-library-empty", ["-resetData", "-demo", "-demoRoute", "library"], "Start with a resume you already have"),
            ("03-import", ["-resetData", "-demo", "-demoRoute", "import"], "Paste text"),
            ("04-home-with-library", ["-resetData", "-demoSample", "-demoPrefill"], "Generate"),
            ("05-library-filled", ["-resetData", "-demo", "-demoSample", "-demoRoute", "library"], "3 roles"),
            ("06-posting", ["-resetData", "-demo", "-demoSample", "-demoStage", "posting"], "What they asked for"),
            ("07-match", ["-resetData", "-demo", "-demoSample", "-demoStage", "match"], "Never invented"),
            ("08-resume", ["-resetData", "-demo", "-demoSample", "-demoStage", "resume"], "Tap any line to change it."),
            ("09-letter", ["-resetData", "-demo", "-demoSample", "-demoStage", "letter"], "Tap a paragraph"),
            ("10-send", ["-resetData", "-demo", "-demoSample", "-demoStage", "send"], "Send it"),
            ("12-applications", ["-resetData", "-demo", "-demoSample", "-demoRoute", "applications"], "Saved"),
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
                    capture("13-import-preview")
                }
            }
        }

        // Adding a role by hand: the form sheet.
        if open(["-resetData", "-demo", "-demoRoute", "library"], showing: "Add a role myself") {
            app.buttons["Add a role myself"].firstMatch.tap()
            if app.textFields["Job title, e.g. Operations Analyst"].waitForExistence(timeout: 10) {
                capture("14-role-form", pages: 2)
            }
        }

        // Editing a line on the resume: the sheet with the other lines from that role.
        if open(["-resetData", "-demo", "-demoSample", "-demoStage", "resume"], showing: "Tap any line to change it.") {
            let add = app.buttons.matching(NSPredicate(format: "label BEGINSWITH '+ Add a line'")).firstMatch
            if add.waitForExistence(timeout: 10) {
                add.tap()
                if app.navigationBars["Add a line"].waitForExistence(timeout: 10) { capture("11-add-line", pages: 1) }
            }
        }
    }
}

/// The new design while it's being built (`-next`): a screenshot of the
/// shell in every theme, the Theme screen, the storage alert and a toast,
/// for comparing with the web at phone width. CI keeps them as an artifact.
@MainActor
final class NextTour: XCTestCase {
    private let themes = ["night-shift", "departures", "blueprint", "island-dusk", "terminal", "paper", "glacier"]

    private func shot(_ name: String, _ args: [String], marker: String, scroll: Int = 0) {
        let app = XCUIApplication()
        app.launchArguments = ["-next"] + args
        app.launch()
        let found = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", marker)).firstMatch.waitForExistence(timeout: 30)
        XCTAssertTrue(found, "“\(marker)” didn't show for \(args)")
        Thread.sleep(forTimeInterval: 0.5)
        for page in 0...scroll {
            if page > 0 {
                app.swipeUp()
                Thread.sleep(forTimeInterval: 0.6)
            }
            let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            attachment.name = page == 0 ? name : "\(name)-\(page + 1)"
            attachment.lifetime = .keepAlways
            add(attachment)
        }
        app.terminate()
    }

    func testShell() {
        for theme in themes {
            shot("shell-\(theme)", ["-nextTheme", theme, "-nextScreen", "jobs"], marker: "Opportunities")
        }
        shot("alert", ["-nextTheme", "paper", "-nextScreen", "library", "-nextAlert"], marker: "Download a backup")
    }

    func testTabsAndThemeChoice() {
        let app = XCUIApplication()
        app.launchArguments = ["-next", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Opportunities"].waitForExistence(timeout: 30))
        app.buttons["Resume"].tap()
        // "Resume" with nothing open, or the open opportunity's resume.
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label == 'Resume' OR label BEGINSWITH 'Your resume'")).firstMatch.waitForExistence(timeout: 10))
        app.buttons["settings"].tap()
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Theme'")).firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Pick how Elevé looks. Your resume and cover letter always print on white."].waitForExistence(timeout: 5))
        snap("settings-theme")
        let paper = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Paper.'")).firstMatch
        XCTAssertTrue(paper.waitForExistence(timeout: 5))
        paper.tap()
        XCTAssertTrue(paper.isSelected)
    }

    /// Paste a posting, read what Elevé found, go back, remove it and undo.
    func testOpportunity() {
        let app = XCUIApplication()
        app.launchArguments = ["-next", "-resetData", "-demoSample", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()
        let box = app.textViews["Paste a job posting"]
        XCTAssertTrue(box.waitForExistence(timeout: 30))
        app.buttons["Read posting"].tap()
        XCTAssertTrue(app.staticTexts["Paste a posting first."].waitForExistence(timeout: 5))
        box.tap()
        box.typeText("Senior Backend Engineer at Northwind Labs\n\nWhat you'll do:\n- Build and run APIs used by millions\n\nRequirements:\n- 5+ years with Node.js and PostgreSQL\n- Experience leading projects\n\nNice to have:\n- Kubernetes")
        app.buttons["Read posting"].tap()
        XCTAssertTrue(app.staticTexts["Your resume is ready"].waitForExistence(timeout: 30))
        Thread.sleep(forTimeInterval: 0.5)
        for page in 1...3 {
            let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            attachment.name = "opportunity-\(page)"
            attachment.lifetime = .keepAlways
            add(attachment)
            app.swipeUp()
            Thread.sleep(forTimeInterval: 0.6)
        }
        app.buttons["Jobs"].tap()
        XCTAssertTrue(app.staticTexts["Saved"].waitForExistence(timeout: 10))
        let list = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        list.name = "opportunities-saved"
        list.lifetime = .keepAlways
        add(list)
        let remove = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Remove '")).firstMatch
        XCTAssertTrue(remove.exists)
        remove.tap()
        XCTAssertTrue(app.buttons["Undo"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["Saved"].exists)
        app.buttons["Undo"].tap()
        XCTAssertTrue(app.staticTexts["Saved"].waitForExistence(timeout: 10))
    }

    /// The library: filters, a line's menu, marking it for review with Undo, and the data section.
    func testLibrary() {
        let app = XCUIApplication()
        app.launchArguments = ["-next", "-resetData", "-demoSample", "-nextTheme", "night-shift", "-nextScreen", "library"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Your library"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Ready'")).firstMatch.waitForExistence(timeout: 10))
        var shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "library-1"
        shot.lifetime = .keepAlways
        add(shot)
        let line = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Ready' AND NOT (label BEGINSWITH 'Ready')")).firstMatch
        XCTAssertTrue(line.waitForExistence(timeout: 10))
        line.tap()
        let review = app.buttons["Mark as: Needs review"]
        XCTAssertTrue(review.waitForExistence(timeout: 5))
        shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "library-menu"
        shot.lifetime = .keepAlways
        add(shot)
        review.tap()
        XCTAssertTrue(app.staticTexts["Marked needs review. It stays out of resumes until it's ready."].waitForExistence(timeout: 5))
        app.buttons["Undo"].tap()
        XCTAssertTrue(app.staticTexts["Change undone."].waitForExistence(timeout: 5))
        let erase = app.buttons["Erase everything"]
        for _ in 0..<12 where !erase.isHittable { app.swipeUp() }
        shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "library-data"
        shot.lifetime = .keepAlways
        add(shot)
        erase.tap()
        XCTAssertTrue(app.staticTexts["Erase everything?"].waitForExistence(timeout: 5))
        app.buttons["form-submit"].tap()
        XCTAssertTrue(app.staticTexts["Everything on this device is erased."].waitForExistence(timeout: 10))
    }

    /// Paste a posting, open the resume, scan it, move a line and undo, then the letter.
    func testResumeAndLetter() {
        let app = XCUIApplication()
        app.launchArguments = ["-next", "-resetData", "-demoSample", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()
        let box = app.textViews["Paste a job posting"]
        XCTAssertTrue(box.waitForExistence(timeout: 30))
        box.tap()
        box.typeText("Senior Backend Engineer at Northwind Labs\n\nWhat you'll do:\n- Build and run APIs used by millions\n\nRequirements:\n- 5+ years with Node.js and PostgreSQL\n- Experience leading projects\n\nNice to have:\n- Kubernetes")
        app.buttons["Read posting"].tap()
        let view = app.buttons["View your resume"]
        XCTAssertTrue(view.waitForExistence(timeout: 30))
        for _ in 0..<6 where !view.isHittable { app.swipeUp() }
        view.tap()
        XCTAssertTrue(app.staticTexts["Ready when you are"].waitForExistence(timeout: 30))
        snap("resume-1")
        app.buttons["Run ATS scan"].tap()
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Score '")).firstMatch.waitForExistence(timeout: 15))
        snap("resume-scanned")
        let line = app.buttons.matching(identifier: "doc-line").element(boundBy: 1)
        for _ in 0..<6 where !line.isHittable { app.swipeUp() }
        line.tap()
        let down = app.buttons["Move down"]
        XCTAssertTrue(down.waitForExistence(timeout: 5))
        snap("resume-menu")
        down.tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Moved to'")).firstMatch.waitForExistence(timeout: 5))
        snap("resume-moved")
        app.buttons["Undo"].tap()
        XCTAssertTrue(app.staticTexts["Change undone."].waitForExistence(timeout: 5))
        app.buttons["Letter"].tap()
        XCTAssertTrue(app.staticTexts["Ready when you are"].waitForExistence(timeout: 15))
        snap("letter-1")
        app.swipeUp()
        snap("letter-2")
    }

    /// Settings (the gear), then Sign in: set up a sign-in, reach the key step (no network), sign out and start over.
    func testSettingsAndSignIn() {
        let app = XCUIApplication()
        app.launchArguments = ["-next", "-noAutofill", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()
        let gear = app.buttons["settings"]
        XCTAssertTrue(gear.waitForExistence(timeout: 30))
        gear.tap()
        XCTAssertTrue(app.buttons["Erase everything"].waitForExistence(timeout: 5))
        snap("settings")
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Sign in'")).firstMatch.tap()
        // The Keychain outlives a reinstall: start over if an earlier run set one up.
        let startOver = app.buttons["Forgot the passphrase? Start over"]
        if startOver.waitForExistence(timeout: 3) { startOver.tap() }
        let setUp = app.buttons["Set up and sign in"]
        XCTAssertTrue(setUp.waitForExistence(timeout: 10))
        snap("sign-in-setup")
        // Return moves from field to field, so the test never taps a secure field (see typeKeys).
        let email = app.textFields["Email"]
        email.tap()
        email.typeText("owner@example.com")
        pressReturn(app)
        typeKeys("correct horse battery", in: app)
        pressReturn(app)
        typeKeys("correct horse battery", in: app)
        XCTAssertEqual(email.value as? String, "owner@example.com", "The passphrase went into the email field")
        snap("sign-in-typed")
        pressReturn(app)
        XCTAssertTrue(app.buttons["Load models"].waitForExistence(timeout: 15))
        snap("sign-in-key")
        app.buttons["Sign out"].tap()
        XCTAssertTrue(app.buttons["Sign in"].waitForExistence(timeout: 5))
        app.buttons["Forgot the passphrase? Start over"].tap()
        XCTAssertTrue(setUp.waitForExistence(timeout: 5))
    }

    private static let posting = "Senior Backend Engineer at Northwind Labs\n\nWhat you'll do:\n- Build and run APIs used by millions\n\nRequirements:\n- 5+ years with Node.js and PostgreSQL\n- Experience leading projects\n\nNice to have:\n- Kubernetes"

    /// Paste the sample posting on the Opportunities screen and wait until it's read.
    private func readPosting(_ app: XCUIApplication) {
        let box = app.textViews["Paste a job posting"]
        XCTAssertTrue(box.waitForExistence(timeout: 30))
        box.tap()
        box.typeText(Self.posting)
        app.buttons["Read posting"].tap()
        XCTAssertTrue(app.staticTexts["Your resume is ready"].waitForExistence(timeout: 30))
    }

    /// Xcode's accessibility audit on every screen: missing labels and traits
    /// fail the test; contrast, clipped text and small targets are written to
    /// an attached report to review, since some are judgement calls (a
    /// deliberately quiet caption, text that wraps rather than clips).
    func testAccessibilityAudit() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-next", "-resetData", "-demoSample", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()
        var report: [String] = []
        func audit(_ screen: String) throws {
            Thread.sleep(forTimeInterval: 0.5)
            try app.performAccessibilityAudit { issue in
                let line = "\(screen): \(issue.compactDescription). \(issue.element?.label ?? "-") (\(issue.element?.identifier ?? ""))"
                report.append(line)
                // Text on the page (an email address, a link) is read as written: "not human-readable" there isn't a missing label.
                if issue.element?.elementType == .staticText { return true }
                switch issue.auditType {
                case .sufficientElementDescription, .trait:
                    return false
                default:
                    return true
                }
            }
        }
        readPosting(app)
        try audit("opportunity")
        app.buttons["Jobs"].tap()
        XCTAssertTrue(app.staticTexts["Saved"].waitForExistence(timeout: 10))
        try audit("opportunities")
        app.buttons["Resume"].tap()
        XCTAssertTrue(app.buttons["Run ATS scan"].waitForExistence(timeout: 30))
        try audit("resume")
        app.buttons["Run ATS scan"].tap()
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Score '")).firstMatch.waitForExistence(timeout: 15))
        try audit("resume-scanned")
        app.buttons["Letter"].tap()
        XCTAssertTrue(app.staticTexts["Ready when you are"].waitForExistence(timeout: 15))
        try audit("letter")
        app.buttons["Library"].tap()
        XCTAssertTrue(app.staticTexts["Your library"].waitForExistence(timeout: 15))
        try audit("library")
        app.buttons["settings"].tap()
        XCTAssertTrue(app.buttons["Erase everything"].waitForExistence(timeout: 5))
        try audit("settings")
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Sign in'")).firstMatch.tap()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 10))
        try audit("sign-in")
        let attachment = XCTAttachment(string: report.isEmpty ? "No issues." : report.joined(separator: "\n"))
        attachment.name = "accessibility-audit"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    /// The largest text sizes: every screen at Accessibility XL and XXXL, to check nothing is cut off.
    func testDynamicType() {
        for size in ["AccessibilityXL", "AccessibilityXXXL"] {
            let category = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategory\(size)"]
            shot("type-\(size)-jobs", category + ["-resetData", "-demoSample", "-nextTheme", "paper", "-nextScreen", "jobs"], marker: "Opportunities", scroll: 1)
            shot("type-\(size)-library", category + ["-resetData", "-demoSample", "-nextTheme", "paper", "-nextScreen", "library"], marker: "Your library", scroll: 2)

            let app = XCUIApplication()
            app.launchArguments = ["-next"] + category + ["-resetData", "-demoSample", "-nextTheme", "paper", "-nextScreen", "jobs"]
            app.launch()
            readPosting(app)
            snap("type-\(size)-opportunity")
            app.buttons["Resume"].tap()
            XCTAssertTrue(app.buttons["Run ATS scan"].waitForExistence(timeout: 30))
            snap("type-\(size)-resume")
            app.swipeUp()
            snap("type-\(size)-resume-2")
            app.buttons["settings"].tap()
            XCTAssertTrue(app.buttons["Erase everything"].waitForExistence(timeout: 5))
            snap("type-\(size)-settings")
            app.terminate()
        }
    }

    /// What you paste stays after the app is closed, and Erase everything in Settings clears it.
    func testKeepsWorkAndErases() {
        let app = XCUIApplication()
        app.launchArguments = ["-next", "-resetData", "-demoSample", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()
        readPosting(app)
        app.terminate()
        // Relaunch without -resetData: the opportunity and the library are still there.
        app.launchArguments = ["-next", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Saved"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Northwind'")).firstMatch.exists)
        app.buttons["settings"].tap()
        app.buttons["Erase everything"].tap()
        XCTAssertTrue(app.staticTexts["Erase everything?"].waitForExistence(timeout: 5))
        snap("settings-erase")
        app.buttons["form-submit"].tap()
        XCTAssertTrue(app.staticTexts["Everything on this device is erased."].waitForExistence(timeout: 10))
        XCTAssertFalse(app.staticTexts["Saved"].exists)
        app.buttons["Library"].tap()
        XCTAssertTrue(app.staticTexts["Your library"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Ready'")).firstMatch.exists)
    }

    /// Type lowercase letters and spaces by tapping the keyboard's keys, into whichever field has
    /// the keyboard. On a real phone XCUITest can't see that a SwiftUI SecureField has the keyboard
    /// (the focus is on a text view inside it), so `typeText` refuses, and tapping the field didn't
    /// reliably move the keyboard to it; the app's Return-to-next-field moves it instead.
    private func typeKeys(_ text: String, in app: XCUIApplication) {
        declineStrongPassword(app)
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 5), "No keyboard")
        Thread.sleep(forTimeInterval: 0.5)
        for ch in text {
            keyboard.keys[ch == " " ? "space" : String(ch)].tap()
        }
    }

    /// If iOS still offers a strong password (Password AutoFill on a real phone), choose our own.
    private func declineStrongPassword(_ app: XCUIApplication) {
        let own = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'Choose My Own Password'")).firstMatch
        let more = app.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] 'Other Options'")).firstMatch
        if more.waitForExistence(timeout: 2) {
            more.tap()
        }
        if own.waitForExistence(timeout: 2) {
            own.tap()
        }
    }

    private func pressReturn(_ app: XCUIApplication) {
        let key = app.keyboards.buttons["Return"]
        XCTAssertTrue(key.waitForExistence(timeout: 5), "No Return key")
        key.tap()
    }

    private func snap(_ name: String) {
        Thread.sleep(forTimeInterval: 0.5)
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
