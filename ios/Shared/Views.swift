import SwiftUI
import WidgetKit

/// The widgets, as chosen on the design canvas. Also shown by the gallery of the test build.

struct Mini: View {
    let icon: String, text: String
    var color = Color.ink
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: icon).font(.system(size: 14)).frame(width: 18).foregroundStyle((color == .bad ? Color.bad : Color.muted).paint())
            Text(text).fig(14, .medium, color).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

struct Note: View {
    let title: String, text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: "map").font(.system(size: 20)).foregroundStyle(Color.sky)
            Spacer(minLength: 0)
            Text(title).fig(17, .bold)
            Text(text).fig(13, .medium, .muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(16)
    }
}

// MARK: - Next trip

enum NextStyle { case number, map, ticket }

/// Before the trip in the chosen style, during it the day, and the ticket when a ride is next.
struct NextTripView: View {
    let style: NextStyle
    let snapshot: Snapshot?
    let date: Date
    let family: WidgetFamily

    var body: some View {
        let m = Moment(snapshot, date)
        Group {
            if snapshot == nil { Note(title: "Your next trip", text: "Open Travel to fill this in.") }
            else if let trip = m.trip {
                if m.on {
                    if let ride = m.ride { RideView(m: m, ride: ride, family: family) } else { DayPlanView(m: m, trip: trip, family: family) }
                } else {
                    switch style {
                    case .number: NumberView(m: m, trip: trip, family: family)
                    case .map: TripMapView(m: m, trip: trip, small: family == .systemSmall)
                    case .ticket: FirstTicketView(m: m, trip: trip, small: family == .systemSmall)
                    }
                }
            } else { Note(title: "No trip planned", text: "Press to add one.") }
        }
        .widgetURL(Link.to(m.trip == nil ? (snapshot == nil ? "/" : "/new") : m.path))
    }
}

private func days(_ n: Int) -> String { n == 1 ? "day" : "days" }

struct NumberView: View {
    let m: Moment, trip: Snapshot.Trip, family: WidgetFamily

    private var count: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(trip.name).fig(14, .semibold).lineLimit(2)
            Spacer(minLength: 4)
            if let n = m.daysToGo {
                Text("\(n)").fig(60, .bold).lineLimit(1).minimumScaleFactor(0.5).frame(height: 56)
                Text("\(days(n)) to go").fig(14).padding(.top, 4)
                Text(family == .systemSmall ? Days.short(trip.start!) : trip.when).fig(13, .medium, .muted).padding(.top, 2)
            } else {
                Text(trip.when).fig(30, .bold).minimumScaleFactor(0.5)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
    @ViewBuilder private var facts: some View {
        VStack(alignment: .leading, spacing: 13) {
            if let ride = trip.ride { Mini(icon: symbol(ride.way), text: "\(Days.brief(ride.day).prefix(3)) \(ride.at ?? ""), \(ride.from)") }
            if let bed = noBed(trip) { Mini(icon: "bed.double.fill", text: bed, color: .bad) }
            if trip.total > 0 { Mini(icon: "checklist", text: "\(trip.done) of \(trip.total) things done") }
        }
        .frame(maxHeight: .infinity)
    }
    private var plain: Bool { trip.ride == nil && trip.missing.isEmpty && trip.total == 0 }

    var body: some View {
        if family == .systemSmall || (family == .systemMedium && plain) { count.padding(16) } else {
            VStack(spacing: 16) {
                HStack(spacing: 20) {
                    count.frame(width: 126)
                    Rectangle().fill(Color.line.paint()).frame(width: 1)
                    facts.frame(maxWidth: .infinity, alignment: .leading)
                }
                .frame(maxHeight: family == .systemLarge ? 138 : .infinity)
                if family == .systemLarge {
                    Rectangle().fill(Color.line.paint()).frame(height: 1)
                    BeforeList(trip: trip, most: 5, dates: true)
                }
            }
            .padding(16)
        }
    }
}

func noBed(_ trip: Snapshot.Trip) -> String? {
    trip.missing.isEmpty ? nil : trip.missing.count == 1 ? "No bed on \(Days.brief(trip.missing[0]))" : "No bed on \(trip.missing.count) nights"
}

struct TripMapView: View {
    private var fade: LinearGradient {
        let faint = Color.black.opacity(mode == .accented ? 0.25 : 1)
        return small ? LinearGradient(stops: [.init(color: faint, location: 0.2), .init(color: .black, location: 0.4), .init(color: .black, location: 0.62), .init(color: faint, location: 0.8)], startPoint: .top, endPoint: .bottom)
            : LinearGradient(stops: [.init(color: faint, location: 0.4), .init(color: .black, location: 0.62)], startPoint: .leading, endPoint: .trailing)
    }

