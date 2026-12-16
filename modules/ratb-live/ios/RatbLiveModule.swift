import ActivityKit
import ExpoModulesCore
import Foundation

// Expo bridge for the next-prayer Live Activity (Lock Screen and Dynamic Island).
// sync(enabled, place, times, names, next, rtl): starts, updates or ends the activity.
public class RatbLiveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RatbLive")

    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      return false
    }

    AsyncFunction("sync") { (enabled: Bool, place: String, times: [Double], names: [String], next: String, rtl: Bool) in
      guard #available(iOS 16.2, *) else { return }
      await RatbLive.sync(enabled: enabled, place: place, times: times, names: names, next: next, rtl: rtl)
    }
  }
}

@available(iOS 16.2, *)
enum RatbLive {
  static func sync(enabled: Bool, place: String, times: [Double], names: [String], next: String, rtl: Bool) async {
    let now = Date().timeIntervalSince1970
    let upcoming = zip(times, names).filter { $0.0 > now }
    let current = Activity<PrayerCountdownAttributes>.activities
    guard enabled, !upcoming.isEmpty, ActivityAuthorizationInfo().areActivitiesEnabled else {
      for a in current { await a.end(nil, dismissalPolicy: .immediate) }
      return
    }
    let state = PrayerCountdownAttributes.ContentState(times: upcoming.map { $0.0 }, names: upcoming.map { $0.1 }, next: next, rtl: rtl)
    // Stale once the next prayer has come in, so the system draws the one after it.
    let content = ActivityContent(state: state, staleDate: Date(timeIntervalSince1970: upcoming[0].0))
    if let a = current.first(where: { $0.attributes.place == place }) {
      await a.update(content)
      for other in current where other.id != a.id { await other.end(nil, dismissalPolicy: .immediate) }
      return
    }
    for a in current { await a.end(nil, dismissalPolicy: .immediate) }
    _ = try? Activity.request(attributes: PrayerCountdownAttributes(place: place), content: content, pushType: nil)
  }
}
