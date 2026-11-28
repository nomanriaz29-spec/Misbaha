import AppIntents
import SwiftUI
import WidgetKit

// Tasbeeh counter widget: tap the widget to count (iOS 17 interactive widget), on the Home Screen or Lock Screen.
// The app writes what is open in the counter as "counter" (src/lib/counterWidget.js). Taps made on the
// widget are kept as "counterTaps" (a JSON string: key, day, base count and taps) and added to the
// app's count the next time it opens, the same way the Salah widget's ticks are merged.

private let cBg = Color(red: 15 / 255, green: 26 / 255, blue: 25 / 255)
private let cFg = Color(red: 233 / 255, green: 229 / 255, blue: 217 / 255)
private let cMuted = Color(red: 143 / 255, green: 162 / 255, blue: 157 / 255)
private let cBrass = Color(red: 214 / 255, green: 166 / 255, blue: 81 / 255)
private let cOk = Color(red: 108 / 255, green: 193 / 255, blue: 153 / 255)
private let cBead = Color(red: 39 / 255, green: 58 / 255, blue: 56 / 255)

struct CounterItem: Codable, Equatable {
  var ar: String
  var name: String
  var target: Int
}

struct CounterPayload: Codable, Equatable {
  var key: String
  var day: String
  var c: Int // count when the app wrote this
  var item: CounterItem // what is being counted now (for a routine: the current step)
  var first: CounterItem? // a routine's first step, shown when a new day starts
  var lastStep: Bool // false while a routine has more steps after this one
  var tap: String
  var of: String // "of {n}" in the app's language
  var done: String
  var next: String // shown when a routine step is finished: open the app for the next one
}

struct CounterTaps: Codable, Equatable {
  var key: String
  var day: String
  var base: Int // the app's count the taps were added to
  var n: Int
}

struct CounterState: Equatable {
  var payload: CounterPayload?
  var item: CounterItem
  var count: Int
  var done: Bool // reached the target; more taps are ignored until the app is opened
  var stepDone: Bool // a routine step is finished and the next step needs the app
}

func counterToday(_ date: Date = Date()) -> String { verseDayKey(date) }

func loadCounterPayload(defaults: UserDefaults?) -> CounterPayload? {
  guard let raw = defaults?.string(forKey: "counter"), let data = raw.data(using: .utf8) else { return nil }
  return try? JSONDecoder().decode(CounterPayload.self, from: data)
}

func loadCounterTaps(defaults: UserDefaults?) -> CounterTaps? {
  guard let raw = defaults?.string(forKey: "counterTaps"), let data = raw.data(using: .utf8) else { return nil }
  return try? JSONDecoder().decode(CounterTaps.self, from: data)
}

func counterState(defaults: UserDefaults?, now: Date = Date()) -> CounterState {
  let fallback = CounterItem(ar: "سُبْحَانَ اللَّهِ", name: "SubhanAllah", target: 33)
  guard let p = loadCounterPayload(defaults: defaults) else {
    return CounterState(payload: nil, item: fallback, count: 0, done: false, stepDone: false)
  }
  let today = counterToday(now)
  // A new day: the app starts the count (and a routine) again from zero.
  let newDay = p.day != today
  let item = newDay ? (p.first ?? p.item) : p.item
  let base = newDay ? 0 : p.c
  var taps = 0
  if let t = loadCounterTaps(defaults: defaults), t.key == p.key, t.day == today, t.base == base { taps = max(0, t.n) }
  var count = base + taps
  let target = item.target
  if target > 0 { count = min(count, target) }
  let reached = target > 0 && count >= target
  let lastStep = newDay ? (p.first == nil ? p.lastStep : false) : p.lastStep
  return CounterState(payload: p, item: item, count: count, done: reached && lastStep, stepDone: reached && !lastStep)
}

