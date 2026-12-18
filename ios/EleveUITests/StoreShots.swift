import XCTest

/// App Store screenshots of the new design, with the fictional sample profile
/// and the default theme (Night Shift). Run it only for a release, on two
/// simulators: an iPhone with a 6.9" display (iPhone 17 Pro Max) and a 13"
/// iPad (iPad Pro 13-inch). Before running, set the status bar to 9:41:
///
///     xcrun simctl status_bar booted override --time 9:41 --batteryLevel 100 --cellularBars 4
///
/// The screenshots are the test's attachments (Report navigator, the test,
/// then each attachment), named in App Store order. The iOS checks skip it.
@MainActor
final class StoreShots: XCTestCase {
    /// A role that suits the sample profile (Alex Rivera, a full-stack engineer), so the
    /// screenshots show matches rather than gaps.
    private static let posting = """
    Senior Full-Stack Engineer
    Harborline

    What you'll do:
    - Build and ship features across our React front end and Node.js services
    - Design REST APIs and PostgreSQL schemas for new products
    - Mentor engineers and lead projects from plan to launch

    Requirements:
    - 5+ years of professional experience with JavaScript and TypeScript
    - Strong experience with React and Node.js
    - Solid PostgreSQL and SQL skills
    - CI/CD pipelines (GitHub Actions preferred)
    - Experience mentoring engineers

    Nice to have:
    - Docker and Kubernetes
    - Testing with Jest and Playwright
    """

    func testStoreScreenshots() {
        let app = XCUIApplication()
        app.launchArguments = ["-resetData", "-demoSample", "-nextTheme", "night-shift", "-nextScreen", "jobs"]
        app.launch()

        let box = app.textViews["Paste a job posting"]
        XCTAssertTrue(box.waitForExistence(timeout: 30))
        box.tap()
        box.typeText(Self.posting)
        app.buttons["Read posting"].tap()
        XCTAssertTrue(app.staticTexts["Your resume is ready"].waitForExistence(timeout: 30))
        shot("1-opportunity")

        let view = app.buttons["View your resume"]
        for _ in 0..<6 where !view.isHittable { app.swipeUp() }
        view.tap()
        XCTAssertTrue(app.buttons["Run ATS scan"].waitForExistence(timeout: 30))
        app.buttons["Run ATS scan"].tap()
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Score '")).firstMatch.waitForExistence(timeout: 15))
        // Nothing changed since the scan, so the card lists what to look at (it once said "changed").
        XCTAssertFalse(app.staticTexts["You've made changes since this scan"].exists, "A fresh scan reads as stale")
        shot("2-resume")

        app.buttons["Letter"].tap()
        XCTAssertTrue(app.staticTexts["Ready when you are"].waitForExistence(timeout: 15))
        shot("3-letter")

        app.buttons["Library"].tap()
        XCTAssertTrue(app.staticTexts["Your library"].waitForExistence(timeout: 15))
        shot("4-library")

        app.buttons["Jobs"].tap()
        XCTAssertTrue(app.staticTexts["Saved"].waitForExistence(timeout: 15))
        shot("5-opportunities")

        app.buttons["settings"].tap()
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Theme'")).firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Pick how Elevé looks. Your resume and cover letter always print on white."].waitForExistence(timeout: 5))
        shot("6-themes")
    }

    private func shot(_ name: String) {
        Thread.sleep(forTimeInterval: 1)
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
