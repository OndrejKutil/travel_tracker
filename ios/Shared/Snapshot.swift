import Foundation

/// What the widgets show. The page writes it (`snapshot()` in frontend/src/lib/phone.ts) whenever something changes;
/// keep the two in step. Times are texts like "09:12", days like "2027-04-18": both mean the clock where the phone is.
struct Snapshot: Codable {
    struct Ride: Codable {
        let way: String
        let from: String
        let to: String
        let day: String
        let at: String?
        let arrives: String?
        let terminal: String
        let seat: String
        let code: String
    }
    struct Row: Codable {
        let at: String?
        let until: String?
        let title: String
        let sub: String
        let ride: Ride?
    }
    struct Day: Codable {
        let day: String
        let bed: String?
        let rows: [Row]
    }
    struct Todo: Codable, Identifiable {
        let id: Int
        let title: String
        let due: String?
    }
    struct Trip: Codable {
        let id: Int
        let name: String
        let place: String
        /// Missing when only the month is known.
        let start: String?
        let end: String?
        let when: String
        let ride: Ride?
        /// Longitude, latitude.
        let from: [Double]?
        let to: [Double]?
        let lands: [String]
        let missing: [String]
        let done: Int
        let total: Int
        let todo: [Todo]
        let days: [Day]
    }
    struct Last: Codable {
        let name: String
        let when: String
    }
    struct Idea: Codable {
        let id: Int
        let name: String
        let months: [Int]
        let sub: String
    }

    /// The one going on or the next one first.
    let trips: [Trip]
    let countries: Int
    let last: Last?
    let been: [String]
    let want: [String]
    let ideas: [Idea]
}

/// Shared by the app and the widgets through their App Group.
enum Store {
    private static let snapshotKey = "snapshot"
    private static let ticksKey = "ticks"

    static func load() -> Snapshot? {
        guard let data = AppGroup.defaults?.data(forKey: snapshotKey) else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }

    /// nil when nobody is signed in.
    static func save(_ data: Data?) throws {
        guard let data else {
            AppGroup.defaults?.removeObject(forKey: snapshotKey)
            AppGroup.defaults?.removeObject(forKey: ticksKey)
            return
        }
        _ = try JSONDecoder().decode(Snapshot.self, from: data)
        AppGroup.defaults?.set(data, forKey: snapshotKey)
    }

    /// Ticked in a widget and not taken over by the page yet.
    static var ticks: [String: Bool] {
        get { AppGroup.defaults?.dictionary(forKey: ticksKey) as? [String: Bool] ?? [:] }
        set { AppGroup.defaults?.set(newValue, forKey: ticksKey) }
    }
}

/// Addresses like com.ondrejkutil.travel://open/trip/12 open that page in the app.
enum Link {
    static let scheme = "com.ondrejkutil.travel"

    static func to(_ path: String) -> URL { URL(string: "\(scheme)://open\(path)")! }

    static func path(of url: URL) -> String? {
        guard url.scheme?.lowercased() == scheme, url.host == "open" else { return nil }
        return url.path.isEmpty ? "/" : url.path
    }
}
