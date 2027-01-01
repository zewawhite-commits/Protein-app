import XCTest

/// Opens the real iPhone app in Apple's simulator: allows reminders, looks at a few screens, closes it, and waits for the reminder.
final class AppUITests: XCTestCase {
    func picture(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name; a.lifetime = .keepAlways; add(a)
    }
    func has(_ app: XCUIApplication, _ words: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", words)).firstMatch
    }

    func testAppAndReminder() {
        continueAfterFailure = true
        let app = XCUIApplication(), phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        app.launch()
        let allow = phone.buttons["Allow"]
        XCTAssertTrue(allow.waitForExistence(timeout: 60), "asked to allow reminders")
        if allow.exists { allow.tap() }
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 30), "the app shows its screens")
        XCTAssertTrue(has(app, "kcal").waitForExistence(timeout: 40), "Home shows")
        sleep(6); picture("1-home")
        app.open(URL(string: "com.nutivili.app://signin?error=access_denied")!)
        XCTAssertTrue(has(app, "sign").waitForExistence(timeout: 15), "coming back from sign-in lands in the app")
        picture("2-signin-back")
        sleep(5)
        XCUIDevice.shared.press(.home); sleep(2); app.terminate()
        XCTAssertEqual(app.state, .notRunning, "the app is fully closed")
        let note = has(phone, "Time to log your lunch")
        XCTAssertTrue(note.waitForExistence(timeout: 300), "the reminder arrives with the app closed")
        picture("3-reminder")
        if note.exists { note.tap() }
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30), "tapping it opens the app")
        sleep(8); picture("4-from-reminder")
        XCTAssertTrue(has(app, "Search").waitForExistence(timeout: 20), "on Add food")
    }
}
