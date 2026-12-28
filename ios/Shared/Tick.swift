import AppIntents

/// Ticks a to-do in the widget. The page takes it over when the app is opened next.
struct TickIntent: AppIntent {
    static let title: LocalizedStringResource = "Tick a thing to do"
    static let isDiscoverable = false

    @Parameter(title: "Thing") var item: Int
    @Parameter(title: "Done") var done: Bool

    init() {}
    init(item: Int, done: Bool) {
        self.item = item
        self.done = done
    }

    func perform() async throws -> some IntentResult {
        var ticks = Store.ticks
        ticks[String(item)] = done
        Store.ticks = ticks
        return .result()
    }
}