    @Environment(\.widgetRenderingMode) private var mode
    let m: Moment, trip: Snapshot.Trip, small: Bool

    var body: some View {
        ZStack(alignment: .leading) {
            GeometryReader { box in
                if let look = WorldMap.look(from: trip.from, to: trip.to, size: box.size, right: small ? 0 : 120) {
                    WorldMap(look: look, color: { tone(trip.lands.contains($0) ? .want : .dim, mode, trip.lands.contains($0)) }, from: trip.from, to: trip.to)
                }
            }
            .mask(fade)
            VStack(alignment: .leading, spacing: 4) {
                Text(small ? trip.place : trip.name).fig(16, .bold).lineLimit(2)
                if !small { Text(trip.when).fig(13) }
                Spacer(minLength: 0)
                if let n = m.daysToGo {
                    if small { Text("\(n) \(days(n))").fig(15, .semibold) } else {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text("\(n)").fig(44, .bold)
                            Text(days(n)).fig(15, .semibold)
                        }
                    }
                } else if small { Text(trip.when).fig(15, .semibold) }
            }
            // Dark, to read the text on the map. On a clear home screen it would glow; the map is fainter there instead.
            .shadow(color: mode == .accented ? .clear : .raise, radius: 3)
            .shadow(color: mode == .accented ? .clear : .raise, radius: 3)
            .frame(maxWidth: small ? .infinity : 150, maxHeight: .infinity, alignment: .leading)
            .padding(16)
        }
    }
}

/// With a tinted home screen only how strong a colour is remains.
func tone(_ color: Color, _ mode: WidgetRenderingMode, _ strong: Bool) -> Color {
    mode == .accented ? .white.opacity(strong ? 0.6 : 0.18) : color
}

struct FirstTicketView: View {
    let m: Moment, trip: Snapshot.Trip, small: Bool

    private var away: String {
        guard let n = m.daysToGo else { return trip.when }
        return n == 1 ? "tomorrow" : "in \(n) days"
    }