// Adds one tap unless the target is already reached. Returns the new count.
@discardableResult
func addCounterTap(defaults: UserDefaults? = UserDefaults(suiteName: appGroup), now: Date = Date()) -> Int {
  let st = counterState(defaults: defaults, now: now)
  guard let p = st.payload else { return st.count }
  if st.done || st.stepDone { return st.count }
  let today = counterToday(now)
  let base = p.day == today ? p.c : 0
  var t = loadCounterTaps(defaults: defaults) ?? CounterTaps(key: p.key, day: today, base: base, n: 0)
  if t.key != p.key || t.day != today || t.base != base { t = CounterTaps(key: p.key, day: today, base: base, n: 0) }
  t.n += 1
  if let data = try? JSONEncoder().encode(t), let s = String(data: data, encoding: .utf8) { defaults?.set(s, forKey: "counterTaps") }
  return base + t.n
}

struct CountTapIntent: AppIntent {
  static var title: LocalizedStringResource = "Count one"
  static var isDiscoverable: Bool = false

  init() {}

  func perform() async throws -> some IntentResult {
    addCounterTap()
    return .result()
  }
}

// MARK: - Timeline

struct CounterEntry: TimelineEntry {
  let date: Date
  let state: CounterState
}

struct CounterProvider: TimelineProvider {
  func placeholder(in context: Context) -> CounterEntry { sampleCounterEntry() }

  func getSnapshot(in context: Context, completion: @escaping (CounterEntry) -> Void) {
    let st = counterState(defaults: UserDefaults(suiteName: appGroup))
    completion(context.isPreview && st.payload == nil ? sampleCounterEntry() : CounterEntry(date: Date(), state: st))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<CounterEntry>) -> Void) {
    let now = Date()
    let st = counterState(defaults: UserDefaults(suiteName: appGroup), now: now)
    // Redraw just after midnight, when the count starts again.
    let midnight = Calendar.current.startOfDay(for: Calendar.current.date(byAdding: .day, value: 1, to: now)!)
    let next = counterState(defaults: UserDefaults(suiteName: appGroup), now: midnight.addingTimeInterval(1))
    completion(Timeline(entries: [CounterEntry(date: now, state: st), CounterEntry(date: midnight, state: next)], policy: .after(midnight.addingTimeInterval(60))))
  }
}

func sampleCounterEntry() -> CounterEntry {
  let item = CounterItem(ar: "سُبْحَانَ اللَّهِ", name: "SubhanAllah", target: 33)
  return CounterEntry(date: Date(), state: CounterState(payload: nil, item: item, count: 21, done: false, stepDone: false))
}

// MARK: - Views

private struct BeadArc: View {
  let count: Int
  let target: Int
  let size: CGFloat
  let color: Color

  // One bead per count for small targets (3...34); otherwise 33 beads showing the share done.
  private var beads: Int { (3...34).contains(target) ? target : 33 }

  private var filled: Int {
    if (3...34).contains(target) { return min(count, target) }
    if target > 0 {
      let share: Double = Double(min(count, target)) / Double(target)
      return Int((share * 33).rounded())
    }
    return count == 0 ? 0 : (count - 1) % 33 + 1
  }

  private var radius: CGFloat { size / 2 - size * 0.06 }

  private var beadRadius: CGFloat {
    let gap: CGFloat = (2 * CGFloat.pi * radius) / CGFloat(beads + 2)
    return max(2.2, min(4.2, gap * 0.34))
  }

  private func angle(_ i: Int) -> CGFloat {
    let step: CGFloat = 360 / CGFloat(beads + 2)
    let deg: CGFloat = -90 + step * (1.5 + CGFloat(i))
    return deg * .pi / 180
  }

  var body: some View {
    let r = radius
    let b = beadRadius
    let on = filled
    ZStack {
      ForEach(0..<beads, id: \.self) { i in
        let a = angle(i)
        Circle()
          .fill(i < on ? color : cBead)
          .frame(width: b * 2, height: b * 2)
          .offset(x: r * cos(a), y: r * sin(a))
      }
      Capsule().fill(color).frame(width: b * 1.3, height: b * 3.2).offset(y: -r)
    }
    .frame(width: size, height: size)
  }
}

