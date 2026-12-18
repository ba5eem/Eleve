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
    private static let posting = """
    Senior Operations Analyst
    Northwind Labs

    About the role
    Northwind Labs moves freight for 2,000 retailers. You'll own the reporting our operations teams run on every day.

    What you'll do:
    - Build and run the weekly operations reports for five regional depots
    - Find the causes of late deliveries and work with depot managers to fix them
    - Automate manual spreadsheets with SQL and scheduled jobs

    Requirements:
    - 4+ years in operations or data analysis
    - Strong SQL and Excel
    - Experience presenting findings to managers

    Nice to have:
    - Tableau or another BI tool
    - Logistics or supply chain experience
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
