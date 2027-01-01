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

    /// Lines starting NOTE are shown in the run's log, so a failure can be understood without the pictures.
    func note(_ words: String) { let f = DateFormatter(); f.dateFormat = "HH:mm:ss"; print("NOTE \(f.string(from: Date())) \(words)") }

    func testAppAndReminder() {
        continueAfterFailure = true
        let app = XCUIApplication(), phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        app.launch(); note("opened")
        let allow = phone.buttons["Allow"]
        XCTAssertTrue(allow.waitForExistence(timeout: 60), "asked to allow reminders")
        if allow.exists { allow.tap() }
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 30), "the app shows its screens")
        XCTAssertTrue(has(app, "kcal").waitForExistence(timeout: 40), "Home shows")
        sleep(6); picture("1-home")
        app.open(URL(string: "com.nutivili.app://signin?error=access_denied")!)
        // The message is only up for a few seconds, so seeing it is noted; being back in the app is what must hold.
        note("sign-in message seen: \(has(app, "sign").waitForExistence(timeout: 30))")
        XCTAssertTrue(has(app, "kcal").waitForExistence(timeout: 40), "coming back from sign-in lands in the app")
        picture("2-signin-back")
        sleep(5)
        XCUIDevice.shared.press(.home); sleep(2); app.terminate()
        XCTAssertEqual(app.state, .notRunning, "the app is fully closed")
        note("closed")
        let alert = has(phone, "Time to log your lunch")
        var came = alert.waitForExistence(timeout: 480); note(came ? "reminder seen" : "no banner seen")
        if !came { // A banner is only up for a few seconds: look in Notification Centre too.
            phone.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0)).press(forDuration: 0.1, thenDragTo: phone.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.8)))
            came = alert.waitForExistence(timeout: 15); note(came ? "found in Notification Centre" : "not in Notification Centre: \(phone.staticTexts.allElementsBoundByIndex.prefix(25).map { $0.label }.joined(separator: " | "))")
        }
        XCTAssertTrue(came, "the reminder arrives with the app closed")
        picture("3-reminder")
        // The banner leaves by itself after a few seconds, and tapping one that has just gone fails the test, not the app:
        // tap where it is shown, and if that didn't open the app, open it from Notification Centre.
        phone.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.09)).tap()
        if !app.wait(for: .runningForeground, timeout: 12) {
            note("banner had gone: opening it from Notification Centre")
            XCUIDevice.shared.press(.home); sleep(2)
            phone.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0)).press(forDuration: 0.1, thenDragTo: phone.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.8)))
            sleep(3); picture("3b-notification-centre")
            let kept = has(phone, "Time to log your lunch")
            if kept.waitForExistence(timeout: 15) { kept.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
        }
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30), "tapping it opens the app")
        sleep(8); picture("4-from-reminder")
        note("screen: \(app.staticTexts.allElementsBoundByIndex.prefix(20).map { $0.label }.joined(separator: " | "))")
        let words = "Search any food"
        let box = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ OR placeholderValue == %@", words, words)).firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 20), "on Add food")
    }
}
