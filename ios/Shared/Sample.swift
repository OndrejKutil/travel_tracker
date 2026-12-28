import Foundation

/// A made-up trip for the widget gallery and for the pictures of the test build.
enum Sample {
    static let before = Days.date("2026-12-28", "11:50")!
    static let during = Days.date("2027-04-18", "11:50")!
    static let travel = Days.date("2027-04-20", "08:32")!

    static let snapshot: Snapshot = {
        func row(_ at: String?, _ title: String, _ sub: String = "") -> Snapshot.Row { .init(at: at, until: nil, title: title, sub: sub, ride: nil) }
        let flight = Snapshot.Ride(way: "plane", from: "Vienna", to: "Naples", day: "2027-04-17", at: "06:35", arrives: "08:20", terminal: "3", seat: "12A", code: "QX4T7P")
        let train = Snapshot.Ride(way: "train", from: "Naples", to: "Salerno", day: "2027-04-20", at: "09:12", arrives: "09:52", terminal: "14", seat: "6A", code: "K7Q2MX")
        let ideas = [Snapshot.Idea(id: 21, name: "Lofoten", months: [1, 2, 12], sub: "Norway, 5 days"), .init(id: 22, name: "Tbilisi and Kazbegi", months: [1, 5, 9, 12], sub: "Georgia, 7 days")]
        let trip = Snapshot.Trip(
            id: 130, name: "Naples and Amalfi", place: "Naples", start: "2027-04-17", end: "2027-04-22", when: "17 to 22 Apr", ride: flight,
            from: [16.57, 48.11], to: [14.27, 40.85], lands: ["IT"], missing: ["2027-04-21"], done: 3, total: 9,
            todo: [.init(id: 1, title: "Travel insurance", due: "2027-04-01"), .init(id: 2, title: "Museum tickets", due: "2027-04-10"), .init(id: 3, title: "Rent a car", due: nil),
                   .init(id: 4, title: "Call the guesthouse", due: nil), .init(id: 5, title: "Buy sunscreen", due: nil), .init(id: 6, title: "Water the plants", due: nil)],
            days: [
                .init(day: "2027-04-17", bed: "Room near Via Toledo", rows: [.init(at: "06:35", until: "08:20", title: "Vienna to Naples", sub: "Arrives 08:20", ride: flight), row("19:00", "Pizza")]),
                .init(day: "2027-04-18", bed: "Room near Via Toledo", rows: [row("10:00", "Archaeological Museum", "Buy tickets ahead"), row("12:30", "Sansevero Chapel", "0.6 km away"), row("14:00", "Spanish Quarter", "Lunch, 1.0 km away"), row("17:30", "Pizza class", "With people")]),
                .init(day: "2027-04-19", bed: "Room near Via Toledo", rows: [row("09:00", "Vesuvius")]),
                .init(day: "2027-04-20", bed: "Casa Limone, Amalfi", rows: [.init(at: "09:12", until: "09:52", title: "Naples to Salerno", sub: "Arrives 09:52", ride: train), row("11:00", "Amalfi by boat", "From Salerno"), row("16:00", "Path of the Gods")]),
                .init(day: "2027-04-21", bed: nil, rows: []),
                .init(day: "2027-04-22", bed: nil, rows: []),
            ])
        return Snapshot(trips: [trip], countries: 16, last: .init(name: "Estonia", when: "Sep 2026"),
                        been: ["AT", "DE", "CZ", "SK", "PL", "HU", "SI", "HR", "IT", "FR", "ES", "PT", "GB", "DK", "EE", "LV", "JP"], want: ["NO", "GE"], ideas: ideas)
    }()
}
