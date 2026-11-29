import Foundation
import XCTest
@testable import ThresholdWatchCore

/// Watch features added for phone parity: pause, typical-recipe drinks, check-ins, weekly totals.
final class WatchFeatureTests: XCTestCase {
    // Fri 27 Nov 2026, 20:00 in New York (UTC-5).
    private let t0: EpochMs = 1_795_827_600_000
    private let noGoals = SessionGoalSnapshot(maxStandardDrinksPerSession: nil, paceGoalMinutesBetweenDrinks: nil)

    private func beer(_ sessionId: String, at: EpochMs) throws -> DrinkEvent {
        let r = SessionLogic.makeDrink(sessionId: sessionId, beverageId: nil, name: "Beer", category: .beer, serving: VolumeInput(value: 12, unit: .flOzUS), fraction: 1, abvPercent: 5, standardDrinkGrams: 14, now: at, tzOffsetMin: -300, deviceId: "watch-1")
        guard case .success(let d) = r else { throw XCTSkip("drink failed") }
        return d
    }

    func testLocalDateKeysMatchThePhone() {
        // Expected values computed with localDateKey in packages/core/src/time.ts.
        XCTAssertEqual(LocalDate.key(1_795_827_600_000, tzOffsetMin: -300), "2026-11-27")
        XCTAssertEqual(LocalDate.key(1_795_851_000_000, tzOffsetMin: -300), "2026-11-28")
        XCTAssertEqual(LocalDate.key(1_795_851_000_000, tzOffsetMin: -300, dayBoundaryHour: 4), "2026-11-27")
        XCTAssertEqual(LocalDate.key(1_798_759_800_000, tzOffsetMin: 60), "2027-01-01")
        XCTAssertEqual(LocalDate.key(1_798_759_800_000, tzOffsetMin: -480), "2026-12-31")
        XCTAssertEqual(LocalDate.daysBetween("2026-11-23", "2026-11-29"), 6)
        XCTAssertEqual(LocalDate.daysBetween("2026-02-27", "2026-03-02"), 3)
        XCTAssertEqual(LocalDate.daysBetween("2026-03-02", "2026-02-27"), -3)
        XCTAssertNil(LocalDate.daysBetween("nope", "2026-02-27"))
    }

    func testPauseAndResume() throws {
        let s = SessionLogic.start(now: t0, tzOffsetMin: -300, deviceId: "watch-1", goals: noGoals)
        let paused = try XCTUnwrap(SessionLogic.pause(s, now: t0 + 60_000, deviceId: "watch-1"))
        XCTAssertEqual(paused.status, .paused)
        XCTAssertEqual(paused.pauses.count, 1)
        XCTAssertNil(paused.pauses[0].endedAt)
        XCTAssertEqual(paused.revision, s.revision + 1)
        XCTAssertNil(SessionLogic.pause(paused, now: t0 + 120_000, deviceId: "watch-1"))
        let resumed = SessionLogic.resumeIfPaused(paused, now: t0 + 180_000, deviceId: "watch-1")
        XCTAssertEqual(resumed.status, .active)
        XCTAssertEqual(resumed.pauses[0].endedAt, t0 + 180_000)
        let ended = try XCTUnwrap(SessionLogic.end(resumed, now: t0 + 240_000, deviceId: "watch-1"))
        XCTAssertNil(SessionLogic.pause(ended, now: t0 + 300_000, deviceId: "watch-1"))
    }

    func testTypicalRecipeDrinksAreEstimatesLikeOnThePhone() throws {
        let r = SessionLogic.makeDrink(sessionId: IDs.new(), beverageId: "template:cocktail_margarita", name: "Margarita", category: .cocktail, serving: VolumeInput(value: 6, unit: .flOzUS), fraction: 1, abvPercent: 20, standardDrinkGrams: 14, now: t0, tzOffsetMin: -300, deviceId: "watch-1", typicalRecipe: true)
        guard case .success(let d) = r else { return XCTFail("drink failed") }
        XCTAssertEqual(d.confirmation, .estimated)
        XCTAssertEqual(d.uncertainty.note, AlcoholMath.typicalRecipeNote)
        XCTAssertTrue(d.uncertainty.abvKnown)
        XCTAssertTrue(d.countsTowardConsumption)
        let plain = try beer(IDs.new(), at: t0)
        XCTAssertEqual(plain.confirmation, .userConfirmed)
        XCTAssertNil(plain.uncertainty.note)
    }

