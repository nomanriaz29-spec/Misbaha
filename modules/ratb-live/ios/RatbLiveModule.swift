import ActivityKit
import ExpoModulesCore
import Foundation

// Expo bridge for the next-prayer Live Activity (Lock Screen and Dynamic Island).
//
// The countdown shows only in the 20 minutes before a prayer (and a few minutes after it comes in).
// sync(...) starts it if a prayer is that close, or ends it. Logic: RatbLiveCore.swift.
public class RatbLiveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RatbLive")

    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      return false
    }

    AsyncFunction("sync") { (enabled: Bool, times: [Double], names: [String], next: String, now: String, rtl: Bool, lead: Double) in
      guard #available(iOS 16.2, *) else { return }
      await RatbLive.sync(enabled: enabled, times: times, names: names, next: next, nowText: now, rtl: rtl, lead: lead)
    }

    AsyncFunction("handOver") { () in
      guard #available(iOS 16.2, *) else { return }
      await RatbLive.handOver()
    }
  }
}