    var body: some View {
        Group {
            if small {
                VStack(alignment: .leading, spacing: 2) {
                    Image(systemName: symbol(trip.ride?.way ?? "")).font(.system(size: 20)).foregroundStyle(Color.sky)
                    Spacer(minLength: 0)
                    Text(trip.place).fig(22, .bold).lineLimit(2).minimumScaleFactor(0.7)
                    Text([(trip.ride?.day ?? trip.start).map(Days.short), trip.ride?.at].compactMap { $0 }.joined(separator: ", ")).fig(13, .medium, .muted).lineLimit(1).minimumScaleFactor(0.8)
                    Text(away).fig(15, .semibold, .sky).padding(.top, 8)
                }
            } else {
                VStack(spacing: 0) {
                    HStack { Text(trip.name).fig(14, .semibold).lineLimit(1); Spacer(); Text(away).fig(14, .semibold, .sky) }
                    Spacer(minLength: 0)
                    if let ride = trip.ride {
                        HStack(spacing: 12) {
                            stop(ride.from, ride.at, .leading)
                            HStack(spacing: 8) { Dots(); Image(systemName: symbol(ride.way)).font(.system(size: 18)).foregroundStyle(Color.sky); Dots() }.frame(minWidth: 60)
                            stop(ride.to, ride.arrives, .trailing)
                        }
                    } else {
                        Text(trip.place).fig(28, .bold).frame(maxWidth: .infinity, alignment: .leading)
                    }
                    Spacer(minLength: 0)
                    Rectangle().fill(Color.line.paint()).frame(height: 1).padding(.bottom, 10)
                    HStack {
                        Text((trip.ride?.day ?? trip.start).map(Days.short) ?? trip.when).fig(13, .medium, .muted)
                        Spacer()
                        if let a = trip.start, let b = trip.end, a < b { let n = Days.between(a, b); Text("\(n) \(n == 1 ? "night" : "nights")").fig(13, .medium, .muted) }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(16)
    }
    private func stop(_ name: String, _ time: String?, _ side: HorizontalAlignment) -> some View {
        VStack(alignment: side, spacing: 2) {
            Text(name).fig(20, .bold).lineLimit(2).minimumScaleFactor(0.6).multilineTextAlignment(side == .leading ? .leading : .trailing)
            Text(time ?? " ").fig(15)
        }
    }
}

struct Dots: View {
    var body: some View {
        GeometryReader { box in
            Path { p in p.move(to: CGPoint(x: 0, y: 1)); p.addLine(to: CGPoint(x: box.size.width, y: 1)) }
                .stroke(Color.edge.paint(), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [1, 5]))
        }
        .frame(height: 2)
    }
}

// MARK: - During the trip

struct Heading: View {
    let left: String, right: String
    var body: some View {
        HStack { Text(left).fig(14, .semibold).lineLimit(1); Spacer(); Text(right).fig(13, .medium, .muted).lineLimit(1) }
    }
}

struct DayPlanView: View {
    let m: Moment, trip: Snapshot.Trip, family: WidgetFamily

    var body: some View {
        let shown = m.shown
        let most = family == .systemSmall ? 2 : family == .systemMedium ? 3 : 5
        let lines = shown.map { m.window($0.day, most) } ?? []
        VStack(alignment: .leading, spacing: 0) {
            if family == .systemSmall {
                Text(shown?.tomorrow == true ? "Tomorrow" : Days.short(m.today)).fig(13, .semibold)
            } else {
                Heading(left: shown?.tomorrow == true ? "Tomorrow, \(Days.long(shown!.day.day))" : Days.long(m.today),
                        right: "Day \(m.dayNumber + (shown?.tomorrow == true ? 1 : 0)) of \(trip.days.count)")
            }
            if lines.isEmpty {
                Spacer(minLength: 0)
                Text("Nothing planned").fig(family == .systemSmall ? 17 : 20, .bold)
                Text("A free day").fig(13, .medium, .muted)
                Spacer(minLength: 0)
            } else if family == .systemSmall {
                ForEach(lines) { line in
                    Spacer(minLength: 0)
                    Text(line.row.at ?? "Any time").fig(13, .semibold, line.state == .next ? .wish : .muted)
                    Text(line.row.title).fig(15, .semibold).lineLimit(2)
                }
                if lines.count == 1 { Spacer(minLength: 0) }
            } else {
                Timeline(lines: lines, subs: family == .systemLarge).padding(.top, family == .systemLarge ? 14 : 8)
            }
            if family == .systemLarge, let bed = shown?.day.bed {
                Rectangle().fill(Color.line.paint()).frame(height: 1).padding(.vertical, 12)
                Mini(icon: "bed.double.fill", text: "\(shown!.tomorrow ? "Tomorrow night" : "Tonight"): \(bed)", color: .muted)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(family == .systemLarge ? 18 : 16)
    }
}

private struct Timeline: View {
    let lines: [Moment.Line], subs: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(lines) { line in
                let past = line.state == .past, next = line.state == .next
                HStack(spacing: 12) {
                    Circle().fill((next ? Color.wish : past ? .edge : .raise).paint()).overlay(Circle().strokeBorder((next ? Color.wish : .edge).paint(), lineWidth: 2)).frame(width: 12, height: 12)
                    Text(line.row.at ?? "").fig(14, .semibold, past ? .muted : next ? .wish : .ink).monospacedDigit().frame(width: 44, alignment: .leading)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(line.row.title).fig(15, .semibold, past ? .muted : .ink).lineLimit(1)
                        if subs, !line.row.sub.isEmpty { Text(line.row.sub).fig(12, .medium, .muted).lineLimit(1) }
                    }
                }
                .frame(maxHeight: .infinity)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: subs ? CGFloat(lines.count) * 56 : .infinity, alignment: .leading)
        .background(alignment: .leading) {
            if lines.count > 1 { Rectangle().fill(Color.edge.paint()).frame(width: 2).padding(.leading, 5).padding(.vertical, 22) }
        }
        .frame(maxHeight: .infinity, alignment: .top)
    }
}

private func gate(_ ride: Snapshot.Ride) -> String { ride.way == "train" ? "Platform" : "Terminal" }

struct RideView: View {
    let m: Moment, ride: Snapshot.Ride, family: WidgetFamily

    private var facts: [(String, String)] {
        [(gate(ride), ride.terminal), ("Seat", ride.seat), ("Code", ride.code)].filter { !$0.1.isEmpty }
    }
    private var details: some View {
        HStack(alignment: .top, spacing: 24) {
            ForEach(facts, id: \.0) { name, value in
                VStack(alignment: .leading, spacing: 1) {
                    Text(name).fig(12, .medium, .muted)
                    // Hidden while the phone is locked.
                    Text(value).fig(17, .bold).lineLimit(1).minimumScaleFactor(0.6).privacySensitive(name == "Code")
                }
            }
        }
    }
    private var times: String { "Leaves \(ride.at!)\(ride.arrives.map { ", arrives \($0)" } ?? "")" }

    var body: some View {
        Group {
            switch family {
            case .systemSmall:
                VStack(alignment: .leading, spacing: 2) {
                    Image(systemName: symbol(ride.way)).font(.system(size: 20)).foregroundStyle(Color.sky)
                    Spacer(minLength: 0)
                    Text(ride.at!).fig(34, .bold)
                    Text("to \(ride.to)").fig(16, .semibold).lineLimit(2).minimumScaleFactor(0.8)
                    Text(m.soon(ride) ?? ride.terminal).fig(13, .medium, .muted).lineLimit(1)
                }
            case .systemMedium:
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 8) {
                        Image(systemName: symbol(ride.way)).font(.system(size: 14))
                        Text(["Next", m.soon(ride)].compactMap { $0 }.joined(separator: ", ")).font(.fig(13))
                    }
                    .foregroundStyle(Color.muted.paint())
                    Spacer(minLength: 0)
                    Text("\(ride.from) to \(ride.to)").fig(19, .bold).lineLimit(1).minimumScaleFactor(0.6)
                    Text(times).fig(14, .medium, .muted).padding(.top, 3)
                    Spacer(minLength: 0)
                    if !facts.isEmpty {
                        Rectangle().fill(Color.line.paint()).frame(height: 1).padding(.bottom, 8)
                        details
                    }
                }
            default:
                VStack(alignment: .leading, spacing: 0) {
                    Heading(left: Days.long(m.today), right: "Day \(m.dayNumber) of \(m.trip!.days.count)")
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 8) {
                            Image(systemName: symbol(ride.way)).font(.system(size: 14)).foregroundStyle(Color.sky)
                            Text("\(ride.from) to \(ride.to)").fig(14, .semibold).lineLimit(1).minimumScaleFactor(0.7)
                        }
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(ride.at!).fig(34, .bold)
                            Text(m.soon(ride) ?? ride.arrives.map { "arrives \($0)" } ?? "").fig(14)
                        }
                        if !facts.isEmpty { details.fixedSize(horizontal: false, vertical: true) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background(Color.tint.paint(), in: RoundedRectangle(cornerRadius: 16))
                    .padding(.top, 14)
                    let rest = m.shown.map { Array(m.lines($0.day).filter { $0.state == .later }.prefix(3)) } ?? []
                    if rest.isEmpty { Spacer(minLength: 0) } else { Timeline(lines: rest, subs: false).padding(.top, 10) }
                    if let bed = m.shown?.day.bed {
                        Rectangle().fill(Color.line.paint()).frame(height: 1).padding(.vertical, 12)
                        Mini(icon: "bed.double.fill", text: "Tonight: \(bed)", color: .muted)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(family == .systemLarge ? 18 : 16)
    }
}

// MARK: - My map

struct MyMapView: View {
    @Environment(\.widgetRenderingMode) private var mode
    let snapshot: Snapshot?
    let small: Bool

    private func map(_ scale: Double) -> some View {
        WorldMap(look: .init(scale: scale, lon: 10, lat: 51.5), color: { id in
            let been = snapshot?.been.contains(id) == true
            return tone(been ? .been : snapshot?.want.contains(id) == true ? .want : .dim, mode, been)
        })
    }
    private var word: String { snapshot?.countries == 1 ? "country" : "countries" }

    var body: some View {
        Group {
            if let snapshot {
                if small {
                    VStack(spacing: 0) {
                        map(3.6)
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text("\(snapshot.countries)").fig(28, .bold)
                            Text(word).fig(14, .semibold)
                            Spacer(minLength: 0)
                        }
                        .padding(EdgeInsets(top: 4, leading: 16, bottom: 10, trailing: 12))
                    }
                } else {
                    HStack(spacing: 0) {
                        VStack(alignment: .leading, spacing: 0) {
                            Text("\(snapshot.countries)").fig(52, .bold)
                            Text(word).fig(14, .semibold)
                            Spacer(minLength: 0)
                            if let last = snapshot.last {
                                Text("Last: \(last.name)").fig(13, .medium, .muted).lineLimit(2)
                                Text(last.when).fig(13, .medium, .muted)
                            }
                        }
                        .frame(width: 104, alignment: .leading)
                        .padding(.leading, 16)
                        .padding(.vertical, 14)
                        map(4.7)
                    }
                }
            } else { Note(title: "Your map", text: "Open Travel to fill this in.") }
        }
        .widgetURL(Link.to("/"))
    }
}

// MARK: - Before you go

struct BeforeList: View {
    let trip: Snapshot.Trip
    let most: Int
    let dates: Bool

    var body: some View {
        let ticks = Store.ticks
        let beds = trip.missing.isEmpty ? 0 : 1
        VStack(alignment: .leading, spacing: 0) {
            if beds == 1 {
                SwiftUI.Link(destination: Link.to("/trip/\(trip.id)/bookings")) {
                    row(on: false, title: trip.missing.count == 1 ? "Bed for \(Days.brief(trip.missing[0]))" : "Bed for \(trip.missing.count) nights", due: "missing", color: .bad)
                }
            }
            ForEach(trip.todo.prefix(most - beds)) { x in
                let on = ticks[String(x.id)] ?? false
                Button(intent: TickIntent(item: x.id, done: !on)) {
                    row(on: on, title: x.title, due: x.due.map { "by \(Days.dayMonth($0))" }, color: x.due.map { $0 < Days.key(Date()) } == true ? .bad : .muted)
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxHeight: .infinity, alignment: .top)
    }
    private func row(on: Bool, title: String, due: String?, color: Color) -> some View {
        HStack(spacing: 10) {
            RoundedRectangle(cornerRadius: 7).fill((on ? Color.sky : .clear).paint(on ? 0.3 : 0))
                .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder((on ? Color.sky : .edge).paint(), lineWidth: 2))
                .overlay { if on { Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(Color.onSky) } }
                .frame(width: 22, height: 22)
            Text(title).fig(15, .medium, on ? .muted : .ink).strikethrough(on).lineLimit(1)
            Spacer(minLength: 0)
            if dates, let due, !on { Text(due).fig(13, .medium, color).layoutPriority(1) }
        }
        .frame(maxHeight: 44)
        .contentShape(Rectangle())
    }
}

struct BeforeView: View {
    let snapshot: Snapshot?
    let date: Date
    let small: Bool

    var body: some View {
        let m = Moment(snapshot, date)
        Group {
            if let trip = m.trip {
                let ticked = trip.todo.filter { Store.ticks[String($0.id)] == true }.count
                let left = trip.total - trip.done - ticked + (trip.missing.isEmpty ? 0 : 1)
                VStack(alignment: .leading, spacing: 0) {
                    if small { Text("Before you go").fig(13, .medium, .muted) } else { Heading(left: "Before \(trip.name)", right: "\(left) left") }
                    if trip.todo.isEmpty && trip.missing.isEmpty {
                        Spacer(minLength: 0)
                        Text(trip.total > 0 ? "All done" : "Nothing to do yet").fig(20, .bold)
                        Text(trip.total > 0 ? "You can go." : "Press to start a list.").fig(13, .medium, .muted)
                        Spacer(minLength: 0)
                    } else {
                        BeforeList(trip: trip, most: 3, dates: !small).padding(.top, 10)
                        let more = trip.total - trip.done + (trip.missing.isEmpty ? 0 : 1) - 3
                        if small, more > 0 { Text("\(more) more").fig(13, .medium, .muted).padding(.top, 4) }
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .padding(16)
            } else { Note(title: "Before you go", text: snapshot == nil ? "Open Travel to fill this in." : "No trip planned.") }
        }
        .widgetURL(Link.to(m.trip == nil ? "/trips" : "\(m.path)/lists"))
    }
}

// MARK: - Ideas

struct IdeasView: View {
    let snapshot: Snapshot?
    let date: Date
    let small: Bool

    var body: some View {
        let month = Days.monthName(date)
        let good = (snapshot?.ideas ?? []).filter { $0.months.contains(Days.monthNumber(date)) }
        // Another one each day.
        let turn = good.isEmpty ? 0 : (Calendar.current.ordinality(of: .day, in: .era, for: date) ?? 0) % good.count
        let list = Array((good.dropFirst(turn) + good.prefix(turn)).prefix(small ? 1 : 2))
        VStack(alignment: .leading, spacing: 0) {
            Text(small ? "Good in \(month)" : "Ideas good in \(month)").fig(14, .semibold, .wish).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
            if list.isEmpty {
                Text("No ideas for \(month)").fig(17, .bold)
                Text("Press to see them all.").fig(13, .medium, .muted)
            }
            ForEach(list, id: \.id) { idea in
                Text(idea.name).fig(small ? 22 : 16, small ? .bold : .semibold).lineLimit(small ? 2 : 1).minimumScaleFactor(0.7)
                Text(idea.sub).fig(13, .medium, .muted).lineLimit(1)
                if !small { Spacer(minLength: 0) }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(16)
        .widgetURL(Link.to(small && !list.isEmpty ? "/trip/\(list[0].id)" : "/ideas"))
    }
}

// MARK: - Lock screen

struct LockTripView: View {
    let snapshot: Snapshot?
    let date: Date

    private func lines(_ m: Moment) -> [String] {
        guard let trip = m.trip else { return [snapshot == nil ? "Travel" : "No trip planned", "", ""] }
        if let ride = m.ride {
            return ["\(ride.at!) to \(ride.to)", [ride.terminal.isEmpty ? "" : "\(gate(ride)) \(ride.terminal)", ride.seat.isEmpty ? "" : "seat \(ride.seat)"].filter { !$0.isEmpty }.joined(separator: ", "), m.soon(ride).map { $0 == "on the way" ? "On the way" : "Leaves \($0)" } ?? ride.arrives.map { "Arrives \($0)" } ?? ""]
        }
        if m.on, let shown = m.shown {
            let ahead = m.lines(shown.day).filter { $0.state != .past }
            guard let next = ahead.first else { return [trip.name, "Nothing planned", shown.day.bed ?? ""] }
            let then = ahead.dropFirst().first.map { "then \([$0.row.at, $0.row.title].compactMap { $0 }.joined(separator: " "))" }
            return ["\(next.row.at ?? "") \(shown.tomorrow ? "tomorrow" : "next")".trimmingCharacters(in: .whitespaces), next.row.title, then ?? shown.day.bed ?? ""]
        }
        let first = trip.ride.map { [Days.short($0.day), $0.at].compactMap { $0 }.joined(separator: ", ") } ?? trip.start.map(Days.short) ?? trip.when
        let left = trip.total - trip.done
        return [trip.name, first, noBed(trip) ?? (left > 0 ? "\(left) left to do" : "")]
    }

    var body: some View {
        let m = Moment(snapshot, date), text = lines(m)
        VStack(alignment: .leading, spacing: 1) {
            Text(text[0]).font(.fig(16, .bold)).widgetAccentable()
            ForEach([text[1], text[2]].filter { !$0.isEmpty }, id: \.self) { Text($0).font(.fig(14)) }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .widgetURL(Link.to(m.path))
    }
}

struct LockDaysView: View {
    let snapshot: Snapshot?
    let date: Date

    var body: some View {
        let m = Moment(snapshot, date)
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                if let ride = m.ride {
                    Image(systemName: symbol(ride.way)).font(.system(size: 18))
                    Text(ride.at!).font(.fig(14, .bold))
                } else if m.on, let trip = m.trip {
                    Image(systemName: "calendar").font(.system(size: 17))
                    Text("\(m.dayNumber) of \(trip.days.count)").font(.fig(14, .bold))
                } else if let n = m.daysToGo {
                    Text("\(n)").font(.fig(24, .bold)).minimumScaleFactor(0.6)
                    Text(days(n)).font(.fig(12, .semibold))
                } else {
                    Image(systemName: "map").font(.system(size: 20))
                }
            }
            .lineLimit(1)
            .widgetAccentable()
            .padding(4)
        }
        .widgetURL(Link.to(m.path))
    }
}
