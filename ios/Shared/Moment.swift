import Foundation

/// What a widget is about at one moment. The widgets only get new data when the app is opened, but they know the
/// whole plan, so they count down, change to the day and go on to the next trip by themselves.
struct Moment {
    enum State { case past, next, later }
    struct Line: Identifiable {
        let id: Int
        let row: Snapshot.Row
        let state: State
    }

    let date: Date
    let today: String
    let now: String
    let trip: Snapshot.Trip?

    init(_ snapshot: Snapshot?, _ date: Date) {
        self.date = date
        let today = Days.key(date)
        self.today = today
        now = Days.clock(date)
        trip = snapshot?.trips.first { ($0.end ?? "9") >= today }
    }

    /// The trip is going on.
    var on: Bool { trip?.start.map { $0 <= today } ?? false }
    var daysToGo: Int? { trip?.start.map { max(0, Days.between(today, $0)) } }
    var dayNumber: Int { trip?.start.map { Days.between($0, today) + 1 } ?? 1 }
    var path: String { trip.map { "/trip/\($0.id)" } ?? "/trips" }

    /// Today, or tomorrow once everything planned for today is behind.
    var shown: (day: Snapshot.Day, tomorrow: Bool)? {
        guard let days = trip?.days, let i = days.firstIndex(where: { $0.day == today }) else { return nil }
        let over = !days[i].rows.isEmpty && lines(days[i]).allSatisfy { $0.state == .past }
        return over && i + 1 < days.count ? (days[i + 1], true) : (days[i], false)
    }

    func lines(_ day: Snapshot.Day) -> [Line] {
        let rows = day.rows
        guard day.day == today else { return rows.enumerated().map { Line(id: $0, row: $1, state: .later) } }
        // A ride goes on until it arrives. What has no time is over once something after it has started.
        let over = rows.map { row in row.at.map { (row.ride == nil ? $0 : row.until ?? $0) <= now } }
        let last = over.lastIndex { $0 == true } ?? -1
        let next = rows.indices.first { over[$0] == false || (over[$0] == nil && $0 > last) }
        return rows.enumerated().map { i, row in
            Line(id: i, row: row, state: i == next ? .next : over[i] ?? (i < last) ? .past : .later)
        }
    }
    /// From what comes next on; what is over goes first when there is room.
    func window(_ day: Snapshot.Day, _ most: Int) -> [Line] {
        let all = lines(day)
        let next = all.firstIndex { $0.state != .past } ?? 0
        let start = max(0, min(next, all.count - most))
        return Array(all.dropFirst(start).prefix(most))
    }

    /// The next thing is a ride with a time: the widgets show its ticket.
    var ride: Snapshot.Ride? {
        guard on, let shown, !shown.tomorrow, let ride = lines(shown.day).first(where: { $0.state == .next })?.row.ride, ride.at != nil else { return nil }
        return ride
    }
    /// "in 40 min", when it leaves soon.
    func soon(_ ride: Snapshot.Ride) -> String? {
        guard let at = ride.at, let leaves = Days.date(ride.day, at) else { return nil }
        let minutes = Int((leaves.timeIntervalSince(date) / 60).rounded(.up))
        return minutes <= 0 ? "on the way" : minutes <= 120 ? "in \(minutes) min" : nil
    }

    /// Every moment from now on when a widget has to look different.
    static func changes(_ snapshot: Snapshot?, from now: Date) -> [Date] {
        var dates = Set([now])
        var midnight = now
        for _ in 0..<8 {
            midnight = Days.nextMidnight(midnight)
            dates.insert(midnight)
        }
        for day in snapshot?.trips.flatMap(\.days) ?? [] {
            for row in day.rows {
                for time in [row.at, row.until].compactMap({ $0 }) { if let d = Days.date(day.day, time) { dates.insert(d) } }
                if row.ride != nil, let at = row.at, let leaves = Days.date(day.day, at) {
                    for m in stride(from: 10, through: 120, by: 10) { dates.insert(leaves.addingTimeInterval(Double(-m * 60))) }
                }
            }
        }
        return Array(dates.filter { $0 >= now && $0 <= midnight }.sorted().prefix(100))
    }
}
