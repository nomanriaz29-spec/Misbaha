import ActivityKit
import Foundation

// Live Activity data: a countdown to the next prayer on the Lock Screen and in the Dynamic Island.
// The same struct is in targets/prayer-widget (the widget draws the activity); keep the two copies identical.
struct PrayerCountdownAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var times: [Double] // the coming prayer times, unix seconds, in order
    var names: [String] // a name for each time, in the app's language
    var next: String // "Next"
    var rtl: Bool
    var now: String? = nil // "Time for salah": shown once the prayer has come in
  }

  var place: String
}
