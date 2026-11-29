import Foundation

/// Durable on-watch state. Written atomically to Application Support with file protection
/// "complete until first user authentication" so logging keeps working while the watch is
/// locked on the wrist, and nothing is lost if the app is terminated or the watch restarts.
struct WatchState: Codable, Equatable {
    var deviceId: String
    var session: DrinkingSession?
    var drinks: [DrinkEvent]
    /// Records not yet confirmed as transferred to the phone.
    var outbox: [OutboxItem]
    var lastContext: WatchProtocol.Context?
    var lastContextReceivedAt: EpochMs?
    var interventions: [WatchIntervention]
    /// Nights checked in on the watch, so the prompt hides before the phone confirms.
    var completedCheckinSessionIds: [String] = []

    static func fresh() -> WatchState {
        WatchState(deviceId: "watch-" + IDs.new(), session: nil, drinks: [], outbox: [], lastContext: nil, lastContextReceivedAt: nil, interventions: [])
    }
}

extension WatchState {
    enum CodingKeys: String, CodingKey {
        case deviceId, session, drinks, outbox, lastContext, lastContextReceivedAt, interventions, completedCheckinSessionIds
    }

    /// Fields added after the first release decode as empty, so an update never discards the
    /// saved session, drinks or unsent records.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        deviceId = try c.decode(String.self, forKey: .deviceId)
        session = try c.decodeIfPresent(DrinkingSession.self, forKey: .session)
        drinks = try c.decode([DrinkEvent].self, forKey: .drinks)
        outbox = try c.decode([OutboxItem].self, forKey: .outbox)
        // A context from an incompatible phone build is dropped rather than failing the load.
        lastContext = try? c.decodeIfPresent(WatchProtocol.Context.self, forKey: .lastContext)
        lastContextReceivedAt = try c.decodeIfPresent(EpochMs.self, forKey: .lastContextReceivedAt)
        interventions = try c.decodeIfPresent([WatchIntervention].self, forKey: .interventions) ?? []
        completedCheckinSessionIds = try c.decodeIfPresent([String].self, forKey: .completedCheckinSessionIds) ?? []
    }
}

struct OutboxItem: Codable, Equatable, Identifiable {
    var id: String
    var sessions: [DrinkingSession]
    var drinks: [DrinkEvent]
    var checkins: [RecoveryCheckin] = []
    var createdAt: EpochMs
    var attempts: Int
}

extension OutboxItem {
    enum CodingKeys: String, CodingKey { case id, sessions, drinks, checkins, createdAt, attempts }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        sessions = try c.decode([DrinkingSession].self, forKey: .sessions)
        drinks = try c.decode([DrinkEvent].self, forKey: .drinks)
        checkins = try c.decodeIfPresent([RecoveryCheckin].self, forKey: .checkins) ?? []
        createdAt = try c.decode(EpochMs.self, forKey: .createdAt)
        attempts = try c.decode(Int.self, forKey: .attempts)
    }
}

final class WatchStore {
    private let url: URL
    private let queue = DispatchQueue(label: "threshold.watch.store")

    init(filename: String = "watch-state.json") {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        url = dir.appendingPathComponent(filename)
    }

    func load() -> WatchState {
        queue.sync {
            guard let data = try? Data(contentsOf: url), let s = try? JSONDecoder().decode(WatchState.self, from: data) else {
                return WatchState.fresh()
            }
            return s
        }
    }

    func save(_ state: WatchState) {
        queue.sync {
            guard let data = try? JSONEncoder().encode(state) else { return }
            try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
    }

    func wipe() {
        queue.sync { try? FileManager.default.removeItem(at: url) }
    }
}