    func testCheckinEncodesEveryKeyAndClampsScores() throws {
        let sessionId = IDs.new()
        let c = SessionLogic.makeCheckin(sessionId: sessionId, overallSeverity: 14, sleepQuality: -2, now: 1_795_851_000_000, tzOffsetMin: -300, dayBoundaryHour: 4)
        XCTAssertEqual(c.overallSeverity, 10)
        XCTAssertEqual(c.sleepQuality, 0)
        XCTAssertEqual(c.localDate, "2026-11-27")
        XCTAssertEqual(c.sessionId, sessionId)
        XCTAssertNil(SessionLogic.makeCheckin(sessionId: "not-a-uuid", overallSeverity: nil, sleepQuality: nil, now: t0, tzOffsetMin: 0, dayBoundaryHour: 0).sessionId)

        let dict = try WatchProtocol.encodeRecords(.init(sessions: [], drinks: [], checkins: [c]), messageId: "m-12345678", sentAt: 1)
        let json = try XCTUnwrap(dict["json"] as? String)
        let obj = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any])
        let encoded = try XCTUnwrap((obj["checkins"] as? [[String: Any]])?.first)
        for key in ["headache", "fatigue", "nausea", "dizziness", "mentalClarity", "functionalImpairment", "ateBeforeDrinking", "hydrationReported", "deletedAt"] {
            XCTAssertTrue(encoded[key] is NSNull, "\(key) should be an explicit null")
        }
        XCTAssertEqual(encoded["revision"] as? Int, 1)
        XCTAssertEqual(encoded["overallSeverity"] as? Int, 10)
    }

    func testContextDecodesNewOptionalFields() throws {
        let ctx = """
        {"generatedAt":1,"phoneDeviceId":"p","activeSession":null,"drinks":[],"goals":{"maxStandardDrinksPerSession":null,"paceGoalMinutesBetweenDrinks":null},
         "prefs":{"standardDrinkGrams":14,"label":"standard drink","labelPlural":"standard drinks","notificationFrequency":"standard","quietMode":false,"unitSystem":"us_customary","automaticDetectionEnabled":false},
         "beverages":[],
         "menu":[{"id":"template:cocktail_margarita","name":"Margarita","category":"cocktail","servingValue":6,"servingUnit":"fl_oz_us","abvPercent":20,"typicalRecipe":true,"abvVaries":true}],
         "week":{"from":"2026-11-23","to":"2026-11-29","dayBoundaryHour":0,"countedSessionIds":["a"],"standardDrinks":2.5,"drinkingDays":["2026-11-24"],"unknownStrength":0,"maxStandardDrinksPerWeek":7,"alcoholFreeDaysPerWeek":null},
         "emergency":{"number":"911","name":"United States","notes":"Police, fire, ambulance","signs":["Seizures"],"actions":["Do not leave the person alone."]},
         "checkinPrompt":null}
        """
        let decoded = try WatchProtocol.decodeContext(["v": 1, "json": ctx])
        XCTAssertEqual(decoded.menu?.first?.typicalRecipe, true)
        XCTAssertEqual(decoded.week?.maxStandardDrinksPerWeek, 7)
        XCTAssertNil(decoded.week?.alcoholFreeDaysPerWeek)
        XCTAssertEqual(decoded.emergency?.number, "911")
        XCTAssertNil(decoded.checkinPrompt)
    }

    func testWeekAddsOnlyDrinksThePhoneHasNotCounted() throws {
        let counted = IDs.new()
        let fresh = IDs.new()
        let week = WatchProtocol.Week(from: "2026-11-23", to: "2026-11-29", dayBoundaryHour: 0, countedSessionIds: [counted], standardDrinks: 2, drinkingDays: ["2026-11-24"], unknownStrength: 0, maxStandardDrinksPerWeek: 7, alcoholFreeDaysPerWeek: 3)
        let alreadyCounted = try beer(counted, at: t0)
        let tonight = try beer(fresh, at: t0)
        var deleted = try beer(fresh, at: t0)
        deleted.deletedAt = t0 + 1
        let s = try XCTUnwrap(WeekMath.summarize(week: week, localDrinks: [alreadyCounted, tonight, deleted], now: t0, tzOffsetMin: -300))
        XCTAssertEqual(s.standardDrinks, 2 + (tonight.standardDrinks ?? 0), accuracy: 1e-9)
        XCTAssertEqual(s.elapsedDays, 5) // Monday to Friday
        XCTAssertEqual(s.drinkingDays, 2) // Tuesday (phone) and Friday (watch)
        XCTAssertEqual(s.alcoholFreeDays, 3)

        // A summary from last week is not shown as this week's.
        XCTAssertNil(WeekMath.summarize(week: week, localDrinks: [], now: t0 + 4 * 86_400_000, tzOffsetMin: -300))
    }
}
