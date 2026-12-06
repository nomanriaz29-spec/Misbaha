import ActivityKit
import Foundation
import UIKit

// The Live Activity logic, kept free of Expo so CI can typecheck it on its own (ios-check.yml).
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
      // Outside the window. Keep a countdown the server started a little early (clocks differ).
      for a in current {
        let t = a.content.state.times.last ?? 0
        let keep = enabled && t > now - after && t - now <= lead + 180
        if !keep { await a.end(nil, dismissalPolicy: .immediate) }
      }
      return
    }
    let (at, name) = tg
    if let a = current.first(where: { $0.content.state.times.last == at }) {
      for other in current where other.id != a.id { await other.end(nil, dismissalPolicy: .immediate) }
      return
    }
    for a in current { await a.end(nil, dismissalPolicy: .immediate) }
    let state = PrayerCountdownAttributes.ContentState(times: [at], names: [name], next: next, rtl: rtl, now: nowText)
    let content = ActivityContent(state: state, staleDate: Date(timeIntervalSince1970: at + after))
    // With a push token the server can end it on time even if the app is closed by then.
    if RatbLivePush.shared.configured, (try? Activity.request(attributes: PrayerCountdownAttributes(place: ""), content: content, pushType: .token)) != nil {
      return
    }
    _ = try? Activity.request(attributes: PrayerCountdownAttributes(place: ""), content: content, pushType: nil)
  }
}

@available(iOS 16.2, *)
final class RatbLivePush {
  static let shared = RatbLivePush()

  private let defaults = UserDefaults.standard
  private let lock = NSLock()
  private var started = false
  private var watching = Set<String>()

  private let kStart = "ratbLive.startToken"
  private let kServer = "ratbLive.server"
  private let kKey = "ratbLive.key"
  private let kBody = "ratbLive.body"
  private let kOn = "ratbLive.enabled"

  var configured: Bool { defaults.bool(forKey: kOn) && !(defaults.string(forKey: kServer) ?? "").isEmpty }

  func start() {
    lock.lock()
    if started { lock.unlock(); return }
    started = true
    lock.unlock()
    if #available(iOS 17.2, *) {
      Task {
        for await data in Activity<PrayerCountdownAttributes>.pushToStartTokenUpdates {
          self.defaults.set(Self.hex(data), forKey: self.kStart)
          self.register()
        }
      }
    }
    Task {
      for await activity in Activity<PrayerCountdownAttributes>.activityUpdates { self.watch(activity) }
    }
    for a in Activity<PrayerCountdownAttributes>.activities { watch(a) }
  }

  // Saves the latest prayer times and sends them to the server (or tells it to stop).
  func schedule(enabled: Bool, server: String, key: String, body: [String: Any]) {
    let wasOn = defaults.bool(forKey: kOn)
    defaults.set(enabled, forKey: kOn)
    defaults.set(server, forKey: kServer)
    defaults.set(key, forKey: kKey)
    if let data = try? JSONSerialization.data(withJSONObject: body) { defaults.set(data, forKey: kBody) }
    if enabled { register() } else if wasOn { unregister() }
  }

  private func register() {
    guard defaults.bool(forKey: kOn), let token = defaults.string(forKey: kStart),
          let data = defaults.data(forKey: kBody),
          var body = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
    body["device"] = token
    post("/register", body)
  }

  private func unregister() {
    guard let token = defaults.string(forKey: kStart) else { return }
    post("/unregister", ["device": token])
  }

  // A countdown has started (by push or by the app): end any older one, and give the server its
  // token so it can end this one a few minutes after the prayer comes in.
  private func watch(_ activity: Activity<PrayerCountdownAttributes>) {
    lock.lock()
    let isNew = watching.insert(activity.id).inserted
    lock.unlock()
    guard isNew else { return }
    Task {
      for other in Activity<PrayerCountdownAttributes>.activities where other.id != activity.id {
        let mine = activity.content.state.times.last ?? 0, theirs = other.content.state.times.last ?? 0
        if theirs < mine { await other.end(nil, dismissalPolicy: .immediate) }
      }
    }
    Task {
      for await data in activity.pushTokenUpdates {
        let device = self.defaults.string(forKey: self.kStart) ?? ""
        guard let at = activity.content.state.times.last else { continue }
        self.post("/activity", ["device": device, "token": Self.hex(data), "end": at + RatbLive.after,
                                "env": self.env()])
      }
    }
  }

  private func env() -> String {
    guard let data = defaults.data(forKey: kBody),
          let body = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return "production" }
    return body["env"] as? String ?? "production"
  }

  private func post(_ path: String, _ body: [String: Any]) {
    guard let base = defaults.string(forKey: kServer), !base.isEmpty, let url = URL(string: base + path),
          let data = try? JSONSerialization.data(withJSONObject: body) else { return }
    var req = URLRequest(url: url, timeoutInterval: 20)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.setValue(defaults.string(forKey: kKey) ?? "", forHTTPHeaderField: "x-ratb-key")
    req.httpBody = data
    // Finish the request even if iOS woke the app in the background just for this.
    DispatchQueue.main.async {
      var task = UIBackgroundTaskIdentifier.invalid
      task = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(task) }
      URLSession.shared.dataTask(with: req) { _, _, _ in
        DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(task) }
      }.resume()
    }
  }

  static func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }
}
