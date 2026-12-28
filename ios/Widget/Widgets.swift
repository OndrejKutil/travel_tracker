import SwiftUI
import WidgetKit

/// All widgets are in this one extension: a free Apple account pays for each extension with one of its App IDs.
@main
struct TravelWidgets: WidgetBundle {
    var body: some Widget {
        NextNumberWidget()
        NextMapWidget()
        NextTicketWidget()
        MyMapWidget()
        BeforeWidget()
        IdeasWidget()
        LockTripWidget()
        LockDaysWidget()
    }
}

struct Entry: TimelineEntry {
    let date: Date
    let snapshot: Snapshot?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Sample.before, snapshot: Sample.snapshot) }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        let own = Store.load()
        completion(own == nil && context.isPreview ? placeholder(in: context) : Entry(date: Date(), snapshot: own))
    }

    func getTimeline(in context: Context, completion: @escaping (WidgetKit.Timeline<Entry>) -> Void) {
        let snapshot = Store.load()
        let entries = Moment.changes(snapshot, from: Date()).map { Entry(date: $0, snapshot: snapshot) }
        completion(WidgetKit.Timeline(entries: entries, policy: .atEnd))
    }
}

private func widget<Content: View>(_ kind: String, _ name: String, _ text: String, _ families: [WidgetFamily],
                                   @ViewBuilder _ view: @escaping (Entry, WidgetFamily) -> Content) -> some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: Provider()) { entry in
        WithFamily { family in view(entry, family) }.containerBackground(Color.raise, for: .widget)
    }
    .configurationDisplayName(name)
    .description(text)
    .supportedFamilies(families)
    .contentMarginsDisabled()
}

private struct WithFamily<Content: View>: View {
    @Environment(\.widgetFamily) private var family
    @ViewBuilder let content: (WidgetFamily) -> Content
    var body: some View { content(family) }
}

struct NextNumberWidget: Widget {
    var body: some WidgetConfiguration {
        widget("next-number", "Next trip", "Days to go, and the whole day during the trip.", [.systemSmall, .systemMedium, .systemLarge]) {
            NextTripView(style: .number, snapshot: $0.snapshot, date: $0.date, family: $1)
        }
    }
}
struct NextMapWidget: Widget {
    var body: some WidgetConfiguration {
        widget("next-map", "Next trip on a map", "The way there, and the whole day during the trip.", [.systemSmall, .systemMedium]) {
            NextTripView(style: .map, snapshot: $0.snapshot, date: $0.date, family: $1)
        }
    }
}
struct NextTicketWidget: Widget {
    var body: some WidgetConfiguration {
        widget("next-ticket", "First ticket", "What takes you there, and the whole day during the trip.", [.systemSmall, .systemMedium]) {
            NextTripView(style: .ticket, snapshot: $0.snapshot, date: $0.date, family: $1)
        }
    }
}
struct MyMapWidget: Widget {
    var body: some WidgetConfiguration {
        widget("my-map", "My map", "Europe with the countries you have been to.", [.systemSmall, .systemMedium]) {
            MyMapView(snapshot: $0.snapshot, small: $1 == .systemSmall)
        }
    }
}
struct BeforeWidget: Widget {
    var body: some WidgetConfiguration {
        widget("before", "Before you go", "What is left to do. Tick it right here.", [.systemSmall, .systemMedium]) {
            BeforeView(snapshot: $0.snapshot, date: $0.date, small: $1 == .systemSmall)
        }
    }
}
struct IdeasWidget: Widget {
    var body: some WidgetConfiguration {
        widget("ideas", "Ideas for now", "Your ideas that are good this month.", [.systemSmall, .systemMedium]) {
            IdeasView(snapshot: $0.snapshot, date: $0.date, small: $1 == .systemSmall)
        }
    }
}
struct LockTripWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "lock-trip", provider: Provider()) { entry in
            LockTripView(snapshot: entry.snapshot, date: entry.date).containerBackground(.clear, for: .widget)
        }
        .configurationDisplayName("Trip")
        .description("The next trip, and what is next during it.")
        .supportedFamilies([.accessoryRectangular])
    }
}
struct LockDaysWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "lock-days", provider: Provider()) { entry in
            LockDaysView(snapshot: entry.snapshot, date: entry.date).containerBackground(.clear, for: .widget)
        }
        .configurationDisplayName("Days to go")
        .description("Days to the next trip, and the day during it.")
        .supportedFamilies([.accessoryCircular])
    }
}
