import SwiftUI
import UIKit

/// The few parts of the app that are not the website, in its look.
@MainActor
enum Look {
    static func font(_ size: CGFloat, _ weight: FigWeight) -> UIFont {
        _ = Font.fig(size, weight)
        return UIFont(name: "Figtree-\(weight.rawValue)", size: size) ?? .systemFont(ofSize: size)
    }

    static func button(_ title: String, _ press: @escaping () -> Void) -> UIButton {
        var config = UIButton.Configuration.filled()
        config.attributedTitle = AttributedString(title, attributes: AttributeContainer([.font: font(18, .semibold)]))
        config.cornerStyle = .capsule
        config.baseBackgroundColor = UIColor(.sky)
        config.baseForegroundColor = UIColor(.onSky)
        config.contentInsets = .init(top: 17, leading: 28, bottom: 17, trailing: 28)
        return UIButton(configuration: config, primaryAction: UIAction { _ in press() })
    }

    static func center(_ stack: UIStackView, in view: UIView) {
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 32),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -32),
        ])
    }
}

/// The logo: a folded map, two parts seen and one still to go.
struct Mark: View {
    var body: some View {
        Canvas { context, size in
            let k = size.width / 48
            func part(_ points: [(Double, Double)], _ color: Color) {
                var path = Path()
                path.addLines(points.map { CGPoint(x: $0.0 * k, y: $0.1 * k) })
                path.closeSubpath()
                context.fill(path, with: .color(color))
                context.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: k, lineJoin: .round))
            }
            part([(4.5, 11.8), (15, 7.6), (15, 36), (4.5, 40.2)], .been)
            part([(18.5, 7.7), (29.5, 11.8), (29.5, 40.3), (18.5, 36.2)], .sky)
            part([(33, 11.8), (43.5, 7.7), (43.5, 36), (33, 40.2)], .wish)
        }
        .frame(width: 64, height: 64)
        .accessibilityHidden(true)
    }
}
