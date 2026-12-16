import ActivityKit
import Foundation

// The Live Activity logic, kept free of Expo so CI can typecheck it on its own (ios-check.yml).
// The countdown shows in the 20 minutes before a prayer while the app is running; the app checks
// when it opens, comes to the foreground and every 30 seconds while open.
// RatbLiveModule.swift is the thin bridge that the app's JavaScript calls.

@available(iOS 16.2, *)
enum RatbLive {
  // How long the countdown stays after the prayer comes in ("Time for salah").
  static let after: Double = 5 * 60

  static func sync(enabled: Bool, times: [Double], names: [String], next: String, nowText: String, rtl: Bool, lead: Double) async {
    let now = Date().timeIntervalSince1970
    let current = Activity<PrayerCountdownAttributes>.activities
    // The prayer whose countdown should be showing: due within `lead`, or came in moments ago.
    let target = zip(times, names).first { $0.0 > now - after && $0.0 - now <= lead }
    guard enabled, ActivityAuthorizationInfo().areActivitiesEnabled, let tg = target else {
      for a in current { await a.end(nil, dismissalPolicy: .immediate) } // outside the window
      return
    }
    let (at, name) = tg
    if let a = current.first(where: { $0.activityState == .active && $0.content.state.times.last == at }) {
      for other in current where other.id != a.id { await other.end(nil, dismissalPolicy: .immediate) }
      return
    }
    for a in current { await a.end(nil, dismissalPolicy: .immediate) }
    let state = PrayerCountdownAttributes.ContentState(times: [at], names: [name], next: next, rtl: rtl, now: nowText)
    let content = ActivityContent(state: state, staleDate: Date(timeIntervalSince1970: at)) // redrawn as "Time for salah" then
    _ = try? Activity.request(attributes: PrayerCountdownAttributes(place: ""), content: content, pushType: nil)
  }

  // The app is going to the background: hand each countdown over to iOS so it keeps counting on the
  // Lock Screen and goes away by itself 5 minutes after the prayer (iOS can't be asked later, because
  // only a running app can end it). It comes back to the Dynamic Island when the app is opened again.
  static func handOver() async {
    let now = Date().timeIntervalSince1970
    for a in Activity<PrayerCountdownAttributes>.activities where a.activityState == .active {
      let until = (a.content.state.times.last ?? now) + after
      if until <= now { await a.end(nil, dismissalPolicy: .immediate) } else {
        await a.end(nil, dismissalPolicy: .after(Date(timeIntervalSince1970: until)))
      }
    }
  }
}
