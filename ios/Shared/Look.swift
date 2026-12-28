import CoreText
import SwiftUI
import WidgetKit

/// The website's colours (frontend/src/style.css) and its font.
extension Color {
    init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }
    static let bg = Color(hex: 0x1F2732), raise = Color(hex: 0x28323F), line = Color(hex: 0x333E4C), edge = Color(hex: 0x66758A)
    static let ink = Color(hex: 0xE3E8EE), muted = Color(hex: 0xA3AFBD), sky = Color(hex: 0xA9C7E0), onSky = Color(hex: 0x1A222C)
    static let tint = Color(hex: 0x34495A), bad = Color(hex: 0xF0A8A0)
    static let been = Color(hex: 0x6F9BBD), dim = Color(hex: 0x3A4B5B), want = Color(hex: 0xA3AD5C), wish = Color(hex: 0xD3DC95)
}

/// On a clear or tinted home screen iOS keeps only how see-through a colour is and paints everything in one. So there
/// each colour becomes white of some strength, and what is only there to be dark disappears.
struct Paint: ShapeStyle {
    let color: Color, strength: Double
    func resolve(in environment: EnvironmentValues) -> Color {
        environment.widgetRenderingMode == .accented ? .white.opacity(strength) : color
    }
}

extension Color {
    func paint(_ strength: Double? = nil) -> Paint {
        let usual: [Color: Double] = [.muted: 0.7, .edge: 0.5, .line: 0.25, .tint: 0.15, .raise: 0]
        return Paint(color: self, strength: strength ?? usual[self] ?? 1)
    }
}

enum FigWeight: String { case medium = "Medium", semibold = "SemiBold", bold = "Bold" }

extension Font {
    static func fig(_ size: CGFloat, _ weight: FigWeight = .medium) -> Font {
        _ = fonts
        return .custom("Figtree-\(weight.rawValue)", size: size)
    }
    private static let fonts: Void = {
        for weight in [FigWeight.medium, .semibold, .bold] {
            if let url = Bundle.main.url(forResource: "Figtree-\(weight.rawValue)", withExtension: "ttf") {
                CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
            }
        }
    }()
}

extension View {
    func fig(_ size: CGFloat, _ weight: FigWeight = .medium, _ color: Color = .ink) -> some View {
        font(.fig(size, weight)).foregroundStyle(color.paint())
    }
}

/// The closest of Apple's symbols to the icons on the website.
func symbol(_ way: String) -> String {
    ["plane": "airplane", "train": "tram.fill", "bus": "bus.fill", "boat": "ferry.fill", "car": "car.fill"][way] ?? "arrow.right"
}

enum Days {
    private static let calendar = Calendar(identifier: .gregorian)
    private static func format(_ pattern: String) -> DateFormatter {
        let f = DateFormatter()
        f.calendar = calendar
        f.locale = Locale(identifier: "en_GB")
        f.dateFormat = pattern
        return f
    }
    private static let key = format("yyyy-MM-dd"), clock = format("HH:mm"), minute = format("yyyy-MM-dd HH:mm")
    private static let long = format("EEEE d MMMM"), short = format("EEE d MMM"), brief = format("EEE d"), dayMonth = format("d MMM"), month = format("LLLL")

    static func key(_ d: Date) -> String { key.string(from: d) }
    static func clock(_ d: Date) -> String { clock.string(from: d) }
    static func date(_ day: String, _ time: String = "00:00") -> Date? { minute.date(from: "\(day) \(time)") }
    static func add(_ day: String, _ n: Int) -> String {
        date(day).flatMap { calendar.date(byAdding: .day, value: n, to: $0) }.map(key) ?? day
    }
    static func between(_ a: String, _ b: String) -> Int {
        guard let a = date(a), let b = date(b) else { return 0 }
        return calendar.dateComponents([.day], from: a, to: b).day ?? 0
    }
    static func long(_ day: String) -> String { date(day).map(long.string) ?? day }
    static func short(_ day: String) -> String { date(day).map(short.string) ?? day }
    static func brief(_ day: String) -> String { date(day).map(brief.string) ?? day }
    static func dayMonth(_ day: String) -> String { date(day).map(dayMonth.string) ?? day }
    static func monthName(_ d: Date) -> String { month.string(from: d) }
    static func monthNumber(_ d: Date) -> Int { calendar.component(.month, from: d) }
    static func nextMidnight(_ d: Date) -> Date { calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: d))! }
}
