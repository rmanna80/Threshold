import Foundation

/// Phone ⇄ watch protocol v1 (see apps/mobile/services/watch/protocol.ts). WatchConnectivity
/// dictionaries may only contain property-list types, so structured data is a JSON string.
public enum WatchProtocol {
    public static let version = 1

    public struct Beverage: Codable, Hashable, Identifiable, Sendable {
        public var id: String
        public var name: String
        public var category: String
        public var servingValue: Double
        public var servingUnit: String
        /// For typical-recipe cocktails this is the recipe's effective ABV, computed by the phone.
        public var abvPercent: Double?
        /// Logged as an estimate from a typical recipe (absent from older phone builds).
        public var typicalRecipe: Bool? = nil
        /// Strength differs widely by product (absent from older phone builds).
        public var abvVaries: Bool? = nil
    }

    /// This week's totals as the phone knows them. Drinks from `countedSessionIds` are already
    /// included; the watch adds drinks from any other session it holds (see `WeekMath`).
    public struct Week: Codable, Equatable, Sendable {
        public var from: String
        public var to: String
        public var dayBoundaryHour: Int
        public var countedSessionIds: [String]
        public var standardDrinks: Double
        public var drinkingDays: [String]
        public var unknownStrength: Int
        public var maxStandardDrinksPerWeek: Double?
        public var alcoholFreeDaysPerWeek: Int?
    }

    public struct Emergency: Codable, Equatable, Sendable {
        public var number: String
        public var name: String
        public var notes: String
        public var signs: [String]
        public var actions: [String]
    }

    /// The last ended night still waiting for a morning check-in (the phone shows it for 48 h).
    public struct CheckinPrompt: Codable, Equatable, Sendable {
        public var sessionId: String
        public var endedAt: EpochMs
    }

    public struct Prefs: Codable, Equatable, Sendable {
        public var standardDrinkGrams: Double
        public var label: String
        public var labelPlural: String
        public var notificationFrequency: NotificationFrequency
        public var quietMode: Bool
        public var unitSystem: String
        public var automaticDetectionEnabled: Bool
        /// Present only in research builds when the participant enabled recording.
        public var researchRecording: Bool?
        /// Pseudonymous study code (research builds only).
        public var participantId: String?
        /// "left" or "right" (research builds only).
        public var dominantHand: String?

        public static let fallback = Prefs(standardDrinkGrams: 14, label: "standard drink", labelPlural: "standard drinks", notificationFrequency: .standard, quietMode: false, unitSystem: "us_customary", automaticDetectionEnabled: false, researchRecording: nil, participantId: nil, dominantHand: nil)
    }

    public struct Context: Codable, Equatable, Sendable {
        public var generatedAt: EpochMs
        public var phoneDeviceId: String
        public var activeSession: DrinkingSession?
        public var drinks: [DrinkEvent]
        public var goals: SessionGoalSnapshot
        public var prefs: Prefs
        public var beverages: [Beverage]
        // Added after the first release; optional so older phone builds still decode.
        public var menu: [Beverage]?
        public var week: Week?
        public var emergency: Emergency?
        public var checkinPrompt: CheckinPrompt?
    }

    public struct Records: Codable, Sendable {
        public var sessions: [DrinkingSession]
        public var drinks: [DrinkEvent]
        public var checkins: [RecoveryCheckin]
        public init(sessions: [DrinkingSession], drinks: [DrinkEvent], checkins: [RecoveryCheckin] = []) {
            self.sessions = sessions
            self.drinks = drinks
            self.checkins = checkins
        }
    }

    public enum DecodeError: Error, Equatable { case missingJSON, unsupportedVersion(Int), invalid }

    public static func decodeContext(_ dict: [String: Any]) throws -> Context {
        let v = (dict["v"] as? Int) ?? (dict["v"] as? NSNumber)?.intValue ?? -1
        guard v == version else { throw DecodeError.unsupportedVersion(v) }
        guard let json = dict["json"] as? String, let data = json.data(using: .utf8) else { throw DecodeError.missingJSON }
        do { return try JSONDecoder().decode(Context.self, from: data) } catch { throw DecodeError.invalid }
    }

    public static func encodeRecords(_ records: Records, messageId: String, sentAt: EpochMs) throws -> [String: Any] {
        let data = try JSONEncoder().encode(records)
        guard let json = String(data: data, encoding: .utf8) else { throw DecodeError.invalid }
        return ["v": version, "id": messageId, "type": "records", "sentAt": sentAt, "json": json]
    }

    public static func requestContext(messageId: String) -> [String: Any] {
        ["v": version, "id": messageId, "type": "request_context"]
    }
}

/// Deterministic last-writer-wins shared with phone and server.
public enum Conflict {
    public static func isNewer(revision: Int, updatedAt: EpochMs, deviceId: String, than other: (revision: Int, updatedAt: EpochMs, deviceId: String)) -> Bool {
        if revision != other.revision { return revision > other.revision }
        if updatedAt != other.updatedAt { return updatedAt > other.updatedAt }
        return deviceId > other.deviceId
    }

    public static func merge(local: DrinkingSession?, remote: DrinkingSession) -> DrinkingSession {
        guard let l = local else { return remote }
        return isNewer(revision: remote.revision, updatedAt: remote.updatedAt, deviceId: remote.deviceId, than: (l.revision, l.updatedAt, l.deviceId)) ? remote : l
    }

    public static func merge(local: [DrinkEvent], remote: [DrinkEvent]) -> [DrinkEvent] {
        var byId = Dictionary(local.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        for r in remote {
            if let l = byId[r.id] {
                if isNewer(revision: r.revision, updatedAt: r.updatedAt, deviceId: r.deviceId, than: (l.revision, l.updatedAt, l.deviceId)) { byId[r.id] = r }
            } else {
                byId[r.id] = r
            }
        }
        return byId.values.sorted { $0.consumedAt < $1.consumedAt }
    }
}
