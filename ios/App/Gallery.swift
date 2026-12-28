#if DEBUG
import SwiftUI
import WidgetKit

/// All widgets on one screen, for the pictures the build takes. Not in the app that is installed.
@MainActor
enum Gallery {
    static func controller(_ which: String) -> UIViewController {
        UIHostingController(rootView: Page(which: which))
    }

    private struct Page: View {
        let which: String
        private var date: Date { which.hasPrefix("during") ? Sample.during : which.hasPrefix("travel") ? Sample.travel : Sample.before }

        var body: some View {
            let s = Sample.snapshot
            let scale = UIScreen.main.bounds.width / 420
            VStack(spacing: 12) {
                if which.hasPrefix("before") {
                    pair { NextTripView(style: .number, snapshot: s, date: date, family: $0) }
                    pair { NextTripView(style: .map, snapshot: s, date: date, family: $0) }
                    pair { NextTripView(style: .ticket, snapshot: s, date: date, family: $0) }
                    pair { MyMapView(snapshot: s, small: $0 == .systemSmall) }
                    pair { BeforeView(snapshot: s, date: date, small: $0 == .systemSmall) }
                    pair { IdeasView(snapshot: s, date: date, small: $0 == .systemSmall) }
                } else {
                    pair { NextTripView(style: .number, snapshot: s, date: date, family: $0) }
                }
                HStack(spacing: 12) {
                    if !which.hasPrefix("before") { card(364, 382) { NextTripView(style: .number, snapshot: s, date: date, family: .systemLarge) } }
                    VStack(spacing: 12) {
                        LockTripView(snapshot: s, date: date).frame(width: 172, height: 72)
                        LockDaysView(snapshot: s, date: date).frame(width: 72, height: 72)
                    }
                    .foregroundStyle(.white)
                    if which.hasPrefix("before") { card(364, 382) { NextTripView(style: .number, snapshot: s, date: date, family: .systemLarge) } }
                }
            }
            .padding(.top, 90)   // below the clock
            .frame(width: 560, height: 1600, alignment: .top)
            .scaleEffect(min(scale * 0.74, UIScreen.main.bounds.height / 1620), anchor: .top)
            .frame(width: UIScreen.main.bounds.width, height: UIScreen.main.bounds.height, alignment: .top)
            .background(Color.dim)
            .ignoresSafeArea()
        }
        private func pair<V: View>(@ViewBuilder _ view: @escaping (WidgetFamily) -> V) -> some View {
            HStack(spacing: 12) {
                card(170, 170) { view(.systemSmall) }
                card(364, 170) { view(.systemMedium) }
            }
        }
        private func card<V: View>(_ w: CGFloat, _ h: CGFloat, @ViewBuilder _ view: () -> V) -> some View {
            Group {
                if which.hasSuffix("-clear") {
                    // What iOS does on a clear home screen: everything white, as strong as it was opaque.
                    let shape = view().environment(\.widgetRenderingMode, .accented).frame(width: w, height: h)
                    LinearGradient(colors: [Color(white: 0.2), Color(white: 0.55)], startPoint: .leading, endPoint: .trailing)
                        .overlay { Color.white.mask { shape } }
                } else {
                    view().frame(width: w, height: h).background(Color.raise)
                }
            }
            .frame(width: w, height: h)
            .clipShape(RoundedRectangle(cornerRadius: 24))
        }
    }
}
#endif
