import SwiftUI
import WidgetKit

/// The countries, drawn like the map of the website. world.json comes from ios/scripts/world.mjs.
enum World {
    static let shapes: [String: [[CGPoint]]] = {
        guard let url = Bundle.main.url(forResource: "world", withExtension: "json"), let data = try? Data(contentsOf: url),
              let raw = try? JSONDecoder().decode([String: [[Int]]].self, from: data) else { return [:] }
        return raw.mapValues { rings in
            rings.map { steps in
                var x = 0, y = 0
                return stride(from: 0, to: steps.count - 1, by: 2).map { i in
                    x += steps[i]
                    y += steps[i + 1]
                    return CGPoint(x: Double(x) / 100, y: mercator(Double(y) / 100))
                }
            }
        }
    }()

    static func mercator(_ lat: Double) -> Double {
        log(tan(.pi / 4 + min(83, max(-80, lat)) * .pi / 360)) * 180 / .pi
    }
}

struct WorldMap: View {
    struct Look {
        /// Points on the screen for one degree.
        var scale: Double
        var lon: Double
        var lat: Double
    }

    @Environment(\.widgetRenderingMode) private var mode
    let look: Look
    let color: (String) -> Color
    /// A dotted way between two places (longitude, latitude), or only the place it goes to.
    var from: [Double]?
    var to: [Double]?

    var body: some View {
        Canvas { context, size in
            // Cut out of the map where dark lines would turn white.
            var line = context
            if mode == .accented { line.blendMode = .clear }
            func place(_ p: CGPoint) -> CGPoint {
                CGPoint(x: size.width / 2 + (p.x - look.lon) * look.scale,
                        y: size.height / 2 - (p.y - World.mercator(look.lat)) * look.scale)
            }
            let screen = CGRect(origin: .zero, size: size)
            for (id, rings) in World.shapes {
                var path = Path()
                for ring in rings {
                    let points = ring.map(place)
                    let xs = points.map(\.x), ys = points.map(\.y)
                    guard let left = xs.min(), let right = xs.max(), let top = ys.min(), let bottom = ys.max() else { continue }
                    let box = CGRect(x: left, y: top, width: right - left, height: bottom - top)
                    if box.width * box.height > 2, box.intersects(screen) { path.addLines(points); path.closeSubpath() }
                }
                if path.isEmpty { continue }
                context.fill(path, with: .color(color(id)))
                line.stroke(path, with: .color(.raise), style: StrokeStyle(lineWidth: 0.6, lineJoin: .round))
            }
            guard let to, to.count == 2 else { return }
            let b = place(CGPoint(x: to[0], y: World.mercator(to[1])))
            if let from, from.count == 2 {
                let a = place(CGPoint(x: from[0], y: World.mercator(from[1])))
                var way = Path()
                way.move(to: a)
                way.addQuadCurve(to: b, control: CGPoint(x: (a.x + b.x) / 2 + (a.y - b.y) * -0.18, y: (a.y + b.y) / 2 + (a.x - b.x) * 0.18))
                context.stroke(way, with: .color(.ink), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [1, 5]))
                context.fill(Path(ellipseIn: CGRect(x: a.x - 4, y: a.y - 4, width: 8, height: 8)), with: .color(mode == .accented ? .white : .muted))
            }
            let dot = Path(ellipseIn: CGRect(x: b.x - 6, y: b.y - 6, width: 12, height: 12))
            context.fill(dot, with: .color(.wish))
            line.stroke(dot, with: .color(.onSky), lineWidth: 2)
        }
        .accessibilityHidden(true)
    }

    /// Both ends in view, moved right to leave room for the text.
    static func look(from: [Double]?, to: [Double]?, size: CGSize, right: Double) -> Look? {
        guard let to, to.count == 2 else { return nil }
        let start = from?.count == 2 ? from! : to
        let y1 = World.mercator(start[1]), y2 = World.mercator(to[1])
        let wide = abs(start[0] - to[0]), high = abs(y1 - y2), room = size.width - right
        let scale = min(9, max(0.4, min((room - 56) / max(wide, 0.1), (size.height - 76) / max(high, 0.1))))
        let middle = (y1 + y2) / 2
        return Look(scale: scale, lon: (start[0] + to[0]) / 2 - right / 2 / scale,
                    lat: (atan(exp(middle * .pi / 180)) * 360 / .pi) - 90)
    }
}