struct CounterSmallView: View {
  let entry: CounterEntry

  var body: some View {
    let st = entry.state
    let color = st.done || st.stepDone ? cOk : cBrass
    Button(intent: CountTapIntent()) {
      VStack(spacing: 4) {
        Text(st.item.ar).font(.system(size: 15)).foregroundStyle(cFg).lineLimit(1).minimumScaleFactor(0.6)
        ZStack {
          BeadArc(count: st.count, target: st.item.target, size: 96, color: color)
          VStack(spacing: 0) {
            Text("\(st.count)").font(.system(size: 30, weight: .light, design: .serif)).foregroundStyle(st.done ? cOk : cFg).monospacedDigit()
            if st.item.target > 0 {
              Text(st.payload?.of.replacingOccurrences(of: "{n}", with: "\(st.item.target)") ?? "of \(st.item.target)")
                .font(.system(size: 10)).foregroundStyle(cMuted)
            }
          }
        }
        Text(st.done ? (st.payload?.done ?? "Complete") : st.stepDone ? (st.payload?.next ?? "Open Ratb") : (st.payload?.tap ?? "Tap to count"))
          .font(.system(size: 11, weight: .semibold)).foregroundStyle(st.done || st.stepDone ? cOk : cMuted).lineLimit(1).minimumScaleFactor(0.7)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
    .buttonStyle(.plain)
    .containerBackground(cBg, for: .widget)
  }
}

struct CounterCircularView: View {
  let entry: CounterEntry

  var body: some View {
    let st = entry.state
    Button(intent: CountTapIntent()) {
      ZStack {
        AccessoryWidgetBackground()
        if st.item.target > 0 {
          Gauge(value: Double(min(st.count, st.item.target)), in: 0...Double(st.item.target)) {
            EmptyView()
          } currentValueLabel: {
            Text("\(st.count)").monospacedDigit()
          }
          .gaugeStyle(.accessoryCircularCapacity)
        } else {
          Text("\(st.count)").font(.system(size: 20, weight: .semibold)).monospacedDigit()
        }
      }
    }
    .buttonStyle(.plain)
    .containerBackground(.clear, for: .widget)
  }
}

struct CounterRectView: View {
  let entry: CounterEntry

  var body: some View {
    let st = entry.state
    Button(intent: CountTapIntent()) {
      HStack(spacing: 8) {
        VStack(alignment: .leading, spacing: 1) {
          Text(st.item.name).font(.system(size: 13, weight: .semibold)).lineLimit(1)
          Text(st.done ? (st.payload?.done ?? "Complete") : st.stepDone ? (st.payload?.next ?? "Open Ratb") : (st.payload?.tap ?? "Tap to count"))
            .font(.system(size: 11)).lineLimit(1).minimumScaleFactor(0.7)
        }
        Spacer(minLength: 4)
        Text(st.item.target > 0 ? "\(st.count)/\(st.item.target)" : "\(st.count)")
          .font(.system(size: 18, weight: .semibold)).monospacedDigit().minimumScaleFactor(0.6)
      }
    }
    .buttonStyle(.plain)
    .containerBackground(.clear, for: .widget)
  }
}

struct CounterWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: CounterEntry

  var body: some View {
    switch family {
    case .accessoryCircular: CounterCircularView(entry: entry)
    case .accessoryRectangular: CounterRectView(entry: entry)
    default: CounterSmallView(entry: entry)
    }
  }
}

struct CounterWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "RatbCounter", provider: CounterProvider()) { entry in
      CounterWidgetView(entry: entry)
    }
    .configurationDisplayName("Tasbeeh counter")
    .description("Tap to count your dhikr without opening the app.")
    .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
  }
}
