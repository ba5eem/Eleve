import XCTest

/// The app's journeys, with screenshots of every screen (in every theme) for
/// comparing with the web. Run them in Xcode, on a phone or a simulator.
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
        if startOver.waitForExistence(timeout: 3) { removeSignIn(app, startOver) }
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
        removeSignIn(app, app.buttons["Forgot the passphrase? Start over"])
        XCTAssertTrue(setUp.waitForExistence(timeout: 5))
    }

    /// Starting over asks first.
    private func removeSignIn(_ app: XCUIApplication, _ button: XCUIElement) {
        button.tap()
        XCTAssertTrue(app.staticTexts["Remove your sign-in and API key?"].waitForExistence(timeout: 5))
        app.buttons["form-submit"].tap()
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
        app.terminate()
        // Straight to the resume: the opportunity that was open is still open.
        app.launchArguments = ["-next", "-nextTheme", "night-shift", "-nextScreen", "resume"]
        app.launch()
        XCTAssertTrue(app.buttons.matching(identifier: "doc-line").firstMatch.waitForExistence(timeout: 30), "The resume didn't come back after a relaunch")
        app.buttons["Jobs"].tap()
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
